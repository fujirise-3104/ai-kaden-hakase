'use client';

import React from 'react';
import {
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Copy,
  Check,
  RefreshCw,
  Wrench,
  ShieldAlert,
  Package,
  FileText,
  ExternalLink,
} from 'lucide-react';
import { DiagnosisResult } from '@/types/diagnosis';

interface Props {
  result: DiagnosisResult;
  mode: 'user' | 'pro';
  answers: Record<number, string>;
  setAnswers: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  onReDiagnose: () => void;
  loading: boolean;
  onCopyKarte: () => void;
  copied: boolean;
}

function buildDocSearchUrl(maker?: string, model?: string, docType = '仕様書 寸法図') {
  const cleanMaker = (maker || '').replace(/メーカー不明/g, '').trim();
  const cleanModel = (model || '')
    .replace(/特定不可/g, '')
    .replace(/（要メーカー適合表確認）/g, '')
    .replace(/（.*?）/g, '')
    .trim();
  const query = [cleanMaker, cleanModel, docType].filter(Boolean).join(' ');
  return `https://google.com{encodeURIComponent(query)}`;
}

export default function DiagnosisResultView({
  result,
  mode,
  answers,
  setAnswers,
  onReDiagnose,
  loading,
  onCopyKarte,
  copied,
}: Props) {
  const existing = result?.existing_device;
  const specs =
    existing?.detected_specs && typeof existing.detected_specs === 'object'
      ? Object.entries(existing.detected_specs)
      : [];
  const questions = Array.isArray(result?.missing_info_questions)
    ? result.missing_info_questions
    : [];
  const recommendations = Array.isArray(result?.recommendations)
    ? result.recommendations
    : [];

  const canSearchExisting =
    existing?.model_number && existing.model_number !== '特定不可';

  return (
    <div className="space-y-6">
      <section className="bg-white p-5 rounded-xl border shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {result?.status === 'identified' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-amber-500 shrink-0" />
            )}
            <h2 className="font-bold text-base text-slate-900">
              診断結果：{result?.category || '機器特定'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onCopyKarte}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border bg-slate-50 hover:bg-slate-100 text-slate-700"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                コピー完了
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                カルテをコピー
              </>
            )}
          </button>
        </div>

        <div className="bg-slate-50 p-4 rounded-lg border space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <span className="text-xs text-slate-500 block">既存メーカー・型番</span>
              <p className="text-lg font-extrabold text-slate-900">
                {existing?.maker || 'メーカー不明'}{' '}
                {existing?.model_number || '特定不可'}
              </p>
            </div>
            {existing?.estimated_year && (
              <span className="text-xs font-semibold px-2.5 py-1 rounded bg-white border text-slate-600">
                推定製造年: {existing.estimated_year}
              </span>
            )}
          </div>

          {canSearchExisting && (
            <div className="flex flex-wrap gap-2">
              <a
                href={buildDocSearchUrl(existing?.maker, existing?.model_number, '仕様書 寸法図')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
              >
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                既存機種の仕様書・寸法図を検索
                <ExternalLink className="w-3 h-3 text-slate-400" />
              </a>
            </div>
          )}

          {specs.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t">
              {specs.map(([k, v]) => (
                <div key={k} className="bg-white px-2.5 py-1.5 rounded border text-xs">
                  <span className="text-slate-400 block">{k}</span>
                  <span className="font-semibold text-slate-800">{String(v)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      {questions.length > 0 && (
        <section className="bg-amber-50/70 p-5 rounded-xl border border-amber-200 space-y-4">
          <div className="flex items-center gap-2 text-amber-900">
            <HelpCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <h3 className="font-bold text-sm">精度を高めるための追加確認</h3>
          </div>

          <div className="space-y-3">
            {questions.map((q, idx) => {
              const title =
                mode === 'pro' ? q.question_for_pro : q.question_for_user;
              const choices = Array.isArray(q.choices) ? q.choices : [];
              return (
                <div
                  key={idx}
                  className="bg-white p-3.5 rounded-lg border border-amber-200/80 space-y-2"
                >
                  <p className="text-sm font-bold text-slate-800">
                    Q{idx + 1}. {title}
                  </p>
                  {choices.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {choices.map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [idx]: choice }))
                          }
                          className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                            answers[idx] === choice
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {choice}
                        </button>
                      ))}
                    </div>
                  )}
                  <input
                    type="text"
                    value={answers[idx] || ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [idx]: e.target.value }))
                    }
                    placeholder="回答を選択または自由入力"
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onReDiagnose}
            className="w-full py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm flex items-center justify-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? '再診断中...' : '回答を反映して再診断する'}
          </button>
        </section>
      )}
      <section className="space-y-4">
        <h3 className="font-bold text-sm text-slate-600 px-1">
          推奨後継機種・交換プラン（{recommendations.length}件）
        </h3>

        {recommendations.length === 0 ? (
          <div className="bg-white p-5 rounded-xl border text-sm text-slate-500">
            適合機種の候補が見つかりませんでした。追加情報や別角度の写真で再試行してください。
          </div>
        ) : (
          recommendations.map((rec, idx) => {
            const benefits = Array.isArray(rec?.user_view?.key_benefits)
              ? rec.user_view.key_benefits
              : [];
            const parts = Array.isArray(rec?.pro_view?.required_optional_parts)
              ? rec.pro_view.required_optional_parts
              : [];
            const warnings = Array.isArray(rec?.pro_view?.installation_warnings)
              ? rec.pro_view.installation_warnings
              : [];

            return (
              <div
                key={idx}
                className="bg-white p-5 rounded-xl border shadow-sm space-y-4"
              >
                <div className="border-b pb-3 space-y-2.5">
                  <div>
                    <span className="inline-block text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 mb-1.5">
                      {rec?.tier || `候補 ${idx + 1}`}
                    </span>
                    <h4 className="text-lg font-extrabold text-slate-900">
                      {rec?.maker} {rec?.model_number}
                    </h4>
                    {rec?.product_name && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        {rec.product_name}
                      </p>
                    )}
                  </div>

                  {rec?.model_number && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <a
                        href={buildDocSearchUrl(rec?.maker, rec?.model_number, '仕様書 承認図')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-50 border border-slate-300 text-slate-700 hover:bg-slate-100"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-600" />
                        仕様書・承認図を検索
                        <ExternalLink className="w-3 h-3 text-slate-400" />
                      </a>
                      {mode === 'pro' && (
                        <a
                          href={buildDocSearchUrl(rec?.maker, rec?.model_number, '施工説明書')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-50 border border-amber-300 text-amber-900 hover:bg-amber-100"
                        >
                          <Wrench className="w-3.5 h-3.5 text-amber-700" />
                          施工説明書を検索
                          <ExternalLink className="w-3 h-3 text-amber-600" />
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {mode === 'user' ? (
                  <div className="space-y-3">
                    <div className="bg-blue-50/70 p-3.5 rounded-lg border border-blue-100">
                      <span className="text-xs font-bold text-blue-800 block mb-1">
                        設備博士の解説
                      </span>
                      <p className="text-sm text-slate-800 leading-relaxed">
                        {rec?.user_view?.doctor_comment}
                      </p>
                    </div>

                    {benefits.length > 0 && (
                      <ul className="space-y-1">
                        {benefits.map((b, i) => (
                          <li
                            key={i}
                            className="text-xs text-slate-700 flex items-start gap-1.5"
                          >
                            <span className="text-blue-600 font-bold">✓</span>
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                      <div className="bg-slate-50 p-3 rounded-lg border">
                        <span className="text-xs text-slate-500 block">
                          工事費込み相場目安
                        </span>
                        <span className="text-sm font-extrabold text-slate-900">
                          {rec?.user_view?.estimated_total_price_jpy || '要現地見積'}
                        </span>
                      </div>
                      <div className="bg-slate-50 p-3 rounded-lg border">
                        <span className="text-xs text-slate-500 block">
                          見積もり・発注のコツ
                        </span>
                        <span className="text-xs font-medium text-slate-700">
                          {rec?.user_view?.advice_for_ordering || '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="bg-amber-50/70 p-3.5 rounded-lg border border-amber-200">
                      <span className="text-xs font-bold text-amber-900 flex items-center gap-1 mb-1">
                        <Wrench className="w-3.5 h-3.5" />
                        互換性・施工条件の要点
                      </span>
                      <p className="text-sm text-slate-800 leading-relaxed">
                        {rec?.pro_view?.compatibility_note}
                      </p>
                    </div>

                    {parts.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-xs font-bold text-slate-600 flex items-center gap-1">
                          <Package className="w-3.5 h-3.5" />
                          必要別売部材・オプション
                        </span>
                        <div className="divide-y border rounded-lg bg-slate-50">
                          {parts.map((p, i) => (
                            <div key={i} className="p-2.5 text-xs">
                              <span className="font-bold text-slate-900">
                                {p.part_name}
                              </span>
                              {p.condition && (
                                <span className="text-slate-600 block mt-0.5">
                                  条件: {p.condition}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {warnings.length > 0 && (
                      <div className="bg-red-50/80 p-3 rounded-lg border border-red-200 space-y-1">
                        <span className="text-xs font-bold text-red-800 flex items-center gap-1">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          施工上の注意点
                        </span>
                        <ul className="list-disc list-inside text-xs text-red-900 space-y-0.5">
                          {warnings.map((w, i) => (
                            <li key={i}>{w}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="bg-slate-50 p-2.5 rounded-lg border text-xs flex justify-between items-center">
                      <span className="text-slate-500">本体希望小売価格目安</span>
                      <span className="font-bold text-slate-900">
                        {rec?.pro_view?.reference_list_price_jpy || 'オープン価格'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
