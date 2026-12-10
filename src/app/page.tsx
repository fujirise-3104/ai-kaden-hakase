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
  { id: '給湯器', label: '給湯器', guide: '本体の銘板シール・配管まわり・設置全体（PS内は扉を開けて）' },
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
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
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
