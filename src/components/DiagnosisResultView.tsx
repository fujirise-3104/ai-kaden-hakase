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
  status?: string;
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

interface Props {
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
}: Props) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [copied, setCopied] = useState(false);

  if (!result) return null;

  const existing = result.existing_device ?? {};
  const specEntries = Object.entries(existing.detected_specs ?? {});
  const questions = Array.isArray(result.missing_info_questions) ? result.missing_info_questions : [];
  const recs = Array.isArray(result.recommendations) ? result.recommendations : [];
  const eqs = Array.isArray(result.cross_maker_equivalents) ? result.cross_maker_equivalents : [];

  const handleSendAnswers = () => {
    if (!onSubmitAnswers) return;
    const text = questions
      .map((q, idx) => {
        const qText = mode === 'pro' ? q.question_for_pro || q.question_for_user : q.question_for_user || q.question_for_pro;
        const ans = answers[idx]?.trim();
        return ans ? `Q: ${qText}\nA: ${ans}` : '';
      })
      .filter(Boolean)
      .join('\n\n');
    if (text) onSubmitAnswers(text);
  };

  const handleCopyKarte = async () => {
    const lines = [
      '【設備博士 診断カルテ】',
      `品目: ${result.category || '未分類'}`,
      `既存機器: ${existing.maker || '不明'} / ${existing.model_number || '特定不可'}${existing.estimated_year ? `（推定: ${existing.estimated_year}）` : ''}`,
    ];
    if (specEntries.length > 0) {
      lines.push('--- 判定仕様 ---');
      specEntries.forEach(([k, v]) => lines.push(`・${k}: ${v}`));
    }
    const appendItems = (title: string, items: RecommendationItem[]) => {
      if (items.length === 0) return;
      lines.push('', title);
      items.forEach((item, i) => {
        lines.push(`${i + 1}. ${item.maker} ${item.model_number}${item.product_name ? ` (${item.product_name})` : ''}`);
        if (item.comparison_point) lines.push(`   一致点: ${item.comparison_point}`);
        if (item.pro_view?.compatibility_note) lines.push(`   互換/施工: ${item.pro_view.compatibility_note}`);
        if (item.pro_view?.required_optional_parts?.length) {
          lines.push(`   別売部材: ${item.pro_view.required_optional_parts.map((p) => `${p.part_name}[${p.condition}]`).join('、')}`);
        }
      });
    };
    appendItems('■ 同一メーカー後継機種', recs);
    appendItems('■ 他社メーカー同等品（代替候補）', eqs);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alert('コピーに失敗しました');
    }
  };

  const renderCard = (item: RecommendationItem, idx: number, isEq: boolean) =>
    h(
      'div',
      {
        key: `${isEq ? 'eq' : 'rec'}-${item.model_number}-${idx}`,
        className: `rounded-xl border-2 p-4 shadow-sm ${isEq ? 'border-indigo-200 bg-indigo-50/30' : 'border-emerald-200 bg-white'}`,
      },
      h(
        'div',
        { className: 'flex flex-wrap items-center gap-2 mb-2' },
        h(
          'span',
          { className: `text-xs font-bold px-2.5 py-0.5 rounded-full text-white ${isEq ? 'bg-indigo-600' : 'bg-emerald-600'}` },
          item.tier || (isEq ? '他社同等品' : '標準後継')
        ),
        h('span', { className: 'text-sm font-bold text-slate-700' }, item.maker)
      ),
      h('div', { className: 'text-lg font-extrabold text-slate-900' }, item.model_number),
      item.product_name ? h('div', { className: 'text-sm text-slate-600 mb-3' }, item.product_name) : null,
      isEq && item.comparison_point
        ? h(
            'div',
            { className: 'mb-3 rounded-lg bg-indigo-100/80 px-3 py-2 text-xs text-indigo-950' },
            h('span', { className: 'font-bold' }, '選定ポイント：'),
            item.comparison_point
          )
        : null,
      mode === 'user'
        ? h(
            'div',
            { className: 'space-y-2.5 text-sm text-slate-700' },
            item.user_view?.doctor_comment
              ? h('p', { className: 'leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100' }, item.user_view.doctor_comment)
              : null,
            item.user_view?.key_benefits?.length
              ? h(
                  'div',
                  null,
                  h('div', { className: 'text-xs font-bold text-slate-500 mb-1' }, 'おすすめポイント'),
                  h('ul', { className: 'list-disc list-inside space-y-1' }, item.user_view.key_benefits.map((b, i) => h('li', { key: i }, b)))
                )
              : null,
            item.user_view?.estimated_total_price_jpy
              ? h(
                  'div',
                  { className: 'flex items-center justify-between bg-amber-50 border border-amber-200 rounded-lg px-3 py-2' },
                  h('span', { className: 'text-xs font-bold text-amber-900' }, '工事費込相場目安'),
                  h('span', { className: 'text-sm font-extrabold text-amber-950' }, item.user_view.estimated_total_price_jpy)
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
                  h('div', { className: 'text-xs font-bold text-slate-500 mb-1' }, '互換性・施工条件'),
                  h('p', { className: 'leading-relaxed' }, item.pro_view.compatibility_note)
                )
              : null,
            item.pro_view?.required_optional_parts?.length
              ? h(
                  'div',
                  null,
                  h('div', { className: 'text-xs font-bold text-slate-500 mb-1' }, '必要別売部材'),
                  h(
                    'ul',
                    { className: 'space-y-1' },
                    item.pro_view.required_optional_parts.map((p, i) =>
                      h(
                        'li',
                        { key: i, className: 'text-xs bg-white border border-slate-200 rounded px-2.5 py-1.5' },
                        h('span', { className: 'font-bold text-slate-900' }, p.part_name),
                        h('span', { className: 'text-slate-600' }, `（${p.condition}）`)
                      )
                    )
                  )
                )
              : null,
            item.pro_view?.installation_warnings?.length
              ? h(
                  'div',
                  { className: 'bg-rose-50 border border-rose-200 rounded-lg p-2.5' },
                  h('div', { className: 'text-xs font-bold text-rose-800 mb-1' }, '施工上の注意点'),
                  h('ul', { className: 'list-disc list-inside space-y-1 text-xs text-rose-900' }, item.pro_view.installation_warnings.map((w, i) => h('li', { key: i }, w)))
                )
              : null,
            item.pro_view?.reference_list_price_jpy
              ? h(
                  'div',
                  { className: 'text-xs text-slate-600 flex justify-between border-t border-slate-200 pt-2' },
                  h('span', null, '希望小売価格目安'),
                  h('span', { className: 'font-bold' }, item.pro_view.reference_list_price_jpy)
                )
              : null
          )
    );

  return h(
    'div',
    { className: 'space-y-6 mt-6' },
    h(
      'div',
      { className: 'flex items-center justify-between border-b border-slate-200 pb-3' },
      h('h2', { className: 'text-xl font-extrabold text-slate-900' }, '診断結果'),
      h(
        'button',
        { type: 'button', onClick: handleCopyKarte, className: 'rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-700' },
        copied ? 'コピーしました！' : '診断カルテをコピー'
      )
    ),
    h(
      'div',
      { className: 'rounded-xl border border-slate-200 bg-slate-50 p-4' },
      h(
        'div',
        { className: 'flex flex-wrap items-center justify-between gap-2 mb-1' },
        h('span', { className: 'text-xs font-bold text-slate-500' }, `既存機器の特定結果（${result.category || '未分類'}）`),
        typeof existing.confidence_score === 'number'
          ? h('span', { className: 'text-xs font-semibold bg-white border border-slate-200 px-2 py-0.5 rounded text-slate-600' }, `確信度: ${Math.round(existing.confidence_score * 100)}%`)
          : null
      ),
