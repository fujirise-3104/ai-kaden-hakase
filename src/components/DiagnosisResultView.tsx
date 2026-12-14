'use client';
import React, { useState } from 'react';
const h = React.createElement;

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
    required_optional_parts?: { part_name: string; condition: string }[];
    installation_warnings?: string[];
    reference_list_price_jpy?: string;
  };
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
  missing_info_questions?: {
    question_for_user?: string;
    question_for_pro?: string;
    choices?: string[];
  }[];
  recommendations?: RecommendationItem[];
  cross_maker_equivalents?: RecommendationItem[];
}

export default function DiagnosisResultView({
  result,
  mode,
  onSubmitAnswers,
  isSubmitting = false,
}: {
  result: DiagnosisResultData;
  mode: 'user' | 'pro';
  onSubmitAnswers?: (answersText: string) => void;
  isSubmitting?: boolean;
}) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [copied, setCopied] = useState(false);
  if (!result) return null;

  const ex = result.existing_device ?? {};
  const specs = Object.entries(ex.detected_specs ?? {});
  const questions = Array.isArray(result.missing_info_questions) ? result.missing_info_questions : [];
  const recs = Array.isArray(result.recommendations) ? result.recommendations : [];
  const eqs = Array.isArray(result.cross_maker_equivalents) ? result.cross_maker_equivalents : [];

  const handleCopy = async () => {
    const lines = [
      '【設備博士 診断カルテ】',
      `品目: ${result.category || '未分類'}`,
      `既存: ${ex.maker || '不明'} / ${ex.model_number || '特定不可'}${ex.estimated_year ? `（${ex.estimated_year}）` : ''}`,
      ...specs.map(([k, v]) => `・${k}: ${v}`),
    ];
    const pushList = (title: string, list: RecommendationItem[]) => {
      if (!list.length) return;
      lines.push('', title);
      list.forEach((item, i) => {
        lines.push(`${i + 1}. ${item.maker} ${item.model_number}${item.product_name ? ` (${item.product_name})` : ''}`);
        if (item.comparison_point) lines.push(`   一致点: ${item.comparison_point}`);
        if (item.pro_view?.compatibility_note) lines.push(`   施工: ${item.pro_view.compatibility_note}`);
        if (item.pro_view?.required_optional_parts?.length) {
          lines.push(`   部材: ${item.pro_view.required_optional_parts.map((p) => `${p.part_name}[${p.condition}]`).join('、')}`);
        }
      });
    };
    pushList('■ 同一メーカー後継機種', recs);
    pushList('■ 他社メーカー同等品', eqs);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert('コピーに失敗しました');
    }
  };

  const renderCard = (item: RecommendationItem, idx: number, isEq: boolean) =>
    h('div', {
      key: `${isEq ? 'eq' : 'rec'}-${idx}`,
      className: `rounded-xl border-2 p-4 shadow-sm ${isEq ? 'border-indigo-200 bg-indigo-50/30' : 'border-emerald-200 bg-white'}`,
    },
      h('div', { className: 'flex items-center gap-2 mb-1.5' },
        h('span', { className: `text-xs font-bold px-2.5 py-0.5 rounded-full text-white ${isEq ? 'bg-indigo-600' : 'bg-emerald-600'}` }, item.tier || (isEq ? '他社同等品' : '標準後継')),
        h('span', { className: 'text-sm font-bold text-slate-700' }, item.maker)
      ),
      h('div', { className: 'text-lg font-extrabold text-slate-900' }, item.model_number),
      item.product_name ? h('div', { className: 'text-sm text-slate-600 mb-2' }, item.product_name) : null,
      isEq && item.comparison_point ? h('div', { className: 'mb-2.5 rounded-lg bg-indigo-100/80 px-3 py-1.5 text-xs text-indigo-950 font-medium' }, `選定ポイント：${item.comparison_point}`) : null,
      mode === 'user'
        ? h('div', { className: 'space-y-2 text-sm text-slate-700' },
            item.user_view?.doctor_comment ? h('p', { className: 'bg-slate-50 p-2.5 rounded-lg border border-slate-100' }, item.user_view.doctor_comment) : null,
            item.user_view?.key_benefits?.length ? h('ul', { className: 'list-disc list-inside text-xs space-y-1' }, item.user_view.key_benefits.map((b, i) => h('li', { key: i }, b))) : null,
            item.user_view?.estimated_total_price_jpy ? h('div', { className: 'flex justify-between bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 text-xs font-bold text-amber-950' }, h('span', null, '工事費込相場目安'), h('span', null, item.user_view.estimated_total_price_jpy)) : null,
            item.user_view?.advice_for_ordering ? h('div', { className: 'text-xs text-slate-600 bg-slate-50 p-2 rounded' }, `見積もり助言：${item.user_view.advice_for_ordering}`) : null
          )
        : h('div', { className: 'space-y-2 text-xs text-slate-800' },
            item.pro_view?.compatibility_note ? h('div', { className: 'bg-slate-50 p-2.5 rounded border border-slate-200' }, item.pro_view.compatibility_note) : null,
            item.pro_view?.required_optional_parts?.length ? h('ul', { className: 'space-y-1' }, item.pro_view.required_optional_parts.map((p, i) => h('li', { key: i, className: 'bg-white border border-slate-200 rounded px-2 py-1' }, `${p.part_name}（${p.condition}）`))) : null,
            item.pro_view?.installation_warnings?.length ? h('ul', { className: 'bg-rose-50 border border-rose-200 rounded p-2 list-disc list-inside text-rose-900 space-y-0.5' }, item.pro_view.installation_warnings.map((w, i) => h('li', { key: i }, w))) : null,
            item.pro_view?.reference_list_price_jpy ? h('div', { className: 'flex justify-between border-t pt-1.5 text-slate-600' }, h('span', null, '希望小売価格目安'), h('span', { className: 'font-bold' }, item.pro_view.reference_list_price_jpy)) : null
          )
    );

  return h('div', { className: 'space-y-5 mt-6' },
    h('div', { className: 'flex items-center justify-between border-b pb-2.5' },
      h('h2', { className: 'text-lg font-extrabold text-slate-900' }, '診断結果'),
      h('button', { type: 'button', onClick: handleCopy, className: 'rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-white' }, copied ? 'コピー完了！' : '診断カルテをコピー')
    ),
    h('div', { className: 'rounded-xl border bg-slate-50 p-3.5' },
      h('div', { className: 'text-xs font-bold text-slate-500 mb-1' }, `既存機器（${result.category || '未分類'}）`),
      h('div', { className: 'text-base font-extrabold text-slate-900' }, `${ex.maker || '不明'} ／ ${ex.model_number || '特定不可'}`),
      ex.estimated_year ? h('div', { className: 'text-xs text-slate-600 mt-0.5' }, `推定製造年: ${ex.estimated_year}`) : null,
      specs.length ? h('div', { className: 'mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs' }, specs.map(([k, v]) => h('div', { key: k, className: 'bg-white rounded px-2 py-1 border flex justify-between' }, h('span', { className: 'text-slate-500' }, k), h('span', { className: 'font-bold' }, String(v))))) : null
    ),
    questions.length ? h('div', { className: 'rounded-xl border-2 border-amber-300 bg-amber-50/60 p-3.5 space-y-2.5' },
      h('h3', { className: 'text-sm font-extrabold text-amber-950' }, '追加確認事項'),
      questions.map((q, idx) => h('div', { key: idx, className: 'bg-white rounded-lg p-2.5 border border-amber-200 space-y-1.5' },
        h('div', { className: 'text-xs font-bold text-slate-800' }, mode === 'pro' ? q.question_for_pro || q.question_for_user : q.question_for_user || q.question_for_pro),
        q.choices?.length ? h('div', { className: 'flex flex-wrap gap-1' }, q.choices.map((c) => h('button', { key: c, type: 'button', onClick: () => setAnswers((p) => ({ ...p, [idx]: c })), className: `px-2.5 py-0.5 rounded-full text-xs font-bold border ${answers[idx] === c ? 'bg-amber-600 text-white border-amber-600' : 'bg-slate-50 text-slate-700'}` }, c))) : null,
        h('input', { type: 'text', value: answers[idx] || '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setAnswers((p) => ({ ...p, [idx]: e.target.value })), placeholder: '選択または自由入力', className: 'w-full rounded border px-2.5 py-1 text-xs' })
      )),
      onSubmitAnswers ? h('button', { type: 'button', disabled: isSubmitting, onClick: () => { const t = questions.map((q, i) => answers[i]?.trim() ? `Q: ${q.question_for_user || q.question_for_pro}\nA: ${answers[i].trim()}` : '').filter(Boolean).join('\n'); if (t) onSubmitAnswers(t); }, className: 'w-full rounded-lg bg-amber-600 py-2 text-xs font-extrabold text-white disabled:opacity-50' }, isSubmitting ? '再診断中...' : '回答を反映して再診断する') : null
    ) : null,
    recs.length ? h('section', { className: 'space-y-2.5' }, h('h3', { className: 'text-base font-extrabold text-emerald-900 border-l-4 border-emerald-600 pl-2' }, '同一メーカー後継機種'), recs.map((r, i) => renderCard(r, i, false))) : null,
    eqs.length ? h('section', { className: 'space-y-2.5' }, h('h3', { className: 'text-base font-extrabold text-indigo-900 border-l-4 border-indigo-600 pl-2' }, '他社メーカー同等品（代替候補）'), eqs.map((e, i) => renderCard(e, i, true))) : null,
    !recs.length && !eqs.length ? h('div', { className: 'rounded-xl border bg-slate-50 p-3.5 text-xs text-slate-600' }, '適合機種を特定できませんでした。追加確認への回答または写真の撮り直しをお試しください。') : null
  );
}
