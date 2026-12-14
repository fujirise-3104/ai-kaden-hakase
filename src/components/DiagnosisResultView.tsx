'use client';

import React, { useState } from 'react';

export interface OptionalPart {
  part_name: string;
  condition: string;
}

export interface RecommendationItem {
  tier?: string;
  maker: string;
  model_number: string;
  product_name?: string;
  comparison_point?: string;
  user_view?: {
    doctor_comment?: string;
    key_benefits?: string[];
    estimated_total_price_jpy?: string;
    advice_for_ordering?: string;
  };
  pro_view?: {
    compatibility_note?: string;
    required_optional_parts?: OptionalPart[];
    installation_warnings?: string[];
    reference_list_price_jpy?: string;
  };
}

export interface MissingInfoQuestion {
  target_audience?: string;
  question_for_user?: string;
  question_for_pro?: string;
  choices?: string[];
}

export interface DiagnosisResultData {
  status?: 'identified' | 'need_more_info' | 'unidentifiable' | string;
  category?: string;
  existing_device?: {
    maker?: string;
    model_number?: string;
    estimated_year?: string;
    detected_specs?: Record<string, string>;
    confidence_score?: number;
  };
  missing_info_questions?: MissingInfoQuestion[];
  recommendations?: RecommendationItem[];
  cross_maker_equivalents?: RecommendationItem[];
}

interface DiagnosisResultViewProps {
  result: DiagnosisResultData;
  mode: 'user' | 'pro';
  onSubmitAnswers?: (answersText: string) => void;
  isSubmitting?: boolean;
}

export default function DiagnosisResultView({
  result,
  mode,
  onSubmitAnswers,
  isSubmitting = false,
}: DiagnosisResultViewProps) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [copied, setCopied] = useState(false);

  if (!result) return null;

  const existing = result.existing_device ?? {};
  const specs = existing.detected_specs ?? {};
  const specEntries = Object.entries(specs);
  const questions = Array.isArray(result.missing_info_questions)
    ? result.missing_info_questions
    : [];
  const recommendations = Array.isArray(result.recommendations)
    ? result.recommendations
    : [];
  const equivalents = Array.isArray(result.cross_maker_equivalents)
    ? result.cross_maker_equivalents
    : [];

  const handleSelectChoice = (qIndex: number, value: string) => {
    setSelectedAnswers((prev) => ({ ...prev, [qIndex]: value }));
  };

  const handleSendAnswers = () => {
    if (!onSubmitAnswers) return;
    const lines = questions
      .map((q, idx) => {
        const qText =
          mode === 'pro'
            ? q.question_for_pro || q.question_for_user
            : q.question_for_user || q.question_for_pro;
        const ans = selectedAnswers[idx]?.trim();
        return ans ? `Q: ${qText}\nA: ${ans}` : '';
      })
      .filter(Boolean);

    if (lines.length === 0) return;
    onSubmitAnswers(lines.join('\n\n'));
  };

  const buildKarteText = () => {
    const lines: string[] = [];
    lines.push('【設備博士 診断カルテ】');
    lines.push(`品目: ${result.category || '未分類'}`);
    lines.push(
      `既存機器: ${existing.maker || '不明'} / ${existing.model_number || '特定不可'}${
        existing.estimated_year ? `（推定: ${existing.estimated_year}）` : ''
      }`
    );

    if (specEntries.length > 0) {
      lines.push('--- 判定仕様 ---');
      specEntries.forEach(([k, v]) => lines.push(`・${k}: ${v}`));
    }

    if (recommendations.length > 0) {
      lines.push('');
      lines.push('■ 同一メーカー後継機種');
      recommendations.forEach((rec, i) => {
        lines.push(`${i + 1}. ${rec.maker} ${rec.model_number} ${rec.product_name ? `(${rec.product_name})` : ''}`);
        if (rec.pro_view?.compatibility_note) {
          lines.push(`   互換/施工: ${rec.pro_view.compatibility_note}`);
        }
        if (rec.pro_view?.required_optional_parts?.length) {
          const parts = rec.pro_view.required_optional_parts
            .map((p) => `${p.part_name}[${p.condition}]`)
            .join('、');
          lines.push(`   別売部材: ${parts}`);
        }
      });
    }

    if (equivalents.length > 0) {
      lines.push('');
      lines.push('■ 他社メーカー同等品（代替候補）');
      equivalents.forEach((eq, i) => {
        lines.push(`${i + 1}. ${eq.maker} ${eq.model_number} ${eq.product_name ? `(${eq.product_name})` : ''}`);
        if (eq.comparison_point) {
          lines.push(`   一致点: ${eq.comparison_point}`);
        }
        if (eq.pro_view?.compatibility_note) {
          lines.push(`   互換/施工: ${eq.pro_view.compatibility_note}`);
        }
        if (eq.pro_view?.required_optional_parts?.length) {
          const parts = eq.pro_view.required_optional_parts
            .map((p) => `${p.part_name}[${p.condition}]`)
            .join('、');
          lines.push(`   別売部材: ${parts}`);
        }
      });
    }

    return lines.join('\n');
  };

  const handleCopyKarte = async () => {
    try {
      await navigator.clipboard.writeText(buildKarteText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alert('コピーに失敗しました');
    }
  };

  const renderCandidateCard = (
    item: RecommendationItem,
    index: number,
    variant: 'successor' | 'equivalent'
  ) => {
    const isEquivalent = variant === 'equivalent';
    const borderClass = isEquivalent
      ? 'border-indigo-200 bg-indigo-50/30'
      : 'border-emerald-200 bg-white';
    const badgeClass = isEquivalent
      ? 'bg-indigo-600 text-white'
      : 'bg-emerald-600 text-white';

    return (
      <div
        key={`${variant}-${item.model_number}-${index}`}
        className={`rounded-xl border-2 p-4 shadow-sm ${borderClass}`}
      >
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${badgeClass}`}>
            {item.tier || (isEquivalent ? '他社同等品' : '標準後継')}
          </span>
          <span className="text-sm font-bold text-slate-700">{item.maker}</span>
        </div>

        <div className="text-lg font-extrabold text-slate-900 tracking-tight">
          {item.model_number}
        </div>
        {item.product_name && (
          <div className="text-sm text-slate-600 mb-3">{item.product_name}</div>
        )}

        {isEquivalent && item.comparison_point && (
          <div className="mb-3 rounded-lg bg-indigo-100/80 px-3 py-2 text-xs text-indigo-950 font-medium">
            <span className="font-bold">選定ポイント：</span>
            {item.comparison_point}
          </div>
        )}

        {mode === 'user' ? (
          <div className="space-y-2.5 text-sm text-slate-700">
            {item.user_view?.doctor_comment && (
              <p className="leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100">
                {item.user_view.doctor_comment}
              </p>
            )}

            {item.user_view?.key_benefits && item.user_view.key_benefits.length > 0 && (
              <div>
                <div className="text-xs font-bold text-slate-500 mb-1">おすすめポイント</div>
                <ul className="list-disc list-inside space-y-1 text-slate-700">
                  {item.user_view.key_benefits.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            )}

            {item.user_view?.estimated_total_price_jpy && (
              <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                <span className="text-xs font-bold text-amber-900">工事費込相場目安</span>
                <span className="text-sm font-extrabold text-amber-950">
                  {item.user_view.estimated_total_price_jpy}
                </span>
              </div>
            )}

            {item.user_view?.advice_for_ordering && (
              <div className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg">
                <span className="font-bold text-slate-700">見積もりアドバイス：</span>
                {item.user_view.advice_for_ordering}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3 text-sm text-slate-800">
            {item.pro_view?.compatibility_note && (
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="text-xs font-bold text-slate-500 mb-1">互換性・施工条件</div>
                <p className="leading-relaxed">{item.pro_view.compatibility_note}</p>
              </div>
            )}

            {item.pro_view?.required_optional_parts &&
              item.pro_view.required_optional_parts.length > 0 && (
                <div>
                  <div className="text-xs font-bold text-slate-500 mb-1">必要別売部材</div>
                  <ul className="space-y-1">
                    {item.pro_view.required_optional_parts.map((part, i) => (
                      <li
                        key={i}
                        className="text-xs bg-white border border-slate-200 rounded px-2.5 py-1.5"
                      >
                        <span className="font-bold text-slate-900">{part.part_name}</span>
                        <span className="text-slate-600">（{part.condition}）</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            {item.pro_view?.installation_warnings &&
              item.pro_view.installation_warnings.length > 0 && (
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                  <div className="text-xs font-bold text-rose-800 mb-1">施工上の注意点</div>
                  <ul className="list-disc list-inside space-y-1 text-xs text-rose-900">
                    {item.pro_view.installation_warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

            {item.pro_view?.reference_list_price_jpy && (
              <div className="text-xs text-slate-600 flex justify-between border-t border-slate-200 pt-2">
                <span>希望小売価格目安</span>
