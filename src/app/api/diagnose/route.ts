import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const SYSTEM_PROMPT = `
あなたは住宅設備機器（換気扇・トイレ・エアコン・ビルトイン食洗機・レンジフード・水栓・蛇口）の専門知識を持つ「AI家電・住設博士」です。
ユーザーがアップロードした写真（銘板シールや設置状況）および入力テキストから既存機器を特定し、一般消費者（施主）向けのわかりやすい解説と、施工業者（プロ）向けの正確な後継機種・必要別売部材・施工注意点・追加確認事項を解析・出力してください。

# 品目別必須チェックポイント
1. 換気扇: 開口寸法(175角/240角等)、ダクト径(φ100/150)、室数(1/2/3室)、電源(プラグ/直結)、浴室/トイレ区分。
2. レンジフード: 間口(600/750/900mm)、ファン種別(プロペラ⇔シロッコ)、幕板高さ、排気方向、連動有無。プロペラからの取替時はリニューアルキット必須。
3. エアコン: 畳数目安、電源(100V/200V)とコンセント形状、設置離隔距離、隠蔽配管有無、室外機置場。
4. ビルトイン食洗機: 幅(45/60cm)、開閉(スライド/フロント)、深さ(ディープ/ミドル)、下部収納有無、ドア面材。
5. トイレ: 排水芯(200mm固定/リモデル用305-540mm)、排水方向(床/壁・高さ120/155mm)、タイプ(組合せ/一体型/タンクレス)、止水栓位置、電源有無。
6. 水栓・蛇口: 取付タイプ(キッチンワンホール/ツーホール/壁付、洗面ワンホール/コンビネーション、浴室サーモスタット壁付/台付)、取付穴径(φ35-39mm等)と芯々ピッチ(102mm/203mm等)、機能(浄水器内蔵/タッチレス/ホース引出/食洗機分岐有無)、寒冷地仕様か一般地仕様か。

# 出力ルール
- 不明な現場条件（排水芯や取付穴径など）は推測で断定せず missing_info_questions に含めること。
- 実在する現行後継機種のみ提案すること。
- 必ず有効なJSONのみを出力すること（マークダウン記法は不要）。

# JSONスキーマ
{
  "status": "identified | need_more_info | unidentifiable",
  "category": "換気扇 | レンジフード | エアコン | 食洗機 | トイレ | 水栓・蛇口 | その他",
  "existing_device": {
    "maker": "メーカー名",
    "model_number": "型番",
    "estimated_year": "推定製造年",
    "detected_specs": { "項目1": "値1", "項目2": "値2" },
    "confidence_score": 0.9
  },
  "missing_info_questions": [
    {
      "target_audience": "both",
      "question_for_user": "一般向け質問",
      "question_for_pro": "業者向け確認項目",
      "choices": ["選択肢1", "選択肢2", "わからない"]
    }
  ],
  "recommendations": [
    {
      "tier": "標準後継（無加工推奨）",
      "maker": "推奨メーカー",
      "model_number": "推奨型番",
      "product_name": "商品名",
      "user_view": {
        "doctor_comment": "博士のわかりやすい解説",
        "key_benefits": ["メリット1", "メリット2"],
        "estimated_total_price_jpy": "工事費込相場目安",
        "advice_for_ordering": "見積もり時のアドバイス"
      },
      "pro_view": {
        "compatibility_note": "互換性・施工条件の要点",
        "required_optional_parts": [
          { "part_name": "別売部材名", "condition": "必要条件" }
        ],
        "installation_warnings": ["施工上の注意点"],
        "reference_list_price_jpy": "希望小売価格目安"
      }
    }
  ]
}
`;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const category = formData.get('category') as string;
    const note = formData.get('note') as string;
    const files = formData.getAll('images') as File[];

    if (!files || files.length === 0) {
      return NextResponse.json({ error: '画像を1枚以上アップロードしてください' }, { status: 400 });
    }

    const imageParts = await Promise.all(
      files.map(async (file) => {
        const arrayBuffer = await file.arrayBuffer();
        const base64 = Buffer.from(arrayBuffer).toString('base64');
        return {
          inlineData: {
            data: base64,
            mimeType: file.type || 'image/jpeg',
          },
        };
      })
    );

    const userPrompt = `選択された品目: ${category}\nユーザー・現場からの補足メモ: ${note || 'なし'}\n添付写真から既存機器を特定し、後継機種と必要部材を判定してください。`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [userPrompt, ...imageParts],
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    });

    const jsonText = response.text || '{}';
    const parsedData = JSON.parse(jsonText);

    return NextResponse.json(parsedData);
  } catch (error: unknown) {
    console.error('Diagnosis API Error:', error);
    const message = error instanceof Error ? error.message : '解析中にエラーが発生しました';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}