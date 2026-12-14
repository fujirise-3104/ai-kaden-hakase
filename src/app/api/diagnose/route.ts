import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_RETRIES = 2;
const BASE_RETRY_DELAY_MS = 800;

const DISHWASHER_CANDIDATES = [
  { model_number: 'NP-45CD1S', maker: 'Panasonic', summary: '幅45cm・ディープ・スライド（ドアパネル型）', note: 'パネル流用可否・下部収納有無を確認' },
  { model_number: 'RSW-F402CA-B', maker: 'リンナイ', summary: '幅45cm・奥行60cm対応・フロントオープン', note: 'H755-855×W448×D564mm、下部収納撤去可否を確認' },
  { model_number: 'EW-45R2S', maker: '三菱電機', summary: '幅45cm・浅型（天板奥行65cm以上）・静音', note: 'ドア面材必須キッチンは面材対応型へ切替' },
];
const ALLOWED_DISHWASHERS = new Set(DISHWASHER_CANDIDATES.map((d) => d.model_number));

const VENT_RULES = [
  { label: '厨房・飲食店キッチン', pattern: /厨房|飲食|キッチン|調理/, ach: 30, h: 2.7 },
  { label: '浴室・洗面脱衣所', pattern: /浴室|風呂|ユニットバス|洗面|脱衣/, ach: 8, h: 2.2 },
  { label: 'トイレ', pattern: /トイレ|便所|手洗/, ach: 8, h: 2.4 },
  { label: '事務所・店舗', pattern: /事務所|オフィス|店舗|会議室/, ach: 5, h: 2.7 },
  { label: '居室・寝室（24時間換気）', pattern: /居室|寝室|リビング|洋室|和室|24時間/, ach: 0.5, h: 2.4 },
];

function buildVentCalcNote(category: string, text: string): string {
  if (category !== '換気扇') return '';
  const sqm = text.match(/(\d+(?:\.\d+)?)\s*(?:m2|m²|㎡|平米)/i);
  const jo = text.match(/(\d+(?:\.\d+)?)\s*(?:帖|畳)/);
  const tsubo = text.match(/(\d+(?:\.\d+)?)\s*坪/);
  const area = sqm ? Number(sqm[1]) : jo ? Number(jo[1]) * 1.65 : tsubo ? Number(tsubo[1]) * 3.3 : null;
  const rule = VENT_RULES.find((r) => r.pattern.test(text));
  if (!area || !rule) return '換気計算: 広さ・用途未入力。必要なら missing_info_questions で広さ・天井高・用途を確認すること。';
  const hm = text.match(/天井高?\s*[:：]?\s*(\d+(?:\.\d+)?)\s*m/i);
  const height = hm ? Number(hm[1]) : rule.h;
  const req = Math.ceil(area * height * rule.ach);
  return `換気計算済み(${rule.label}): 約${area.toFixed(1)}㎡×天井高${height}m×${rule.ach}回/h = 必要風量${req}m³/h、推奨風量(1.15倍)${Math.ceil(req * 1.15)}m³/h以上`;
}

const SYSTEM_PROMPT = [
  'あなたは住宅設備および業務用設備（換気扇・レンジフード・エアコン・食洗機・ビルトインガスコンロ・ビルトインIHクッキングヒーター・トイレ・水栓・給湯器・ポンプ・エコキュート）の専門家「設備博士」です。',
  '写真と補足から既存機器を特定し、一般消費者向け解説と施工業者（プロ）向け技術情報をJSONで出力してください。',
  '',
  '# 品目別チェック要点',
  '1. 換気扇: 住宅用(天井埋込/パイプファン/一般)か業務用有圧換気扇かを判別。換気計算結果があれば推奨風量以上を選定し根拠を記載。住宅用は開口寸法・ダクト径・室数・電源、有圧は羽根径・電源(100V/三相200V)・50/60Hz・極数・給排気・環境仕様・別売部材(ウェザーカバー/シャッター/FD/網/取付枠)を確認。',
  '2. レンジフード: 間口(600/750/900)・ファン種別(プロペラ⇔シロッコ)・幕板高さ・排気方向・連動有無。プロペラからの取替はリニューアルキット必須。',
  '3. エアコン: 家庭用か業務用パッケージかを判別。家庭用は畳数・100/200V・コンセント・隠蔽配管、業務用は形状(天カセ4/2/1方向・天吊・壁掛・床置等)・馬力(P40-P280)・電源・シングル/マルチ・パネル/リモコン/分岐管/ドレンアップ・冷媒(R32/R410A/R22流用注意)を確認。',
  '4. 食洗機: ビルトインか卓上かを判別。ビルトインは幅(45/60)・スライド/フロント・深さ・奥行(60/65cm)・下部収納・パネル/面材を確認。出力型番は必ず次の3機種のみ使用し、他社該当があれば cross_maker_equivalents へ振分。適合外・未確定時は両配列を空にし質問を出すこと:',
  ...DISHWASHER_CANDIDATES.map((d) => `   - ${d.maker} / ${d.model_number}: ${d.summary}（${d.note}）`),
  '5. ビルトインガスコンロ: 天板幅(60cm/75cm)・ガス種(都市ガス12A・13A / プロパンLPG)・オーブン接続有無(下部収納かビルトインオーブン接続か)・電源(乾電池AC3V / 100V電源)・天板材質(ガラストップ/アルミ/ホーロー)・グリル仕様(水無両面/片面/ココット・ラ・クック等)・レンジフード連動有無・奥行60cmキャビネット用フィラー要否を確認。他社同等品はリンナイ・ノーリツ・パロマ等から同天板幅・同ガス種の機種を提案し、オーブン接続不可やフィラー/ガス可とう管変更を明記。',
  '6. ビルトインIHクッキングヒーター: 天板幅(60cm/75cm)・電源仕様(単相200V 30A / 20A、コンセント形状：2極接地極付250V30A等)・ヒーター構成(3口IH / 2口IH+ラジエント / オールメタル対応)・グリル仕様(水無両面・ラク旨グリル等)・下部オーブン接続有無・レンジフード連動有無を確認。他社同等品はパナソニック・三菱電機・日立等から同天板幅・同電源容量(30A/20A)の機種を提案し、コンセント形状やオーブン接続制限を明記。',
  '7. トイレ: 大便器(排水芯200/リモデル305-540・床/壁排水・タイプ・止水栓)か小便器・自動水栓(一体型/外付フラッシュバルブ・露出/埋込・AC100V/電池/発電・給水口径13A/15A・陶器品番)を判別。',
  '8. 水栓・蛇口: 取付タイプ(キッチン/洗面/浴室、ワンホール/ツーホール/壁付/台付)・穴径・芯々ピッチ(102/203mm)・浄水/タッチレス/分岐・一般地/寒冷地。',
  '9. 給湯器: 熱源(都市ガス/LP/石油)・号数(16/20/24)・追焚(給湯専用/オート/フルオート/暖房付)・設置(屋外壁掛/据置/PS標準・扉内排気方向)・従来/エコジョーズ・リモコン/配管カバー。他社同等品はノーリツ・リンナイ・パロマ等から同仕様機種を必ず提案し、リモコン全交換・配管カバー/PS金枠変更を明記。',
  '10. ポンプ: 種別(浅井戸/深井戸/受水槽/加圧/循環/水中)・制御(圧力SW/インバータ/フロート)・出力(W/kW)・電源(100V/200V/三相)・50/60Hz・口径(20A-50A)・全揚程・深井戸ジェット。',
  '11. エコキュート: 容量(370/460L)・角型/薄型・フルオート/オート/給湯専用・標準/高圧・一般/寒冷/耐塩害・タンクとヒートポンプ両方・搬入経路・脚部カバー/リモコン・200V配線。',
  '',
  '# 同一メーカー後継機種 と 他社メーカー同等品 の出力ルール（必須）',
  '- 仕様が判別できる場合、`recommendations`（同一メーカー後継機種：1〜2機種）と `cross_maker_equivalents`（他社主要メーカーの同等品：1〜2機種）を**必ず両方**出力すること。',
  '- 他社同等品は開口寸法・ダクト径・取付穴・ピッチ・排水芯・配管口径・ガス種・天板幅・電源容量・号数・能力が一致する機種を選び、他社切替時の変換部材・リモコン全交換・配管カバー/PS金枠/フィラー変更・施工注意点を `pro_view` に必ず明記すること。',
  '- メーカー特定不可や他社互換が存在しない特殊専用システムのみ `cross_maker_equivalents` を `[]` とすること。',
  '- 不明条件は推測せず missing_info_questions へ。型番不鮮明時は "特定不可" かつ confidence_score <= 0.4。枝番不確実時はシリーズ名＋「（要メーカー適合表確認）」（食洗機除く）。価格は目安幅を持たせ、改行は \\n とし有効なJSONのみ出力すること。',
  '',
  '# JSONスキーマ',
  '{"status":"identified | need_more_info | unidentifiable","category":"換気扇 | レンジフード | エアコン | 食洗機 | ビルトインガスコンロ | ビルトインIHクッキングヒーター | トイレ | 水栓・蛇口 | 給湯器 | ポンプ | エコキュート | その他","existing_device":{"maker":"メーカー名","model_number":"型番","estimated_year":"推定製造年","detected_specs":{"項目":"値"},"confidence_score":0.9},"missing_info_questions":[{"target_audience":"both","question_for_user":"一般向け質問","question_for_pro":"業者向け確認","choices":["選択肢1","わからない"]}],"recommendations":[{"tier":"標準後継（無加工推奨）","maker":"同一メーカー","model_number":"型番","product_name":"商品名","user_view":{"doctor_comment":"解説","key_benefits":["利点1"],"estimated_total_price_jpy":"工事費込目安","advice_for_ordering":"発注助言"},"pro_view":{"compatibility_note":"互換・施工要点","required_optional_parts":[{"part_name":"別売部材","condition":"条件"}],"installation_warnings":["注意点"],"reference_list_price_jpy":"定価目安"}}],"cross_maker_equivalents":[{"tier":"他社同等品（代替候補）","maker":"他社メーカー","model_number":"他社型番","product_name":"商品名","comparison_point":"仕様一致点・選定理由","user_view":{"doctor_comment":"他社変更時の解説","key_benefits":["利点1"],"estimated_total_price_jpy":"工事費込目安","advice_for_ordering":"発注助言"},"pro_view":{"compatibility_note":"他社切替時の互換・施工条件","required_optional_parts":[{"part_name":"別売・変換部材","condition":"条件"}],"installation_warnings":["他社切替時の注意点"],"reference_list_price_jpy":"定価目安"}}]}',
].join('\n');

function parseModelJson(raw: string) {
  const clean = raw.trim().replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\s*\x60{3}$/, '');
  const s = clean.indexOf('{');
  const e = clean.lastIndexOf('}');
  if (s === -1 || e === -1 || e < s) throw new Error('JSON not found');
  return JSON.parse(clean.slice(s, e + 1));
}

function filterDishwashers(list: unknown) {
  if (!Array.isArray(list)) return [];
  return list.filter((r) => r && typeof r === 'object' && ALLOWED_DISHWASHERS.has(String((r as Record<string, unknown>).model_number ?? '').trim()));
}

function sanitizeResult(data: unknown, selectedCategory: string) {
  if (!data || typeof data !== 'object') return data;
  const rec = data as Record<string, unknown>;
  if (selectedCategory !== '食洗機' && rec.category !== '食洗機') return data;
  const recommendations = filterDishwashers(rec.recommendations);
  const cross_maker_equivalents = filterDishwashers(rec.cross_maker_equivalents);
  const qs = Array.isArray(rec.missing_info_questions) ? [...rec.missing_info_questions] : [];
  const total = recommendations.length + cross_maker_equivalents.length;
  if (total === 0 && qs.length === 0) {
    qs.push({
      target_audience: 'both',
      question_for_user: '食洗機の幅（45cm/60cm）、キッチンの奥行、ドアパネルの流用希望を教えてください。',
      question_for_pro: '開口幅・天板奥行（60cm/65cm以上）・面材必須可否・下部収納撤去可否を確認してください。',
      choices: ['幅45cm', '幅60cm', '卓上型', 'わからない'],
    });
  }
  return { ...rec, status: total === 0 ? 'need_more_info' : rec.status, recommendations, cross_maker_equivalents, missing_info_questions: qs };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function isRetryable(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const st = 'status' in err && typeof err.status === 'number' ? err.status : undefined;
  if (st === 503 || st === 429) return true;
  const msg = err instanceof Error ? err.message : 'message' in err && typeof err.message === 'string' ? err.message : '';
  return /\b(503|429)\b|UNAVAILABLE|overloaded|high demand/i.test(msg);
}

async function generateWithRetry(ai: GoogleGenAI, prompt: string, parts: Array<{ inlineData: { data: string; mimeType: string } }>) {
  let lastErr: unknown;
  for (let i = 0; i <= MAX_RETRIES; i++) {
    try {
      return await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: [prompt, ...parts],
        config: { systemInstruction: SYSTEM_PROMPT, responseMimeType: 'application/json', temperature: 0.2, maxOutputTokens: 8192 },
      });
    } catch (e) {
      lastErr = e;
      if (!isRetryable(e) || i === MAX_RETRIES) throw e;
      await sleep(BASE_RETRY_DELAY_MS * 2 ** i + Math.floor(Math.random() * 250));
    }
  }
  throw lastErr;
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: 'サーバー設定エラー: GEMINI_API_KEY が未設定です' }, { status: 500 });

    const formData = await req.formData();
    const category = String(formData.get('category') || '換気扇');
    const note = String(formData.get('note') || '');
    const answers = String(formData.get('answers') || '');
    const files = formData.getAll('images').filter((v): v is File => v instanceof File && v.size > 0);

    if (!files.length) return NextResponse.json({ error: '画像を1枚以上アップロードしてください' }, { status: 400 });
    if (files.length > MAX_IMAGES) return NextResponse.json({ error: `画像は最大${MAX_IMAGES}枚までです` }, { status: 400 });
    if (files.some((f) => f.size > MAX_IMAGE_BYTES)) return NextResponse.json({ error: '1枚あたり4MB以下の画像を使用してください' }, { status: 400 });

    const imageParts = await Promise.all(
      files.map(async (f) => ({ inlineData: { data: Buffer.from(await f.arrayBuffer()).toString('base64'), mimeType: f.type || 'image/jpeg' } }))
    );

    const userPrompt = [
      `選択された品目: ${category}`,
      `ユーザー・現場からの補足メモ: ${note || 'なし'}`,
      answers ? `追加確認への回答:\n${answers}` : '',
      buildVentCalcNote(category, `${note}\n${answers}`),
      '添付写真から既存機器を特定し、同一メーカーの後継機種（recommendations）と他社メーカーの同等品（cross_maker_equivalents）の両方、および必要部材を判定してください。',
    ].filter(Boolean).join('\n');
    const ai = new GoogleGenAI({ apiKey });
    const response = await generateWithRetry(ai, userPrompt, imageParts);
    if (!response.text) return NextResponse.json({ error: 'AIから空の応答が返りました。再試行してください' }, { status: 502 });

    let parsed: unknown;
    try {
      parsed = parseModelJson(response.text);
    } catch {
      console.error('Invalid JSON from Gemini:', response.text);
      return NextResponse.json({ error: 'AIの応答形式を解析できませんでした。再試行してください' }, { status: 502 });
    }

    return NextResponse.json(sanitizeResult(parsed, category));
  } catch (error) {
    console.error('Diagnose API error:', error);
    return NextResponse.json({ error: '診断処理中にエラーが発生しました' }, { status: 500 });
  }
}

