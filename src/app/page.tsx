'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, Wrench, Home, AlertTriangle, Loader2, X } from 'lucide-react';
import { CategoryType, DiagnosisResult } from '@/types/diagnosis';
import DiagnosisResultView from '@/components/DiagnosisResultView';

const MAX_IMAGES = 5;
const MAX_SIDE = 1280;
const MAX_BYTES = 1.0 * 1024 * 1024;

const VENTILATION_MEMO_HINT =
  '例：トイレ 0.5坪 ／ 浴室 1坪 ／ 居室 8帖 ／ 厨房 15㎡ 天井高2.7m（広さと用途を入れると必要風量を自動計算します）';

const CATEGORIES: { id: CategoryType; label: string; guide: string }[] = [
  { id: '換気扇', label: '換気扇', guide: `カバー内の銘板シールと天井全体（${VENTILATION_MEMO_HINT}）` },
  { id: 'レンジフード', label: 'レンジフード', guide: 'フィルター奥の銘板と引き写真' },
  { id: 'エアコン', label: 'エアコン', guide: '室内機・室外機の銘板（家庭用はコンセント、業務用は全体とリモコンも）' },
  { id: '食洗機', label: '食洗機', guide: 'ドア側面の銘板とキャビネット全体' },
  { id: 'トイレ', label: 'トイレ', guide: '便器側面の品番と止水栓まわり' },
  { id: '水栓・蛇口', label: '水栓・蛇口', guide: '根元の品番とシンク下（止水栓・穴）' },
  { id: '給湯器', label: '給湯器', guide: '銘板・配管まわり・設置全体（PSは開ける）' },
  { id: 'ポンプ', label: 'ポンプ', guide: '銘板（型番・電源/Hz）・配管まわり・設置全体' },
  { id: 'エコキュート', label: 'エコキュート', guide: '貯湯タンクとヒートポンプ両方の銘板・設置全体' },
];

async function compressImage(file: File, index: number): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const el = new Image();
      el.onload = () => res(el);
      el.onerror = () => rej(new Error('読込失敗'));
      el.src = url;
    });
    const s = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * s));
    c.height = Math.max(1, Math.round(img.height * s));
    try {
      const ctx = c.getContext('2d');
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      let blob: Blob | null = null;
      for (let q = 0.78; q >= 0.42; q -= 0.12) {
        blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', q));
        if (blob && blob.size <= MAX_BYTES) break;
      }
      return blob
        ? new File([blob], `photo_${Date.now()}_${index}.jpg`, { type: 'image/jpeg' })
        : file;
    } finally {
      c.width = 0;
      c.height = 0;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function HomePage() {
  const [mode, setMode] = useState<'user' | 'pro'>('user');
  const [category, setCategory] = useState<CategoryType>('換気扇');
  const [note, setNote] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DiagnosisResult | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const previewsRef = useRef<string[]>([]);
  useEffect(() => {
    previewsRef.current = previews;
  }, [previews]);

  useEffect(() => {
    return () => {
      previewsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    const remaining = MAX_IMAGES - images.length;
    if (remaining <= 0) {
      setError(`写真は最大${MAX_IMAGES}枚までです`);
      e.target.value = '';
      return;
    }
    const selected = Array.from(e.target.files);
    const raw = selected.slice(0, remaining);
    setError(selected.length > remaining ? `最大${MAX_IMAGES}枚までのため、一部のみ追加しました` : null);
    try {
      const addedFiles: File[] = [];
      for (let i = 0; i < raw.length; i++) {
        addedFiles.push(await compressImage(raw[i], images.length + i));
      }
      setImages((prev) => [...prev, ...addedFiles]);
      setPreviews((prev) => [...prev, ...addedFiles.map((f) => URL.createObjectURL(f))]);
    } catch (err) {
      setError(err instanceof Error ? err.message : '画像処理エラー');
    } finally {
      e.target.value = '';
    }
  };

  const removeImage = (index: number) => {
    const targetUrl = previews[index];
    if (targetUrl) URL.revokeObjectURL(targetUrl);
    setImages((prev) => prev.filter((_, i) => i !== index));
    setPreviews((prev) => prev.filter((_, i) => i !== index));
    setError(null);
  };

  const run = async (withAnswers: boolean) => {
    if (!images.length) return setError('写真を1枚以上選んでください。');
    setLoading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('category', category);
      fd.append('note', note);
      if (withAnswers && result?.missing_info_questions?.length) {
        const lines = result.missing_info_questions
          .map((q, i) => (answers[i] ? `- ${mode === 'pro' ? q.question_for_pro : q.question_for_user}: ${answers[i]}` : ''))
          .filter(Boolean)
          .join('\n');
        if (lines) fd.append('answers', lines);
      }
      images.forEach((f) => fd.append('images', f));
      const res = await fetch('/api/diagnose', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `診断失敗 (${res.status})`);
      setResult(data);
      setAnswers({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'エラーが発生しました');
    } finally {
      setLoading(false);
    }
  };

  const copyKarte = () => {
    if (!result) return;
    const rec = result.recommendations[0];
    navigator.clipboard.writeText(
      `【設備博士】\n品目: ${result.category}\n既存: ${result.existing_device.maker} ${result.existing_device.model_number}\n推奨: ${rec ? `${rec.maker} ${rec.model_number}` : '要確認'}\n部材: ${rec?.pro_view.required_optional_parts.map((p) => p.part_name).join(' / ') || 'なし'}\n注意: ${rec?.pro_view.installation_warnings.join(' / ') || 'なし'}`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const guide = CATEGORIES.find((c) => c.id === category)?.guide;
  const activeClass = mode === 'user' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-amber-600 bg-amber-50 text-amber-700';
  const btnClass = mode === 'user' ? 'bg-blue-600' : 'bg-amber-600';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <header className="sticky top-0 z-10 bg-white border-b px-4 py-3 shadow-sm">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src="/hakase.jpg" alt="設備博士" className="w-9 h-9 rounded-full object-cover border" />
            <h1 className="font-bold text-lg text-slate-900">設備博士</h1>
          </div>
          <div className="flex bg-slate-100 p-1 rounded-lg border">
            <button type="button" onClick={() => setMode('user')} className={`flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold ${mode === 'user' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}>
              <Home className="w-3.5 h-3.5" />
              一般モード
            </button>
            <button type="button" onClick={() => setMode('pro')} className={`flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold ${mode === 'pro' ? 'bg-amber-600 text-white' : 'text-slate-600'}`}>
              <Wrench className="w-3.5 h-3.5" />
              プロ(業者)
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
        <section className="bg-white p-5 rounded-xl border shadow-sm">
          <h2 className="text-sm font-bold text-slate-500 mb-3">STEP 1. 交換する機器を選択</h2>
          <div className="grid grid-cols-3 gap-2">
            {CATEGORIES.map((c) => (
              <button key={c.id} type="button" onClick={() => setCategory(c.id)} className={`py-2.5 px-2 rounded-lg text-sm font-bold border ${category === c.id ? activeClass : 'border-slate-200 bg-white text-slate-700'}`}>
                {c.label}
              </button>
            ))}
          </div>
          {guide && <p className="mt-3 text-xs text-slate-600 bg-slate-50 border rounded-lg px-3 py-2">撮影のコツ：{guide}</p>}
        </section>

        <section className="bg-white p-5 rounded-xl border shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-slate-500">STEP 2. 写真アップロード（最大{MAX_IMAGES}枚）</h2>
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:bg-slate-50">
            <Camera className="w-7 h-7 text-slate-400 mb-1" />
            <span className="text-sm font-bold text-slate-600">写真を選ぶ / 撮影する</span>
            <input type="file" accept="image/*" multiple onChange={onPick} className="hidden" />
          </label>

          {previews.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {previews.map((src, i) => (
                <div key={src} className="relative aspect-square rounded-lg overflow-hidden border">
                  <img src={src} alt={`写真${i + 1}`} className="w-full h-full object-cover" />
                  <button type="button" onClick={() => removeImage(i)} className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-1" aria-label="写真を削除">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div>
            <label htmlFor="memo-note" className="block text-xs font-bold text-slate-600 mb-1">補足メモ（任意）</label>
            <textarea
              id="memo-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder={category === '換気扇' ? VENTILATION_MEMO_HINT : '設置場所や症状、気になる点など（任意）'}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
