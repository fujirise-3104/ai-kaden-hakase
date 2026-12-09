'use client';

import React, { useState } from 'react';
import {
  Camera,
  Wrench,
  Home,
  CheckCircle2,
  AlertTriangle,
  Share2,
  Loader2,
  HelpCircle,
  Sparkles,
} from 'lucide-react';
import { CategoryType, DiagnosisResult } from '@/types/diagnosis';

const CATEGORIES: { id: CategoryType; label: string; guide: string }[] = [
  { id: '換気扇', label: '換気扇', guide: 'カバーを外した内部の銘板シールと天井全体' },
  { id: 'レンジフード', label: 'レンジフード', guide: 'フィルター奥の銘板とキッチン全体の引き写真' },
  { id: 'エアコン', label: 'エアコン', guide: '室内機底面の銘板・コンセント形状・室内機周辺' },
  { id: '食洗機', label: '食洗機', guide: 'ドア側面の銘板とキッチンキャビネット全体' },
  { id: 'トイレ', label: 'トイレ', guide: '便器側面の品番シールと給水管（止水栓）まわり' },
  { id: '水栓・蛇口', label: '水栓・蛇口', guide: '本体根元・側面の品番シールとシンク下（止水栓・取付穴）' },
];

export default function HomePage() {
  const [mode, setMode] = useState<'user' | 'pro'>('user');
  const [selectedCategory, setSelectedCategory] = useState<CategoryType>('換気扇');
  const [note, setNote] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DiagnosisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const filesArray = Array.from(e.target.files);
    setImages(filesArray);
    setPreviews(filesArray.map((file) => URL.createObjectURL(file)));
  };

  const handleDiagnose = async () => {
    if (images.length === 0) {
      setError('銘板や設置状況の写真を1枚以上選択してください。');
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append('category', selectedCategory);
      formData.append('note', note);
      images.forEach((img) => formData.append('images', img));

      const res = await fetch('/api/diagnose', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '診断に失敗しました');
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '予期せぬエラーが発生しました');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyKarte = () => {
    if (!result) return;
    const rec = result.recommendations[0];
    const karteText = `【AI家電・住設博士 現場カルテ】
■品目: ${result.category}
■既存機種: ${result.existing_device.maker} ${result.existing_device.model_number} (${result.existing_device.estimated_year || '年式不明'})
■推奨後継機種: ${rec ? `${rec.maker} ${rec.model_number} (${rec.product_name})` : '要確認'}
■必要別売部材: ${rec?.pro_view.required_optional_parts.map((p) => p.part_name).join(' / ') || 'なし'}
■施工注意点: ${rec?.pro_view.installation_warnings.join(' / ') || '特になし'}`;

    navigator.clipboard.writeText(karteText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const currentGuide = CATEGORIES.find((c) => c.id === selectedCategory)?.guide;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 py-3 shadow-sm">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-blue-600" />
            <h1 className="font-bold text-lg tracking-tight text-slate-900">AI家電・住設博士</h1>
          </div>

          <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
            <button
              onClick={() => setMode('user')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition ${
                mode === 'user'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              一般モード
            </button>
            <button
              onClick={() => setMode('pro')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition ${
                mode === 'pro'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              プロ(業者)
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
        <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h2 className="text-sm font-bold text-slate-500 mb-3">STEP 1. 交換する機器を選択</h2>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`py-2.5 px-2 rounded-lg text-sm font-bold border transition ${
                  selectedCategory === cat.id
                    ? mode === 'user'
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-amber-600 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </section>

        <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-500">STEP 2. 銘板シールと設置状況の撮影</h2>
            <p className="text-xs text-slate-500 mt-1 bg-slate-100 p-2 rounded">
              📸 撮影のコツ：<strong>{currentGuide}</strong> が写るように撮ってください
            </p>
          </div>

          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:bg-slate-50 transition">
            <Camera className="w-8 h-8 text-slate-400 mb-2" />
            <span className="text-sm font-semibold text-slate-700">
              タップして写真を選択（複数枚OK）
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleImageChange}
              className="hidden"
            />
          </label>

          {previews.length > 0 && (
            <div className="flex gap-2 overflow-x-auto py-1">
              {previews.map((src, i) => (
                <img
                  key={i}
                  src={src}
                  alt={`upload-${i}`}
                  className="w-24 h-24 object-cover rounded-lg border border-slate-200"
                />
              ))}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              {mode === 'user'
                ? '要望・気になること（任意）'
                : '現場メモ・既存型番の直打ち・採寸値（任意）'}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                mode === 'user'
                  ? '例：掃除が楽なモデルにしたい、浄水器付きにしたい'
                  : '例：ワンホール穴径37mm、食洗機分岐あり、壁付ピッチ200mm'
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
              {error}
            </div>
          )}

          <button
            onClick={handleDiagnose}
            disabled={loading}
            className={`w-full py-3.5 rounded-xl font-bold text-white shadow-md flex items-center justify-center gap-2 transition ${
              mode === 'user'
                ? 'bg-blue-600 hover:bg-blue-700'
                : 'bg-amber-600 hover:bg-amber-700'
            } disabled:opacity-50`}
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                AI博士が銘板と適合機種を解析中...
              </>
            ) : (
              <>
                <Sparkles className="w-5 h-5" />
                後継機種と必要部材を判定する
              </>
            )}
          </button>
        </section>

        {result && (
          <section className="space-y-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  既存機器の特定結果
                </span>
                <button
                  onClick={handleCopyKarte}
                  className="flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {copied ? 'カルテをコピーしました！' : '現場カルテをコピー'}
                </button>
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                {result.existing_device.maker} / {result.existing_device.model_number}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                推定年式: {result.existing_device.estimated_year || '不明'}
              </p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {Object.entries(result.existing_device.detected_specs || {}).map(([k, v]) => (
                  <span
                    key={k}
                    className="text-xs bg-slate-100 text-slate-700 px-2 py-1 rounded border border-slate-200"
                  >
                    {k}: <strong>{v}</strong>
                  </span>
                ))}
              </div>
            </div>

            {result.missing_info_questions && result.missing_info_questions.length > 0 && (
              <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 space-y-2">
                <div className="flex items-center gap-1.5 text-amber-800 font-bold text-sm">
                  <HelpCircle className="w-4 h-4" />
                  より正確な選定のための追加確認事項
                </div>
                {result.missing_info_questions.map((q, idx) => (
                  <div key={idx} className="text-xs text-amber-900 bg-white/80 p-2.5 rounded-lg">
                    <p className="font-bold mb-1">
                      {mode === 'user' ? q.question_for_user : q.question_for_pro}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {q.choices.map((c, ci) => (
                        <button
                          key={ci}
                          onClick={() => setNote((prev) => `${prev} ${c}`.trim())}
                          className="px-2 py-1 bg-amber-100 hover:bg-amber-200 rounded text-amber-900 font-medium"
                        >
                          + {c}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-4">
              {result.recommendations.map((rec, idx) => (
                <div
                  key={idx}
                  className={`bg-white p-5 rounded-xl border-2 shadow-sm ${
                    mode === 'user' ? 'border-blue-100' : 'border-amber-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded ${
                        mode === 'user'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {rec.tier}
                    </span>
                    {mode === 'pro' && (
                      <span className="text-xs font-bold text-slate-500">
                        定価目安: {rec.pro_view.reference_list_price_jpy}
                      </span>
                    )}
                  </div>

                  <h4 className="text-xl font-extrabold text-slate-900">
                    {rec.maker} <span className="text-blue-700">{rec.model_number}</span>
                  </h4>
                  <p className="text-xs text-slate-500 mb-4">{rec.product_name}</p>

                  {mode === 'user' ? (
                    <div className="space-y-3">
                      <div className="bg-blue-50/70 p-3.5 rounded-lg text-sm text-slate-800 leading-relaxed border border-blue-100">
                        <span className="font-bold text-blue-800 block mb-1">
                          🎓 AI博士の解説：
                        </span>
                        {rec.user_view.doctor_comment}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {rec.user_view.key_benefits.map((b, bi) => (
                          <span
                            key={bi}
                            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {b}
                          </span>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-xs text-slate-500">工事費込みの概算相場</span>
                        <span className="text-base font-extrabold text-slate-900">
                          {rec.user_view.estimated_total_price_jpy}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 text-sm">
                      <div className="bg-slate-100 p-3 rounded-lg text-slate-800">
                        <span className="font-bold text-xs text-slate-500 block">
                          【適合・施工条件メモ】
                        </span>
                        {rec.pro_view.compatibility_note}
                      </div>

                      <div>
                        <span className="font-bold text-xs text-amber-800 block mb-1.5">
                          【必須・推奨 別売部材リスト】
                        </span>
                        {rec.pro_view.required_optional_parts.length > 0 ? (
                          <ul className="space-y-1.5">
                            {rec.pro_view.required_optional_parts.map((part, pi) => (
                              <li
                                key={pi}
                                className="flex items-start gap-2 bg-amber-50/60 p-2 rounded border border-amber-200/70 text-xs"
                              >
                                <input type="checkbox" className="mt-0.5" defaultChecked />
                                <div>
                                  <strong className="text-slate-900">{part.part_name}</strong>
                                  <span className="text-slate-600 block">{part.condition}</span>
                                </div>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-slate-500">特になし（本体のみで入替可）</p>
                        )}
                      </div>

                      {rec.pro_view.installation_warnings.length > 0 && (
                        <div className="bg-red-50 p-3 rounded-lg border border-red-200 text-xs text-red-900 space-y-1">
                          <span className="font-bold flex items-center gap-1 text-red-700">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            施工上の注意点
                          </span>
                          <ul className="list-disc list-inside space-y-0.5">
                            {rec.pro_view.installation_warnings.map((w, wi) => (
                              <li key={wi}>{w}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}