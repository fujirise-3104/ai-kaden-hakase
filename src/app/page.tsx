'use client';

import React, { useEffect, useState } from 'react';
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

const MAX_IMAGES = 5;
const MAX_IMAGE_SIDE = 1600;
const TARGET_IMAGE_BYTES = 3.5 * 1024 * 1024;

const CATEGORIES: { id: CategoryType; label: string; guide: string }[] = [
  { id: '換気扇', label: '換気扇', guide: 'カバーを外した内部の銘板シールと天井全体' },
  { id: 'レンジフード', label: 'レンジフード', guide: 'フィルター奥の銘板とキッチン全体の引き写真' },
  { id: 'エアコン', label: 'エアコン', guide: '室内機底面の銘板・コンセント形状・室内機周辺' },
  { id: '食洗機', label: '食洗機', guide: 'ドア側面の銘板とキッチンキャビネット全体' },
  { id: 'トイレ', label: 'トイレ', guide: '便器側面の品番シールと給水管（止水栓）まわり' },
  { id: '水栓・蛇口', label: '水栓・蛇口', guide: '本体根元・側面の品番シールとシンク下（止水栓・取付穴）' },
];

async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  if (file.size <= TARGET_IMAGE_BYTES) return file;

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('画像の変換に失敗しました'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;

  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.82;
  let blob: Blob | null = null;
  while (quality >= 0.45) {
    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    );
    if (blob && blob.size <= TARGET_IMAGE_BYTES) break;
    quality -= 0.12;
  }

  if (!blob) return file;
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
  return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
}

export default function HomePage() {
  const [mode, setMode] = useState<'user' | 'pro'>('user');
  const [selectedCategory, setSelectedCategory] = useState<CategoryType>('換気扇');
  const [note, setNote] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DiagnosisResult | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [previews]);

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const rawFiles = Array.from(e.target.files).slice(0, MAX_IMAGES);
    setError(
      e.target.files.length > MAX_IMAGES
        ? `画像は最大${MAX_IMAGES}枚までです。先頭${MAX_IMAGES}枚を読み込みました。`
        : null
    );

    try {
      const processed = await Promise.all(rawFiles.map(compressImage));
      setImages(processed);
      setPreviews(processed.map((file) => URL.createObjectURL(file)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '画像の処理に失敗しました');
    }
  };

  const runDiagnosis = async (includeAnswers: boolean) => {
    if (images.length === 0) {
      setError('銘板や設置状況の写真を1枚以上選択してください。');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('category', selectedCategory);
      formData.append('note', note);

      if (includeAnswers && result?.missing_info_questions?.length) {
        const answerLines = result.missing_info_questions
          .map((q, idx) => {
            const chosen = selectedAnswers[idx];
            if (!chosen) return '';
            const label = mode === 'pro' ? q.question_for_pro : q.question_for_user;
            return `- ${label}: ${chosen}`;
          })
          .filter(Boolean)
          .join('\n');

        if (answerLines) {
          formData.append('answers', answerLines);
        }
      }

      images.forEach((img) => formData.append('images', img));

      const res = await fetch('/api/diagnose', {
        method: 'POST',
        body: formData,
      });

      const rawText = await res.text();
      let data: unknown = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }

      if (!res.ok) {
        const apiError =
          data && typeof data === 'object' && 'error' in data
            ? String((data as { error?: unknown }).error ?? '')
            : '';
        throw new Error(apiError || `診断に失敗しました（HTTP ${res.status}）`);
      }

      if (!data || typeof data !== 'object') {
        throw new Error('診断結果が空でした。もう一度お試しください。');
      }

      setResult(data as DiagnosisResult);
      setSelectedAnswers({});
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
  const hasSelectedAnswers = Object.values(selectedAnswers).some(Boolean);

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
              タップして写真を選択（最大{MAX_IMAGES}枚・自動圧縮）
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
            type="button"
            onClick={() => runDiagnosis(false)}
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
                解析中...
              </>
            ) : (
              'この写真で診断する'
            )}
          </button>
        </section>

        {result && (
          <section className="space-y-6">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-block text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 mb-1">
                    {result.category}
                  </span>
                  <h2 className="text-lg font-bold text-slate-900">
                    {result.existing_device.maker} {result.existing_device.model_number}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    推定製造年: {result.existing_device.estimated_year || '不明'} / 確信度:{' '}
                    {Math.round((result.existing_device.confidence_score || 0) * 100)}%
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCopyKarte}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {copied ? 'コピー済み' : 'カルテコピー'}
                </button>
              </div>

              {result.existing_device.detected_specs &&
                Object.keys(result.existing_device.detected_specs).length > 0 && (
                  <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                    {Object.entries(result.existing_device.detected_specs).map(([k, v]) => (
                      <div key={k} className="bg-slate-50 p-2.5 rounded-lg">
                        <dt className="text-[11px] text-slate-500">{k}</dt>
                        <dd className="text-xs font-bold text-slate-800 mt-0.5">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
            </div>

            {result.missing_info_questions?.length > 0 && (
              <div className="bg-amber-50 p-5 rounded-xl border border-amber-200 space-y-4">
                <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                  <HelpCircle className="w-4 h-4" />
                  追加で確認したい条件
                </div>

                <div className="space-y-3">
                  {result.missing_info_questions.map((q, idx) => (
                    <div key={idx} className="bg-white p-3.5 rounded-lg border border-amber-200 space-y-2">
                      <p className="text-xs font-bold text-slate-800">
                        {mode === 'pro' ? q.question_for_pro : q.question_for_user}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {q.choices.map((choice) => {
                          const active = selectedAnswers[idx] === choice;
                          return (
                            <button
                              key={choice}
                              type="button"
                              onClick={() =>
                                setSelectedAnswers((prev) => ({
                                  ...prev,
                                  [idx]: active ? '' : choice,
                                }))
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                                active
                                  ? 'bg-amber-600 text-white border-amber-600'
                                  : 'bg-white text-slate-700 border-amber-300 hover:bg-amber-100'
                              }`}
                            >
                              {choice}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => runDiagnosis(true)}
                  disabled={loading || !hasSelectedAnswers}
                  className="w-full py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  選んだ条件で再診断する
                </button>
              </div>
            )}

            <div className="space-y-4">
              {result.recommendations.map((rec, idx) => (
                <div
                  key={idx}
                  className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4"
                >
                  <div>
                    <span className="inline-block text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 mb-1">
                      {rec.tier}
                    </span>
                    <h3 className="text-base font-bold text-slate-900">
                      {rec.maker} {rec.model_number}
                    </h3>
                    <p className="text-xs text-slate-500">{rec.product_name}</p>
                  </div>

                  {mode === 'user' ? (
                    <div className="space-y-3">
                      <p className="text-sm text-slate-700 leading-relaxed">
                        {rec.user_view.doctor_comment}
                      </p>

                      <ul className="space-y-1.5">
                        {rec.user_view.key_benefits.map((b, bi) => (
                          <li key={bi} className="flex items-start gap-2 text-xs text-slate-700">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="bg-blue-50 p-3 rounded-lg text-xs text-blue-900 space-y-1">
                        <p className="font-bold">
                          工事費込相場目安: {rec.user_view.estimated_total_price_jpy}
                        </p>
                        <p>{rec.user_view.advice_for_ordering}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {rec.pro_view.compatibility_note}
                      </p>

                      <p className="text-xs text-slate-600">
                        希望小売価格目安:{' '}
                        <strong className="text-slate-900">
                          {rec.pro_view.reference_list_price_jpy}
                        </strong>
                      </p>

                      <div className="space-y-1.5">
                        <h4 className="text-xs font-bold text-slate-700">必要別売部材</h4>
                        {rec.pro_view.required_optional_parts.length > 0 ? (
                          <ul className="space-y-1.5">
                            {rec.pro_view.required_optional_parts.map((part, pi) => (
                              <li
                                key={pi}
                                className="flex items-start gap-2 text-xs bg-slate-50 p-2 rounded-lg"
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
