'use client';

import React, { useEffect, useState } from 'react';
import { Camera, Wrench, Home, AlertTriangle, Share2, Loader2 } from 'lucide-react';
import { CategoryType, DiagnosisResult } from '@/types/diagnosis';

const MAX_IMAGES = 5;
const MAX_SIDE = 1600;
const MAX_BYTES = 3.5 * 1024 * 1024;

const CATEGORIES: { id: CategoryType; label: string; guide: string }[] = [
  { id: '換気扇', label: '換気扇', guide: 'カバー内の銘板シールと天井全体' },
  { id: 'レンジフード', label: 'レンジフード', guide: 'フィルター奥の銘板と引き写真' },
  { id: 'エアコン', label: 'エアコン', guide: '室内機底面の銘板とコンセント形状' },
  { id: '食洗機', label: '食洗機', guide: 'ドア側面の銘板とキャビネット全体' },
  { id: 'トイレ', label: 'トイレ', guide: '便器側面の品番と止水栓まわり' },
  { id: '水栓・蛇口', label: '水栓・蛇口', guide: '根元の品番とシンク下（止水栓・穴）' },
  { id: '給湯器', label: '給湯器', guide: '銘板・配管まわり・設置全体（PSは開ける）' },
  { id: 'ポンプ', label: 'ポンプ', guide: '銘板（型番・電源/Hz）・配管まわり・設置全体' },
  { id: 'エコキュート', label: 'エコキュート', guide: '貯湯タンクとヒートポンプ両方の銘板・設置全体' },
];

async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= MAX_BYTES) return file;
  const src = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error('読込失敗'));
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const el = new Image();
    el.onload = () => res(el);
    el.onerror = () => rej(new Error('変換失敗'));
    el.src = src;
  });
  const s = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * s));
  c.height = Math.max(1, Math.round(img.height * s));
  const ctx = c.getContext('2d');
  if (!ctx) return file;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  let blob: Blob | null = null;
  for (let q = 0.82; q >= 0.45; q -= 0.12) {
    blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', q));
    if (blob && blob.size <= MAX_BYTES) break;
  }
  return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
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

  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const raw = Array.from(e.target.files).slice(0, MAX_IMAGES);
    setError(e.target.files.length > MAX_IMAGES ? `最大${MAX_IMAGES}枚まで` : null);
    try {
      const files = await Promise.all(raw.map(compressImage));
      setImages(files);
      setPreviews(files.map((f) => URL.createObjectURL(f)));
    } catch (err) {
      setError(err instanceof Error ? err.message : '画像処理エラー');
    }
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
  const hasAns = Object.values(answers).some(Boolean);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <header className="sticky top-0 z-10 bg-white border-b px-4 py-3 shadow-sm">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src="/hakase.jpg" alt="設備博士" className="w-9 h-9 rounded-full object-cover border" />
            <h1 className="font-bold text-lg text-slate-900">設備博士</h1>
          </div>
          <div className="flex bg-slate-100 p-1 rounded-lg border">
            <button onClick={() => setMode('user')} className={`flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold ${mode === 'user' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}>
              <Home className="w-3.5 h-3.5" />一般モード
            </button>
            <button onClick={() => setMode('pro')} className={`flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold ${mode === 'pro' ? 'bg-amber-600 text-white' : 'text-slate-600'}`}>
              <Wrench className="w-3.5 h-3.5" />プロ(業者)
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
        <section className="bg-white p-5 rounded-xl border shadow-sm">
          <h2 className="text-sm font-bold text-slate-500 mb-3">STEP 1. 交換する機器を選択</h2>
          <div className="grid grid-cols-3 gap-2">
            {CATEGORIES.map((c) => (
              <button key={c.id} onClick={() => setCategory(c.id)} className={`py-2.5 px-2 rounded-lg text-sm font-bold border ${category === c.id ? (mode === 'user' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-amber-600 bg-amber-50 text-amber-800') : 'border-slate-200 bg-white text-slate-600'}`}>
                {c.label}
              </button>
            ))}
          </div>
        </section>

        <section className="bg-white p-5 rounded-xl border shadow-sm space-y-4">
          <p className="text-sm font-bold text-slate-500">STEP 2. 銘板シールと設置状況の撮影</p>
          <p className="text-xs text-slate-500 bg-slate-100 p-2 rounded">撮影のコツ：<strong>{guide}</strong></p>
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:bg-slate-50">
            <Camera className="w-8 h-8 text-slate-400 mb-2" />
            <span className="text-sm font-semibold text-slate-700">タップして写真を選択（最大{MAX_IMAGES}枚・自動圧縮）</span>
            <input type="file" accept="image/*" multiple onChange={onPick} className="hidden" />
          </label>
          {previews.length > 0 && (
            <div className="flex gap-2 overflow-x-auto py-1">
              {previews.map((src, i) => <img key={i} src={src} alt="preview" className="w-24 h-24 object-cover rounded-lg border" />)}
            </div>
          )}
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="要望（任意）：掃除しやすい機種にしたい、寒冷地仕様 など" className="w-full rounded-lg border px-3 py-2 text-sm" />
          {error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" />{error}</p>}
          <button onClick={() => run(false)} disabled={loading} className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white font-bold py-3 text-sm">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
            {loading ? '診断中...' : 'この写真で診断する'}
          </button>
        </section>

        {result && (
          <section className="space-y-4">
            <div className="bg-white p-5 rounded-xl border shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500">{result.category} / 推定 {result.existing_device.estimated_year}</p>
                  <h2 className="text-lg font-bold">{result.existing_device.maker} {result.existing_device.model_number}</h2>
                </div>
                <button onClick={copyKarte} className="flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-bold">
                  <Share2 className="w-3.5 h-3.5" />{copied ? 'コピー済' : 'カルテコピー'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {Object.entries(result.existing_device.detected_specs || {}).map(([k, v]) => (
                  <p key={k} className="bg-slate-50 rounded p-2"><span className="text-slate-500">{k}: </span><strong>{v}</strong></p>
                ))}
              </div>
            </div>

            {result.missing_info_questions?.length > 0 && (
              <div className="bg-white p-5 rounded-xl border border-amber-200 shadow-sm space-y-3">
                <p className="text-amber-800 font-bold text-sm">追加確認</p>
                {result.missing_info_questions.map((q, i) => (
