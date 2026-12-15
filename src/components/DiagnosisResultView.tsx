'use client';

import React from 'react';
import {
  CheckCircle2, AlertCircle, HelpCircle, Copy, Check,
  RefreshCw, Wrench, ShieldAlert, Package, FileText, ExternalLink, ShoppingCart, PhoneCall,
} from 'lucide-react';
import { DiagnosisResult } from '@/types/diagnosis';

type Candidate = DiagnosisResult['recommendations'][number] & { comparison_point?: string };
type ExtResult = DiagnosisResult & { cross_maker_equivalents?: Candidate[] };

const AFFILIATE = {
  moshimoRakutenAid: '5988654',
  moshimoAmazonAid: '',
  moshimoYahooAid: '5988660',
  estimateUrl: '',
};

interface Props {
  result: ExtResult;
  mode: 'user' | 'pro';
  answers: Record<number, string>;
  setAnswers: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  onReDiagnose: () => void;
  loading: boolean;
  onCopyKarte: () => void;
  copied: boolean;
}

const PROTO = ['https', '://'].join('');

function cleanKeyword(maker?: string, model?: string) {
  const m1 = (maker || '').replace(/メーカー不明/g, '').trim();
  const m2 = (model || '').replace(/特定不可|（要メーカー適合表確認）|（.*?）/g, '').trim();
  return [m1, m2].filter(Boolean).join(' ');
}

function docUrl(maker?: string, model?: string, doc = '仕様書 寸法図') {
  const q = encodeURIComponent([cleanKeyword(maker, model), doc].filter(Boolean).join(' '));
  return PROTO + ['www', 'google', 'com'].join('.') + '/search?q=' + q;
}

function moshimoClickUrl(aid: string, pid: number, pcid: number, plid: number, targetUrl: string) {
  const host = ['af', 'moshimo', 'com'].join('.');
  return PROTO + host + '/af/c/click?a_id=' + aid + '&p_id=' + pid + '&pc_id=' + pcid + '&pl_id=' + plid + '&url=' + encodeURIComponent(targetUrl);
}

function shopUrls(maker?: string, model?: string) {
  const enc = encodeURIComponent(cleanKeyword(maker, model));
  const rBase = PROTO + ['search', 'rakuten', 'co', 'jp'].join('.') + '/search/mall/' + enc + '/';
  const rakuten = AFFILIATE.moshimoRakutenAid
    ? moshimoClickUrl(AFFILIATE.moshimoRakutenAid, 54, 54, 27059, rBase)
    : rBase;

  const aBase = PROTO + ['www', 'amazon', 'co', 'jp'].join('.') + '/s?k=' + enc;
  const amazon = AFFILIATE.moshimoAmazonAid
    ? moshimoClickUrl(AFFILIATE.moshimoAmazonAid, 170, 185, 27060, aBase)
    : aBase;

  const yBase = PROTO + ['shopping', 'yahoo', 'co', 'jp'].join('.') + '/search?first=1&p=' + enc;
  const yahoo = AFFILIATE.moshimoYahooAid
    ? moshimoClickUrl(AFFILIATE.moshimoYahooAid, 1225, 1925, 27061, yBase)
    : yBase;

  return { rakuten, amazon, yahoo };
}

export default function DiagnosisResultView({
  result, mode, answers, setAnswers, onReDiagnose, loading, onCopyKarte, copied,
}: Props) {
  const ex = result?.existing_device;
  const specs = ex?.detected_specs && typeof ex.detected_specs === 'object' ? Object.entries(ex.detected_specs) : [];
  const questions = Array.isArray(result?.missing_info_questions) ? result.missing_info_questions : [];
  const recs = Array.isArray(result?.recommendations) ? result.recommendations : [];
  const eqs = Array.isArray(result?.cross_maker_equivalents) ? result.cross_maker_equivalents : [];
  const canSearchEx = ex?.model_number && ex.model_number !== '特定不可';

  const renderCard = (rec: Candidate, idx: number, isEq: boolean) => {
    const benefits = Array.isArray(rec?.user_view?.key_benefits) ? rec.user_view.key_benefits : [];
    const parts = Array.isArray(rec?.pro_view?.required_optional_parts) ? rec.pro_view.required_optional_parts : [];
    const warnings = Array.isArray(rec?.pro_view?.installation_warnings) ? rec.pro_view.installation_warnings : [];
    const shops = shopUrls(rec?.maker, rec?.model_number);

    return (
      <div key={`${isEq ? 'eq' : 'rec'}-${idx}`} className={`p-5 rounded-xl border shadow-sm space-y-4 ${isEq ? 'bg-indigo-50/20 border-indigo-200' : 'bg-white'}`}>
        <div className="border-b pb-3 space-y-2.5">
          <div>
            <span className={`inline-block text-xs font-bold px-2.5 py-0.5 rounded-full border mb-1.5 ${isEq ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>
              {rec?.tier || (isEq ? `他社同等品 ${idx + 1}` : `候補 ${idx + 1}`)}
            </span>
            <h4 className="text-lg font-extrabold text-slate-900">{rec?.maker} {rec?.model_number}</h4>
            {rec?.product_name && <p className="text-xs text-slate-500 mt-0.5">{rec.product_name}</p>}
          </div>
          {isEq && rec?.comparison_point && (
            <div className="bg-indigo-50 border border-indigo-200 px-3 py-2 rounded-lg text-xs text-indigo-950 font-medium">
              <span className="font-bold">選定ポイント：</span>{rec.comparison_point}
            </div>
          )}
          {rec?.model_number && (
            <div className="flex flex-wrap gap-2 pt-1">
              <a href={docUrl(rec?.maker, rec?.model_number, '仕様書 承認図')} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white shadow-sm hover:bg-blue-700">
                <FileText className="w-4 h-4" />仕様書・承認図を検索<ExternalLink className="w-3.5 h-3.5" />
              </a>
              {mode === 'pro' && (
                <a href={docUrl(rec?.maker, rec?.model_number, '施工説明書')} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-amber-600 text-white shadow-sm hover:bg-amber-700">
                  <Wrench className="w-4 h-4" />施工説明書を検索<ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </div>
        {mode === 'user' ? (
          <div className="space-y-3">
            <div className="bg-blue-50/70 p-3.5 rounded-lg border border-blue-100">
              <span className="text-xs font-bold text-blue-800 block mb-1">設備博士の解説</span>
              <p className="text-sm text-slate-800 leading-relaxed">{rec?.user_view?.doctor_comment}</p>
            </div>
            {benefits.length > 0 && (
              <ul className="space-y-1">
                {benefits.map((b, i) => (
                  <li key={i} className="text-xs text-slate-700 flex items-start gap-1.5">
                    <span className="text-blue-600 font-bold">✓</span><span>{b}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
              <div className="bg-slate-50 p-3 rounded-lg border">
                <span className="text-xs text-slate-500 block">工事費込み相場目安</span>
                <span className="text-sm font-extrabold text-slate-900">{rec?.user_view?.estimated_total_price_jpy || '要現地見積'}</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-lg border">
                <span className="text-xs text-slate-500 block">見積もり・発注のコツ</span>
                <span className="text-xs font-medium text-slate-700">{rec?.user_view?.advice_for_ordering || '—'}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="bg-amber-50/70 p-3.5 rounded-lg border border-amber-200">
              <span className="text-xs font-bold text-amber-900 flex items-center gap-1 mb-1">
                <Wrench className="w-3.5 h-3.5" />互換性・施工条件の要点
              </span>
              <p className="text-sm text-slate-800 leading-relaxed">{rec?.pro_view?.compatibility_note}</p>
            </div>
            {parts.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-600 flex items-center gap-1">
                  <Package className="w-3.5 h-3.5" />必要別売部材・オプション
                </span>
                <div className="divide-y border rounded-lg bg-slate-50">
                  {parts.map((p, i) => (
                    <div key={i} className="p-2.5 text-xs">
                      <span className="font-bold text-slate-900">{p.part_name}</span>
                      {p.condition && <span className="text-slate-600 block mt-0.5">条件: {p.condition}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {warnings.length > 0 && (
              <div className="bg-red-50/80 p-3 rounded-lg border border-red-200 space-y-1">
                <span className="text-xs font-bold text-red-800 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" />施工上の注意点
                </span>
                <ul className="list-disc list-inside text-xs text-red-900 space-y-0.5">
                  {warnings.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              </div>
            )}
            <div className="bg-slate-50 p-2.5 rounded-lg border text-xs flex justify-between items-center">
              <span className="text-slate-500">本体希望小売価格目安</span>
              <span className="font-bold text-slate-900">{rec?.pro_view?.reference_list_price_jpy || 'オープン価格'}</span>
            </div>
          </div>
        )}

        {rec?.model_number && (
          <div className="pt-3 border-t space-y-1.5">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
              <ShoppingCart className="w-3.5 h-3.5" />本体価格・在庫を通販サイトで調べる
            </span>
            <div className="grid grid-cols-3 gap-2">
              <a href={shops.rakuten} target="_blank" rel="noopener noreferrer nofollow" className="py-2 px-2 rounded-lg text-center text-xs font-bold bg-rose-600 text-white hover:bg-rose-700">楽天市場</a>
              <a href={shops.amazon} target="_blank" rel="noopener noreferrer nofollow" className="py-2 px-2 rounded-lg text-center text-xs font-bold bg-amber-500 text-slate-950 hover:bg-amber-600">Amazon</a>
              <a href={shops.yahoo} target="_blank" rel="noopener noreferrer nofollow" className="py-2 px-2 rounded-lg text-center text-xs font-bold bg-red-600 text-white hover:bg-red-700">Yahoo!</a>
            </div>
          </div>
        )}
      </div>
    );
  };
  return (
    <div className="space-y-6">
      <section className="bg-white p-5 rounded-xl border shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {result?.status === 'identified' ? <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" /> : <AlertCircle className="w-5 h-5 text-amber-500 shrink-0" />}
            <h2 className="font-bold text-base text-slate-900">診断結果：{result?.category || '機器特定'}</h2>
          </div>
          <button type="button" onClick={onCopyKarte} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border bg-slate-50 hover:bg-slate-100 text-slate-700">
            {copied ? <><Check className="w-3.5 h-3.5 text-emerald-600" />コピー完了</> : <><Copy className="w-3.5 h-3.5" />カルテをコピー</>}
          </button>
        </div>
        <div className="bg-slate-50 p-4 rounded-lg border space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <span className="text-xs text-slate-500 block">既存メーカー・型番</span>
              <p className="text-lg font-extrabold text-slate-900">{ex?.maker || 'メーカー不明'} {ex?.model_number || '特定不可'}</p>
            </div>
            {ex?.estimated_year && <span className="text-xs font-semibold px-2.5 py-1 rounded bg-white border text-slate-600">推定製造年: {ex.estimated_year}</span>}
          </div>
          {canSearchEx && (
            <div className="pt-1">
              <a href={docUrl(ex?.maker, ex?.model_number, '仕様書 寸法図')} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white shadow-sm hover:bg-blue-700">
                <FileText className="w-4 h-4" />既存機種の仕様書・寸法図を検索<ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
          {specs.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t">
              {specs.map(([k, v]) => (
                <div key={k} className="bg-white px-2.5 py-1.5 rounded border text-xs">
                  <span className="text-slate-400 block">{k}</span><span className="font-semibold text-slate-800">{String(v)}</span>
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
              const title = mode === 'pro' ? q.question_for_pro : q.question_for_user;
              const choices = Array.isArray(q.choices) ? q.choices : [];
              return (
                <div key={idx} className="bg-white p-3.5 rounded-lg border border-amber-200/80 space-y-2">
                  <p className="text-sm font-bold text-slate-800">Q{idx + 1}. {title}</p>
                  {choices.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {choices.map((c) => (
                        <button key={c} type="button" onClick={() => setAnswers((prev) => ({ ...prev, [idx]: c }))} className={`px-2.5 py-1 rounded text-xs font-semibold border ${answers[idx] === c ? 'bg-amber-600 text-white border-amber-600' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}`}>
                          {c}
                        </button>
                      ))}
                    </div>
                  )}
                  <input type="text" value={answers[idx] || ''} onChange={(e) => setAnswers((prev) => ({ ...prev, [idx]: e.target.value }))} placeholder="回答を選択または自由入力" className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
                </div>
              );
            })}
          </div>
          <button type="button" disabled={loading} onClick={onReDiagnose} className="w-full py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm flex items-center justify-center gap-2">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />{loading ? '再診断中...' : '回答を反映して再診断する'}
          </button>
        </section>
      )}

      <section className="space-y-4">
        <h3 className="font-bold text-sm text-slate-600 px-1">同一メーカー推奨後継機種・交換プラン（{recs.length}件）</h3>
        {recs.length === 0 ? (
          <div className="bg-white p-5 rounded-xl border text-sm text-slate-500">適合機種の候補が見つかりませんでした。追加情報や別角度の写真で再試行してください。</div>
        ) : recs.map((rec, idx) => renderCard(rec, idx, false))}
      </section>

      {eqs.length > 0 && (
        <section className="space-y-4">
          <h3 className="font-bold text-sm text-indigo-800 px-1">他社メーカー同等品・代替プラン（{eqs.length}件）</h3>
          {eqs.map((eq, idx) => renderCard(eq, idx, true))}
        </section>
      )}

      {mode === 'user' && AFFILIATE.estimateUrl && (
        <section className="bg-emerald-50/70 p-5 rounded-xl border border-emerald-200 space-y-2.5">
          <div className="flex items-center gap-2 text-emerald-900">
            <PhoneCall className="w-5 h-5 text-emerald-600 shrink-0" />
            <h3 className="font-bold text-sm">交換工事もまとめてプロに依頼したい方へ</h3>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">上記の診断結果（推奨型番）をもとに、お近くの専門業者へ工事費込みの無料見積もりを依頼できます。</p>
          <a href={AFFILIATE.estimateUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center justify-center gap-1.5 w-full py-3 rounded-lg text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm">
            交換工事の無料見積もりを申し込む<ExternalLink className="w-4 h-4" />
          </a>
        </section>
      )}
    </div>
  );
}
