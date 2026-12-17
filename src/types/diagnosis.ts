export type CategoryType =
  | '換気扇'
  | 'レンジフード'
  | 'エアコン'
  | '食洗機'
  | 'ビルトインガスコンロ'
  | 'ビルトインIHクッキングヒーター'
  | 'トイレ'
  | '水栓・蛇口'
  | '給湯器'
  | 'ポンプ'
  | 'エコキュート'
  | '照明器具'
  | '厨房フード'
  | 'その他';

export interface MissingInfoQuestion {
  target_audience: 'both' | 'user' | 'pro';
  question_for_user: string;
  question_for_pro: string;
  choices: string[];
}

export interface Recommendation {
  tier: string;
  maker: string;
  model_number: string;
  product_name: string;
  comparison_point?: string;
  user_view: {
    doctor_comment: string;
    key_benefits: string[];
    estimated_total_price_jpy: string;
    advice_for_ordering: string;
  };
  pro_view: {
    compatibility_note: string;
    required_optional_parts: {
      part_name: string;
      condition: string;
    }[];
    installation_warnings: string[];
    reference_list_price_jpy: string;
  };
}

export interface DiagnosisResult {
  status: 'identified' | 'need_more_info' | 'unidentifiable';
  category: CategoryType;
  existing_device: {
    maker: string;
    model_number: string;
    estimated_year?: string;
    detected_specs: Record<string, string>;
    confidence_score: number;
  };
  missing_info_questions: MissingInfoQuestion[];
  recommendations: Recommendation[];
  cross_maker_equivalents?: Recommendation[];
}
