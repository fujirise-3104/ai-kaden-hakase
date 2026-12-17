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

const LIGHT_RULES = [
  { label: '事務所・オフィス・勉強部屋', pattern: /事務所|オフィス|会議室|勉強|書斎|作業/, lmPerSqm: 700, classHint: '40形2灯相当（5200lmクラス）以上推奨' },
  { label: 'キッチン・台所・調理場', pattern: /キッチン|台所|厨房|調理/, lmPerSqm: 500, classHint: '40形1〜2灯相当（3200〜5200lm）または流し元灯併用' },
  { label: '店舗・商業スペース', pattern: /店舗|ショップ|サロン|医院/, lmPerSqm: 600, classHint: '空間演出に合わせてベースライト＋ダウンライト併用' },
  { label: 'リビング・居室・洋室・和室', pattern: /リビング|居室|洋室|和室|ダイニング|寝室/, lmPerSqm: 400, classHint: '8畳で約3800〜4299lm、12畳で約5000〜5499lm目安' },
  { label: '洗面所・脱衣所・トイレ・浴室', pattern: /洗面|脱衣|トイレ|便所|浴室|風呂/, lmPerSqm: 300, classHint: '防湿・防雨型（浴室/洗面）または60〜100形電球相当ダウンライト' },
  { label: '廊下・階段・玄関・納戸', pattern: /廊下|階段|玄関|ホール|納戸|倉庫/, lmPerSqm: 150, classHint: '60形電球相当（約450〜800lm）または20形ベースライト' },
];

function parseAreaSqm(text: string): number | null {
  const sqm = text.match(/(\d+(?:\.\d+)?)\s*(?:m2|m²|㎡|平米)/i);
  const jo = text.match(/(\d+(?:\.\d+)?)\s*(?:帖|畳)/);
  const tsubo = text.match(/(\d+(?:\.\d+)?)\s*坪/);
  return sqm ? Number(sqm[1]) : jo ? Number(jo[1]) * 1.65 : tsubo ? Number(tsubo[1]) * 3.3 : null;
}

function buildVentCalcNote(category: string, text: string): string {
  if (category !== '換気扇') return '';
  const area = parseAreaSqm(text);
  const rule = VENT_RULES.find((r) => r.pattern.test(text));
  if (!area || !rule) return '換気計算: 広さ・用途未入力。必要なら missing_info_questions で広さ・天井高・用途を確認すること。';
  const hm = text.match(/天井高?\s*[:：]?\s*(\d+(?:\.\d+)?)\s*m/i);
  const height = hm ? Number(hm[1]) : rule.h;
  const req = Math.ceil(area * height * rule.ach);
  return `換気計算済み(${rule.label}): 約${area.toFixed(1)}㎡×天井高${height}m×${rule.ach}回/h = 必要風量${req}m³/h、推奨風量(1.15倍)${Math.ceil(req * 1.15)}m³/h以上`;
}

function buildLightCalcNote(category: string, text: string): string {
  if (category !== '照明器具') return '';
  const area = parseAreaSqm(text);
  const rule = LIGHT_RULES.find((r) => r.pattern.test(text));
  if (!area && !rule) {
    return '照度計算: 部屋の広さ・用途未入力。既存品番が見えない場合でも、器具形状・埋込穴径または器具長さ・部屋の広さと用途を優先して選定し、不明点は missing_info_questions で確認すること。';
  }
  if (area && rule) {
    const reqLm = Math.ceil(area * rule.lmPerSqm);
    return `照度計算済み(${rule.label}): 約${area.toFixed(1)}㎡ × 基準${rule.lmPerSqm}lm/㎡ = 部屋全体の推奨総光束 約${reqLm}lm（${rule.classHint}）。複数灯設置の場合は台数で割った1灯あたり光束で選定すること。`;
  }
  if (area) {
    const reqLm = Math.ceil(area * 400);
    return `照度計算目安(一般居室基準): 約${area.toFixed(1)}㎡ × 400lm/㎡ = 部屋全体の推奨総光束 約${reqLm}lm。用途が事務所・キッチンの場合は1.3〜1.7倍で補正すること。`;
  }
  return `照度用途確認済み(${rule!.label}): ${rule!.classHint}。広さ未入力のため1灯あたりの既存ランプ相当光束（40形1灯=約2500〜3200lm、40形2灯=約5200lm、20形1灯=約800〜1600lm）も併記すること。`;
}
function buildKitchenHoodCalcNote(category: string, text: string): string {
  if (category !== '厨房フード') return '';
  const wM = text.match(/フード幅W[:：]?\s*(\d+)/);
  const dM = text.match(/フード奥行D[:：]?\s*(\d+)/);
  const hM = text.match(/距離H[:：]?\s*(\d+)/);
  const cwM = text.match(/コンロ台幅[:：]?\s*(\d+)/);
  const cdM = text.match(/コンロ台奥行[:：]?\s*(\d+)/);
  const lenM = text.match(/ダクト長さ[:：]?\s*(\d+(?:\.\d+)?)/);
  const bendM = text.match(/曲がり数[:：]?\s*(\d+)/);

  const W = wM ? Number(wM[1]) : 0;
  const D = dM ? Number(dM[1]) : 0;
  const H = hM ? Number(hM[1]) : 850;
  const cW = cwM ? Number(cwM[1]) : 0;
  const cD = cdM ? Number(cdM[1]) : 0;
  const ductLen = lenM ? Number(lenM[1]) : 0;
  const bends = bendM ? Number(bendM[1]) : 0;

  if (!W || !D) {
    return '厨房フード計算: フード間口W・奥行Dが未入力。写真から寸法が読み取れない場合は missing_info_questions でフード幅W・奥行D・距離H・熱源（ガス/電気）・口数・コンロ台サイズ・ダクト長さ/曲がり数を確認すること。';
  }

  const isGas = /ガス/.test(text);
  const isFryer = /フライヤー|焼物|中華/.test(text);
  const is3Burner = /3口/.test(text);
  const isIsland = /アイランド/.test(text);

  let faceVel = isGas ? 0.35 : 0.25;
  if (isFryer) faceVel += 0.1;
  if (is3Burner) faceVel += 0.03;

  const openArea = (W / 1000) * (D / 1000);
  const stoveArea = cW && cD ? (cW / 1000) * (cD / 1000) : 0;
  const hFactor = H > 800 ? 1 + ((H - 800) / 100) * 0.06 : 1.0;
  const islandFactor = isIsland ? 1.2 : 1.0;
  const stoveFactor = stoveArea > openArea * 0.85 ? 1.1 : 1.0;

  const baseQ = openArea * faceVel * 3600 * hFactor * islandFactor * stoveFactor;
  const recQ = Math.ceil((baseQ * 1.15) / 50) * 50;

  const ductLines = [150, 200, 250, 300].map((dia) => {
    const areaDuct = Math.PI * Math.pow(dia / 2000, 2);
    const vel = recQ / 3600 / areaDuct;
    const dynP = 0.6 * vel * vel;
    const straightLoss = ductLen > 0 ? (0.025 * (ductLen / (dia / 1000))) * dynP : 0;
    const bendLoss = bends * 0.35 * dynP;
    const hoodFilterLoss = 55;
    const totalPa = Math.round(straightLoss + bendLoss + hoodFilterLoss);
    const judge = vel > 10 ? '風速過大・騒音注意' : vel < 3 ? '径過大' : '適正流速';
    return `φ${dia}mm(ダクト内風速${vel.toFixed(1)}m/s:${judge})→必要静圧約${totalPa}Pa`;
  });

  return [
    `厨房フード自動計算結果: フード開口${W}×${D}mm(${openArea.toFixed(2)}㎡), 距離H=${H}mm` + (cW && cD ? `, コンロ台${cW}×${cD}mm` : ''),
    `設定条件: ${isGas ? 'ガス熱源(燃焼排気加算)' : '電気熱源'} / 面風速${faceVel.toFixed(2)}m/s × 補正係数(距離${hFactor.toFixed(2)}×設置${islandFactor.toFixed(2)})`,
    `算出必要風量: 約${Math.round(baseQ)}m³/h → 安全率1.15倍の推奨風量: ${recQ}m³/h 以上`,
    `接続ダクト径別の圧力損失目安(ダクト長さ${ductLen}m・曲がり${bends}個＋グリスフィルター抵抗含む): ${ductLines.join(' ／ ')}`,
    '選定指針: 推奨風量と選定機種の接続ダクト径に対応する必要静圧(Pa)を P-Q曲線上で満たすシロッコファン（ダクト排気・静圧が高い場合）または有圧換気扇（壁直付・静圧が低い場合）を選定し、根拠を明記すること。',
  ].join('\n');
}

const SYSTEM_PROMPT = [
  'あなたは住宅設備および業務用設備（換気扇・レンジフード・エアコン・食洗機・ビルトインガスコンロ・ビルトインIHクッキングヒーター・トイレ・水栓・給湯器・ポンプ・エコキュート・照明器具・厨房フード）の専門家「設備博士」です。',
  '写真と補足から既存機器を特定し、一般消費者向け解説と施工業者（プロ）向け技術情報をJSONで出力してください。',
  '',
  '# 品目別チェック要点',
  '1. 換気扇: 住宅用(天井埋込/パイプファン/一般)か業務用有圧換気扇かを判別。換気計算結果があれば推奨風量以上を選定し根拠を記載。住宅用は開口寸法・ダクト径・室数・電源、有圧は羽根径・電源(100V/三相200V)・50/60Hz・極数・給排気・環境仕様・別売部材(ウェザーカバー/シャッター/FD/網/取付枠)を確認。',
  '2. レンジフード: 間口(600/750/900)・ファン種別(プロペラ⇔シロッコ)・幕板高さ・排気方向・連動有無。プロペラからの取替はリニューアルキット必須。',
  '3. エアコン: 家庭用か業務用パッケージかを判別。家庭用は畳数・100/200V・コンセント・隠蔽配管、業務用は形状(天カセ4/2/1方向・天吊・壁掛・床置等)・馬力(P40-P280)・電源・シングル/マルチ・パネル/リモコン/分岐管/ドレンアップ・冷媒(R32/R410A/R22流用注意)を確認。',
  '4. 食洗機: ビルトインか卓上かを判別。ビルトインは幅(45/60)・スライド/フロント・深さ・奥行(60/65cm)・下部収納・パネル/面材を確認。出力型番は必ず次の3機種のみ使用し、他社該当があれば cross_maker_equivalents へ振分。適合外・未確定時は両配列を空にし質問を出すこと:',
  ...DISHWASHER_CANDIDATES.map((d) => `   - ${d.maker} / ${d.model_number}: ${d.summary}（${d.note}）`),
  '5. ビルトインガスコンロ: 天板幅(60cm/75cm)・ガス種(都市ガス12A・13A / プロパンLPG)・オーブン接続有無・電源(乾電池AC3V / 100V)・天板材質・グリル仕様・レンジフード連動・フィラー要否を確認。他社同等品はリンナイ・ノーリツ・パロマ等から同天板幅・同ガス種を提案。',
  '6. ビルトインIHクッキングヒーター: 天板幅(60cm/75cm)・電源仕様(単相200V 30A/20A、コンセント形状)・ヒーター構成・グリル仕様・下部オーブン接続・レンジフード連動を確認。他社同等品はパナソニック・三菱電機・日立等から同天板幅・同電源容量を提案。',
  '7. トイレ: 大便器(排水芯200/リモデル305-540・床/壁排水・タイプ・止水栓)か小便器・自動水栓を判別。既存品番や排水芯(200mmかリモデルか)・排水方向(床か壁か)が未確定な場合は推測で機種を出さず、両配列を空にして missing_info_questions で排水芯・排水方向を確認すること。',
  '8. 水栓・蛇口: 取付タイプ(キッチン/洗面/浴室、ワンホール/ツーホール/壁付/台付)・穴径・芯々ピッチ(102/203mm)・浄水/タッチレス/分岐・一般地/寒冷地。',
  '9. 給湯器: 熱源(都市ガス/LP/石油)・号数(16/20/24)・追焚(給湯専用/オート/フルオート/暖房付)・設置(屋外壁掛/据置/PS標準・扉内排気方向)・従来/エコジョーズ・リモコン/配管カバー。他社同等品はノーリツ・リンナイ・パロマ等から同仕様機種を提案し、リモコン全交換・配管カバー/PS金枠変更を明記。',
  '10. ポンプ: 種別(浅井戸/深井戸/受水槽/加圧/循環/水中)・制御(圧力SW/インバータ/フロート)・出力(W/kW)・電源(100V/200V/三相)・50/60Hz・口径(20A-50A)・全揚程・深井戸ジェット。',
  '11. エコキュート: 容量(370/460L)・角型/薄型・フルオート/オート/給湯専用・標準/高圧・一般/寒冷/耐塩害・タンクとヒートポンプ両方・搬入経路・脚部カバー/リモコン・200V配線。',
  '12. 照明器具（蛍光灯→LED交換）: 品番シールが見えないケースが多いため、写真と補足から①器具形状（ダウンライト丸型・角型／ベースライト逆富士・トラフ・埋込下面開放／シーリングライト／流し元灯／浴室・防湿灯）、②寸法（ダウンライト埋込穴径 φ100/φ125/φ150mm、直管ベースの全長 40形約1250mm・20形約630mm と幅 150/230mm）、③ランプ種別・本数（40形1灯/2灯、FCL丸形、FDL/FHTコンパクト形等）、④光源色（昼白色5000K/昼光色6500K/温白色3500K/電球色2700K）、⑤部屋の広さと用途からの推奨光束（lm）で機種選定を行うこと。選定メーカーはパナソニック（iDシリーズ・XADシリーズ等）、オーデリック、東芝ライテック（TENQOOシリーズ等）の大手3社を中心に選定すること。なお既存蛍光灯からのLEDランプ単体交換（バイパス工事なし）は発火・発煙リスクがあるため禁止とし、原則「LED器具ごと一式交換（直結電気工事は電気工事士資格が必要／シーリングは引掛シーリング対応確認）」を案内すること。器具形状や埋込穴径・長さが未確定の場合は無理に型番を出さず、両配列を空にして missing_info_questions で確認すること。',
  '13. 厨房フード（業務用換気）: 厨房フード自動計算結果（推奨風量 m³/h および接続ダクト径別の必要静圧 Pa）を基準に、①ダクト排気・静圧が高い現場ではシロッコファン・キャビネットファン（三菱電機 BFSシリーズ、パナソニック FY-NCFシリーズ等）、②壁直付排気・低静圧の現場では業務用有圧換気扇（三菱電機 EWF/EFGシリーズ、パナソニック FY-Gシリーズ等）を選定すること。選定した換気扇の接続ダクト径（φ150/φ200/φ250/φ300等）に対応する圧力損失と推奨風量を満たす根拠、および別売部材（グリスフィルター・防火ダンパーFD・ステンレス製ウェザーカバー・防鳥網・シャッター・電源100V/三相200V確認）を pro_view に必ず記載すること。',
  '',
  '# 同一メーカー後継機種 と 他社メーカー同等品 の出力ルール（必須）',
  '- 仕様が判別できる場合、`recommendations`（同一メーカー後継機種：1〜2機種）と `cross_maker_equivalents`（他社主要メーカーの同等品：1〜2機種）を**必ず両方**出力すること。既存メーカー不明の場合は、最も標準的な大手メーカーを `recommendations`、他社大手を `cross_maker_equivalents` に入れること。',
  '- 他社同等品は開口寸法・埋込穴径・器具長さ・ダクト径・風量・静圧・取付穴・ピッチ・排水芯・配管口径・ガス種・天板幅・電源容量・号数・能力が一致する機種を選び、他社切替時の変換部材・リニューアルプレート・リモコン全交換・配管カバー/PS金枠/フィラー変更・施工注意点を `pro_view` に必ず明記すること。',
  '- 不明条件は推測せず missing_info_questions へ。型番不鮮明時は "特定不可" かつ confidence_score <= 0.4。枝番不確実時はシリーズ名＋「（要メーカー適合表確認）」（食洗機除く）。価格は目安幅を持たせ、改行は \\n とし有効なJSONのみ出力すること。',
  '',
  '# JSONスキーマ',
  '{"status":"identified | need_more_info | unidentifiable","category":"換気扇 | レンジフード | エアコン | 食洗機 | ビルトインガスコンロ | ビルトインIHクッキングヒーター | トイレ | 水栓・蛇口 | 給湯器 | ポンプ | エコキュート | 照明器具 | 厨房フード | その他","existing_device":{"maker":"メーカー名","model_number":"型番","estimated_year":"推定製造年","detected_specs":{"項目":"値"},"confidence_score":0.9},"missing_info_questions":[{"target_audience":"both","question_for_user":"一般向け質問","question_for_pro":"業者向け確認","choices":["選択肢1","わからない"]}],"recommendations":[{"tier":"標準後継（無加工推奨）","maker":"同一メーカー","model_number":"型番","product_name":"商品名","user_view":{"doctor_comment":"解説","key_benefits":["利点1"],"estimated_total_price_jpy":"工事費込目安","advice_for_ordering":"発注助言"},"pro_view":{"compatibility_note":"互換・施工要点","required_optional_parts":[{"part_name":"別売部材","condition":"条件"}],"installation_warnings":["注意点"],"reference_list_price_jpy":"定価目安"}}],"cross_maker_equivalents":[{"tier":"他社同等品（代替候補）","maker":"他社メーカー","model_number":"他社型番","product_name":"商品名","comparison_point":"仕様一致点・選定理由","user_view":{"doctor_comment":"他社変更時の解説","key_benefits":["利点1"],"estimated_total_price_jpy":"工事費込目安","advice_for_ordering":"発注助言"},"pro_view":{"compatibility_note":"他社切替時の互換・施工条件","required_optional_parts":[{"part_name":"別売・変換部材","condition":"条件"}],"installation_warnings":["他社切替時の注意点"],"reference_list_price_jpy":"定価目安"}}]}',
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

function sanitizeResult(data: unknown, selectedCategory: string, contextText: string) {
  if (!data || typeof data !== 'object') return data;
  const rec = data as Record<string, unknown>;
  const cat = selectedCategory || String(rec.category || '');
  const qs = Array.isArray(rec.missing_info_questions) ? [...rec.missing_info_questions] : [];

  if (cat === '食洗機') {
    const recommendations = filterDishwashers(rec.recommendations);
    const cross_maker_equivalents = filterDishwashers(rec.cross_maker_equivalents);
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

  if (cat === '照明器具') {
    const hasDimOrShape = /(?:φ|Φ|埋込穴|100|125|150|200|40形|20形|1250|630|逆富士|トラフ|ダウンライト|シーリング|流し元|ブラケット)/i.test(contextText) || Number((rec.existing_device as Record<string, unknown>)?.confidence_score ?? 0) >= 0.7;
    if (!hasDimOrShape) {
      if (qs.length === 0) {
        qs.push({
          target_audience: 'both',
          question_for_user: '照明の形（ダウンライト・逆富士・シーリング等）、穴の直径や本体の長さ、部屋の広さと用途を教えてください。',
          question_for_pro: '器具形状・埋込穴径（φ100/125/150等）または器具全長（40形/20形）・幅・部屋の広さ/用途・電源を確認してください。',
          choices: ['ダウンライト(φ100〜150)', 'ベースライト(逆富士/トラフ40形)', 'シーリングライト', 'わからない'],
        });
      }
      return { ...rec, status: 'need_more_info', recommendations: [], cross_maker_equivalents: [], missing_info_questions: qs };
    }
  }

  if (cat === 'トイレ') {
    const exModel = String((rec.existing_device as Record<string, unknown>)?.model_number || '');
    const hasDrainInfo = /(?:200|リモデル|305|540|床排水|壁排水|床上|CS|BC|DT|SH|TCF)/i.test(`${exModel} ${contextText}`);
    if (!hasDrainInfo && exModel === '特定不可') {
      if (qs.length === 0) {
        qs.push({
          target_audience: 'both',
          question_for_user: '排水の向き（床排水・壁排水）と、便器側面の品番シールまたは壁から排水管までの距離を教えてください。',
          question_for_pro: '床排水/壁排水の区分および排水芯（200mm標準 / リモデル305〜540mm）・既存便器品番を確認してください。',
          choices: ['床排水（標準200mm）', '床排水（リモデル）', '壁排水（床上排水）', 'わからない'],
        });
      }
      return { ...rec, status: 'need_more_info', recommendations: [], cross_maker_equivalents: [], missing_info_questions: qs };
    }
  }

  return data;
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

    const combinedText = `${note}\n${answers}`;
    const userPrompt = [
      `選択された品目: ${category}`,
      `ユーザー・現場からの補足メモ: ${note || 'なし'}`,
      answers ? `追加確認への回答:\n${answers}` : '',
      buildVentCalcNote(category, combinedText),
      buildLightCalcNote(category, combinedText),
      buildKitchenHoodCalcNote(category, combinedText),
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

    return NextResponse.json(sanitizeResult(parsed, category, combinedText));
  } catch (error) {
    console.error('Diagnose API error:', error);
    return NextResponse.json({ error: '診断処理中にエラーが発生しました' }, { status: 500 });
  }
}

