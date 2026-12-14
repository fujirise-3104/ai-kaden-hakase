'use client';

import React, { useState } from 'react';

const h = React.createElement;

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
        lines.push(
          `${i + 1}. ${rec.maker} ${rec.model_number} ${
            rec.product_name ? `(${rec.product_name})` : ''
          }`
        );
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
        lines.push(
          `${i + 1}. ${eq.maker} ${eq.model_number} ${
            eq.product_name ? `(${eq.product_name})` : ''
          }`
        );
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

    return h(
      'div',
      {
        key: `${variant}-${item.model_number}-${index}`,
        className: `rounded-xl border-2 p-4 shadow-sm ${borderClass}`,
      },
      h(
        'div',
        { className: 'flex flex-wrap items-center gap-2 mb-2' },
        h(
          'span',
          { className: `text-xs font-bold px-2.5 py-0.5 rounded-full ${badgeClass}` },
          item.tier || (isEquivalent ? '他社同等品' : '標準後継')
        ),
        h('span', { className: 'text-sm font-bold text-slate-700' }, item.maker)
      ),
      h(
        'div',
        { className: 'text-lg font-extrabold text-slate-900 tracking-tight' },
        item.model_number
      ),
      item.product_name
        ? h('div', { className: 'text-sm text-slate-600 mb-3' }, item.product_name)
        : null,
      isEquivalent && item.comparison_point
        ? h(
            'div',
            {
              className:
                'mb-3 rounded-lg bg-indigo-100/80 px-3 py-2 text-xs text-indigo-950 font-medium',
            },
            h('span', { className: 'font-bold' }, '選定ポイント：'),
            item.comparison_point
          )
        : null,
      mode === 'user'
        ? h(
            'div',
            { className: 'space-y-2.5 text-sm text-slate-700' },
            item.user_view?.doctor_comment
              ? h(
                  'p',
                  {
                    className:
                      'leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100',
                  },
                  item.user_view.doctor_comment
                )
              : null,
            item.user_view?.key_benefits && item.user_view.key_benefits.length > 0
              ? h(
                  'div',
                  null,
                  h(
                    'div',
                    { className: 'text-xs font-bold text-slate-500 mb-1' },
                    'おすすめポイント'
                  ),
                  h(
                    'ul',
                    { className: 'list-disc list-inside space-y-1 text-slate-700' },
                    item.user_view.key_benefits.map((b, i) => h('li', { key: i }, b))
                  )
                )
              : null,
            item.user_view?.estimated_total_price_jpy
              ? h(
                  'div',
                  {
                    className:
                      'flex items-center justify-between bg-amber-50 border border-amber-200 rounded-lg px-3 py-2',
                  },
                  h(
                    'span',
                    { className: 'text-xs font-bold text-amber-900' },
                    '工事費込相場目安'
                  ),
                  h(
                    'span',
                    { className: 'text-sm font-extrabold text-amber-950' },
                    item.user_view.estimated_total_price_jpy
                  )
                )
              : null,
            item.user_view?.advice_for_ordering
              ? h(
                  'div',
                  { className: 'text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg' },
                  h('span', { className: 'font-bold text-slate-700' }, '見積もりアドバイス：'),
                  item.user_view.advice_for_ordering
                )
              : null
          )
        : h(
            'div',
            { className: 'space-y-3 text-sm text-slate-800' },
            item.pro_view?.compatibility_note
              ? h(
                  'div',
                  { className: 'bg-slate-50 p-3 rounded-lg border border-slate-200' },
                  h(
                    'div',
                    { className: 'text-xs font-bold text-slate-500 mb-1' },
                    '互換性・施工条件'
                  ),
                  h('p', { className: 'leading-relaxed' }, item.pro_view.compatibility_note)
                )
              : null,
            item.pro_view?.required_optional_parts &&
              item.pro_view.required_optional_parts.length > 0
              ? h(
                  'div',
                  null,
                  h(
                    'div',
                    { className: 'text-xs font-bold text-slate-500 mb-1' },
                    '必要別売部材'
                  ),
                  h(
                    'ul',
                    { className: 'space-y-1' },
                    item.pro_view.required_optional_parts.map((part, i) =>
                      h(
                        'li',
                        {
                          key: i,
