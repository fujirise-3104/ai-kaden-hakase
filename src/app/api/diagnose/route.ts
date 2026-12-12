import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_RETRIES = 2;
const BASE_RETRY_DELAY_MS = 800;

const DISHWASHER_CANDIDATES = [
  {
    model_number: 'NP-45CD1S',
    maker: 'Panasonic',
    summary: '幅45cm・ディープ・スライドオープン（ドアパネル型）',
    install_note: 'パネル流用可否と下部収納の有無を確認',
  },
  {
    model_number: 'RSW-F402CA-B',
    maker: 'リンナイ',
    summary: '幅45cm・奥行60cm対応・フロントオープン',
    install_note: '外形H755〜855×W448×D564mm、下部収納の撤去可否を確認',
  },
  {
    model_number: 'EW-45R2S',
    maker: '三菱電機',
    summary: '幅45cm・浅型（天板奥行65cm以上）・静音重視',
    install_note: 'ドア面材必須のキッチンでは面材対応型へ切替',
  },
];

const ALLOWED_DISHWASHER_MODELS = new Set(
  DISHWASHER_CANDIDATES.map((item) => item.model_number)
);

const VENTILATION_RULES = [
  { label: '厨房・飲食店キッチン', pattern: /厨房|飲食|キッチン|調理/, ach: 30, defaultHeight: 2.7 },
  { label: '浴室・洗面脱衣所', pattern: /浴室|風呂|ユニットバス|洗面|脱衣/, ach: 8, defaultHeight: 2.2 },
  { label: 'トイレ', pattern: /トイレ|便所|手洗/, ach: 8, defaultHeight: 2.4 },
  { label: '事務所・店舗', pattern: /事務所|オフィス|店舗|会議室/, ach: 5, defaultHeight: 2.7 },
  { label: '居室・寝室（24時間換気）', pattern: /居室|寝室|リビング|洋室|和室|24時間/, ach: 0.5, defaultHeight: 2.4 },
];

function buildVentilationCalcNote(category: string, text: string): string {
  if (category !== '換気扇') return '';

  const areaSqmMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:m2|m²|㎡|平米)/i);
  const joMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:帖|畳)/);
  const tsuboMatch = text.match(/(\d+(?:\.\d+)?)\s*坪/);

  let areaSqm: number | null = null;
  if (areaSqmMatch) areaSqm = Number(areaSqmMatch[1]);
  else if (joMatch) areaSqm = Number(joMatch[1]) * 1.65;
  else if (tsuboMatch) areaSqm = Number(tsuboMatch[1]) * 3.3;

  const rule = VENTILATION_RULES.find((item) => item.pattern.test(text));
  if (!areaSqm || !rule) {
    return '換気計算ステータス: 部屋の広さまたは用途が未入力のため自動計算なし。風量選定が必要なら missing_info_questions で広さ（帖/㎡）・天井高・用途を確認すること。';
  }

  const heightMatch = text.match(/天井高?\s*[:：]?\s*(\d+(?:\.\d+)?)\s*m/i);
  const heightM = heightMatch ? Number(heightMatch[1]) : rule.defaultHeight;
  const requiredCmh = Math.ceil(areaSqm * heightM * rule.ach);
  const recommendedCmh = Math.ceil(requiredCmh * 1.15);

  return [
    `換気計算結果（サーバー計算済み・用途: ${rule.label}）:`,
    `床面積 約${areaSqm.toFixed(1)}㎡ × 天井高 ${heightM}m × 換気回数 ${rule.ach}回/h = 必要風量 ${requiredCmh} m³/h`,
    `ダクト抵抗余裕込み（1.15倍）の推奨風量目安: ${recommendedCmh} m³/h 以上（有圧換気扇の場合は50Hz/60Hz差も確認すること）`,
  ].join('\n');
}

const DISHWASHER_PROMPT_RULE = [
  '4. 食洗機: ビルトイン食洗機か卓上型(据置型)かを自動判別すること。',
  '   - ビルトインの場合: 幅(45/60cm)、開閉(スライド/フロント)、深さ(ディープ/ミドル・浅型)、天板奥行(60cm/65cm以上)、下部収納有無、ドアパネル/ドア面材を確認すること。',
  '   - 誤提案防止: recommendations の model_number は次の許可リスト内の型番のみ出力し、記憶にある旧型番は絶対に出力しないこと。',
  ...DISHWASHER_CANDIDATES.map(
    (item) =>
      `     - ${item.maker} / ${item.model_number}: ${item.summary}（施工注意: ${item.install_note}）`
  ),
  '   - 幅60cm・ドア面材必須・卓上型など上記3機種に適合しない場合や条件未確定の場合は、無理に型番を出さず recommendations を空配列にして missing_info_questions に確認項目を入れること。',
].join('\n');

const SYSTEM_PROMPT = [
  'あなたは住宅設備機器および業務用・産業用設備機器（換気扇［住宅用・有圧換気扇］・トイレ［大便器・小便器・自動水栓］・エアコン［家庭用・業務用］・ビルトイン食洗機・レンジフード・水栓・蛇口・給湯器・ポンプ・エコキュート）の専門知識を持つ「設備博士」です。',
  'ユーザーがアップロードした写真（銘板シールや設置状況）および入力テキストから既存機器を特定し、一般消費者（施主・店舗オーナー）向けのわかりやすい解説と、施工業者（プロ）向けの正確な後継機種・必要別売部材・施工注意点・追加確認事項を解析・出力してください。',
  '',
  '# 品目別必須チェックポイント',
  '1. 換気扇: 住宅用(天井埋込形・パイプファン・一般換気扇)か業務用・産業用の「有圧換気扇」かを自動判別すること。サーバーから換気計算結果が渡された場合は、その推奨風量（m³/h）を満たす機種を選定し、解説にも風量根拠を含めること。',
  '   - 住宅用の場合: 開口寸法(175角/240角等)、ダクト径(φ100/150)、室数(1/2/3室)、電源(プラグ/直結)、浴室/トイレ/居室区分。',
  '   - 有圧換気扇の場合: 羽根径(20/25/30/35/40/50/60cm等)、電源(単相100V/三相200V動力)と周波数(50Hz/60Hz)、極数(4P/6P等)、排気専用か給気形か、設置環境仕様(標準/厨房用/防爆形/耐塩害・耐湿/低騒音)、別売部材(ウェザーカバー・電気式/風圧式シャッター・防火ダンパー・防鳥網/防虫網・取付枠)の有無と材質(鋼板/ステンレス)。',
  '2. レンジフード: 間口(600/750/900mm)、ファン種別(プロペラ⇔シロッコ)、幕板高さ、排気方向、連動有無。プロペラからの取替時はリニューアルキット必須。',
  '3. エアコン: 家庭用(ルームエアコン)か業務用(パッケージエアコン)かを自動判別すること。',
  '   - 家庭用の場合: 畳数目安、電源(100V/200V)とコンセント形状、設置離隔距離、隠蔽配管有無、室外機置場。',
  '   - 業務用の場合: 室内機形状(天井カセット4方向/2方向/1方向・天井吊形・壁掛形・床置形・ビルトイン)、能力・馬力(P40〜P280形/1.5〜10馬力)、電源(単相200V/三相200V動力)、シングル/同時ツイン・トリプル等のマルチ構成、別売部材(化粧パネル・ワイヤード/ワイヤレスリモコン・分岐管・ドレンアップキット)、冷媒種別(R32/R410A/R22)と既存配管流用可否(R22からの入替時は配管洗浄や更新の注意点)、室外機置場・搬入経路。',
  DISHWASHER_PROMPT_RULE,
  '5. トイレ: 大便器か小便器(および小便器用自動水栓・フラッシュバルブ)かを自動判別すること。',
  '   - 大便器の場合: 排水芯(200mm固定/リモデル用305-540mm)、排水方向(床/壁・高さ120/155mm)、タイプ(組合せ/一体型/タンクレス)、止水栓位置、電源有無。',
  '   - 小便器・自動水栓の場合: 陶器一体型センサー(ストール小便器等)か外付け自動フラッシュバルブ(後付けセンサー・押しボタン式フラッシュバルブからの改修含む)か、設置タイプ(露出型/壁埋込型と化粧パネル寸法・ボックス奥行き)、電源方式(AC100V/乾電池式/自己発電式)、給水口径(13A/15A等)とスパッド接続形状・壁面からの芯寸法、既存陶器メーカー・品番(TOTO/LIXIL等)。',
  '6. 水栓・蛇口: 取付タイプ(キッチンワンホール/ツーホール/壁付、洗面ワンホール/コンビネーション、浴室サーモスタット壁付/台付)、取付穴径(φ35-39mm等)と芯々ピッチ(102mm/203mm等)、機能(浄水器内蔵/タッチレス/ホース引出/食洗機分岐有無)、寒冷地仕様か一般地仕様か。',
  '7. 給湯器: 熱源(都市ガス12A・13A/LPガス/石油)、号数(16/20/24号)、追い焚き機能(給湯専用/オート/フルオート/暖房付)、設置形態(屋外壁掛/据置/PS標準/PS扉内前方・上方・後方排気)、従来型かエコジョーズか(ドレン排水経路の有無)、リモコン型番と配管カバー・排気カバー有無。',
  '8. ポンプ: 用途・種別(浅井戸/深井戸/受水槽給水/加圧・ブースター/温水・冷温水循環/汚水・雑排水・湧水の水中ポンプ)、制御方式(圧力スイッチ/インバータ/フロート自動・交互)、定格出力(W/kW)、電源(単相100V/単相200V/三相200V)と周波数(50Hz/60Hz/共用)、吸込・吐出口径(20A/25A/32A/40A/50A等)とフランジ・ねじ接続、全揚程・吐出量、深井戸の場合はジェット部(シングル/ダブル)と井戸径、設置場所(屋外/屋内/ピット内)と凍結対策・呼水・逆止弁・フート弁・防振継手の状態。',
  '9. エコキュート: 貯湯タンク容量(370L/460L等)と形状(角型/薄型)、給湯タイプ(フルオート/オート/給湯専用)、水圧(標準/高圧)、仕様(一般地/寒冷地/耐塩害・耐重塩害)、貯湯タンクとヒートポンプ両方の銘板型番、設置場所と搬入経路(幅・段差・狭小地)、基礎状態とアンカー、脚部カバー・リモコン型番、逃し弁・減圧弁・ドレン排水経路、分電盤ブレーカー容量と200V配線。',
  '',
  '# 出力ルール',
  '- 不明な現場条件（換気扇の開口寸法・部屋の広さ/用途や有圧換気扇の電源・周波数・ウェザーカバー/シャッター有無、排水芯や取付穴径、ガス種やPS排気方向、小便器自動水栓の露出/埋込や電源方式・給水口径、業務用エアコンの馬力・電源・パネル/リモコン種別・マルチ構成、ポンプの電源・周波数・井戸深さや配管口径など）は推測で断定せず missing_info_questions に含めること。',
  '- 銘板が不鮮明で型番を断定できない場合は model_number を "特定不可" とし、confidence_score を 0.4 以下にすること。',
  '- 末尾の枝番・色記号まで確信がない型番は無理に断定せず、シリーズ名＋「（要メーカー適合表確認）」と明記すること（ただし食洗機は上記許可リスト内の型番をそのまま使用すること）。',
  '- 価格・希望小売価格は断定せず「目安」として幅を持たせること。',
  '- 文字列内の改行は必ず \\n にエスケープし、有効なJSONオブジェクトのみを出力すること。',
  '',
  '# JSONスキーマ',
  '{',
  '  "status": "identified | need_more_info | unidentifiable",',
  '  "category": "換気扇 | レンジフード | エアコン | 食洗機 | トイレ | 水栓・蛇口 | 給湯器 | ポンプ | エコキュート | その他",',
  '  "existing_device": {',
  '    "maker": "メーカー名",',
  '    "model_number": "型番",',
  '    "estimated_year": "推定製造年",',
  '    "detected_specs": { "項目1": "値1", "項目2": "値2" },',
  '    "confidence_score": 0.9',
  '  },',
  '  "missing_info_questions": [',
  '    {',
  '      "target_audience": "both",',
  '      "question_for_user": "一般向け質問",',
  '      "question_for_pro": "業者向け確認項目",',
  '      "choices": ["選択肢1", "選択肢2", "わからない"]',
  '    }',
  '  ],',
  '  "recommendations": [',
  '    {',
  '      "tier": "標準後継（無加工推奨）",',
  '      "maker": "推奨メーカー",',
  '      "model_number": "推奨型番",',
  '      "product_name": "商品名",',
  '      "user_view": {',
  '        "doctor_comment": "設備博士としてのわかりやすい解説",',
  '        "key_benefits": ["メリット1", "メリット2"],',
  '        "estimated_total_price_jpy": "工事費込相場目安",',
  '        "advice_for_ordering": "見積もり時のアドバイス"',
  '      },',
  '      "pro_view": {',
  '        "compatibility_note": "互換性・施工条件の要点",',
  '        "required_optional_parts": [',
  '          { "part_name": "別売部材名", "condition": "必要条件" }',
  '        ],',
  '        "installation_warnings": ["施工上の注意点"],',
  '        "reference_list_price_jpy": "希望小売価格目安"',
  '      }',
  '    }',
  '  ]',
  '}',
].join('\n');

function parseModelJson(raw: string) {
  const withoutFence = raw
    .trim()
    .replace(/^\x60{3}(?:json)?\s*/i, '')
    .replace(/\s*\x60{3}$/, '');

  const start = withoutFence.indexOf('{');
  const end = withoutFence.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) {
    throw new Error('JSONオブジェクトが見つかりません');
  }

  const sliced = withoutFence.slice(start, end + 1);
  return JSON.parse(sliced);
}

function sanitizeDishwasherResult(data: unknown, selectedCategory: string) {
  if (!data || typeof data !== 'object') return data;
  const record = data as Record<string, unknown>;
  const isDishwasher =
    selectedCategory === '食洗機' || record.category === '食洗機';
  if (!isDishwasher) return data;

  const rawRecs = Array.isArray(record.recommendations)
    ? record.recommendations
    : [];
  const filteredRecs = rawRecs.filter((rec) => {
    if (!rec || typeof rec !== 'object') return false;
    const model = (rec as Record<string, unknown>).model_number;
    return (
      typeof model === 'string' &&
      ALLOWED_DISHWASHER_MODELS.has(model.trim())
    );
  });

  const nextQuestions = Array.isArray(record.missing_info_questions)
    ? [...record.missing_info_questions]
    : [];

  if (filteredRecs.length === 0 && nextQuestions.length === 0) {
    nextQuestions.push({
      target_audience: 'both',
      question_for_user:
        '食洗機の幅（45cm/60cm）、キッチンの奥行、ドアパネルの流用希望を教えてください。',
      question_for_pro:
        '開口幅・天板奥行（60cm/65cm以上）・面材必須可否・下部収納撤去可否を確認してください。',
      choices: ['幅45cm', '幅60cm', '卓上型', 'わからない'],
    });
  }

  return {
    ...record,
    status: filteredRecs.length === 0 ? 'need_more_info' : record.status,
    recommendations: filteredRecs,
    missing_info_questions: nextQuestions,
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const status =
    'status' in error && typeof error.status === 'number'
      ? error.status
      : undefined;
  if (status === 503 || status === 429) return true;

  const message =
    error instanceof Error
      ? error.message
      : 'message' in error && typeof error.message === 'string'
        ? error.message
        : '';
  return /\b(503|429)\b|UNAVAILABLE|overloaded|high demand/i.test(message);
}

async function generateWithRetry(
  ai: GoogleGenAI,
  userPrompt: string,
  imageParts: Array<{ inlineData: { data: string; mimeType: string } }>
) {
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
        return await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: [userPrompt, ...imageParts],
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          temperature: 0.2,
          maxOutputTokens: 8192,
        },
      });
    } catch (error) {
      lastError = error;
      if (!isRetryableError(error) || attempt === MAX_RETRIES) {
        throw error;
      }
      const jitter = Math.floor(Math.random() * 250);
      const delay = BASE_RETRY_DELAY_MS * 2 ** attempt + jitter;
      console.warn(
        `Gemini temporary error (attempt ${attempt + 1}), retrying in ${delay}ms`
      );
      await sleep(delay);
    }
  }

  throw lastError;
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'サーバー設定エラー: GEMINI_API_KEY が未設定です' },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const category = String(formData.get('category') ?? '未選択');
    const note = String(formData.get('note') ?? '').trim();
    const answers = String(formData.get('answers') ?? '').trim();
    const files = formData
      .getAll('images')
      .filter((item): item is File => item instanceof File && item.size > 0);

    if (files.length === 0) {
      return NextResponse.json(
        { error: '画像を1枚以上アップロードしてください' },
        { status: 400 }
      );
    }

    if (files.length > MAX_IMAGES) {
      return NextResponse.json(
        { error: `画像は最大${MAX_IMAGES}枚までです` },
        { status: 400 }
      );
    }

    const oversized = files.find((file) => file.size > MAX_IMAGE_BYTES);
    if (oversized) {
      return NextResponse.json(
        { error: '1枚あたり4MB以下の画像にしてください' },
        { status: 400 }
      );
    }

    const imageParts = await Promise.all(
      files.map(async (file) => {
        const arrayBuffer = await file.arrayBuffer();
        return {
          inlineData: {
            data: Buffer.from(arrayBuffer).toString('base64'),
            mimeType: file.type || 'image/jpeg',
          },
        };
      })
    );

    const ventilationNote = buildVentilationCalcNote(
      category,
      `${note}\n${answers}`
    );

    const userPrompt = [
      `選択された品目: ${category}`,
      `ユーザー・現場からの補足メモ: ${note || 'なし'}`,
      answers ? `追加確認への回答:\n${answers}` : '',
      ventilationNote,
      '添付写真から既存機器を特定し、後継機種と必要部材を判定してください。',
    ]
      .filter(Boolean)
      .join('\n');

    const ai = new GoogleGenAI({ apiKey });
    const response = await generateWithRetry(ai, userPrompt, imageParts);

    const jsonText = response.text;
    if (!jsonText) {
      return NextResponse.json(
        {
          error:
            'AIから空の応答が返りました。写真を撮り直して再試行してください',
        },
        { status: 502 }
      );
    }

    let parsedData: unknown;
    try {
      parsedData = parseModelJson(jsonText);
    } catch {
      console.error('Invalid JSON from Gemini:', jsonText);
      return NextResponse.json(
        { error: 'AIの応答形式を解析できませんでした。再試行してください' },
        { status: 502 }
      );
    }

    const sanitized = sanitizeDishwasherResult(parsedData, category);
    return NextResponse.json(sanitized);
  } catch (error) {
    console.error('Diagnose API error:', error);
    return NextResponse.json(
      { error: '診断処理中にエラーが発生しました' },
      { status: 500 }
    );
  }
}
   
