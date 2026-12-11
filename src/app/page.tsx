'use client';

import React, { useEffect, useState } from 'react';
import { Camera, Wrench, Home, CheckCircle2, AlertTriangle, Share2, Loader2, HelpCircle, Sparkles } from 'lucide-react';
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
  { id: 'ポンプ', label: 'ポンプ', guide: '銘板（型番・電源/Hz）・配管まわり・設置全体（ピット内は無理に覗かない）' },
  { id: 'エコキュート', label: 'エコキュート', guide: '貯湯タンクとヒートポンプ両方の銘板・設置全体・搬入通路' },

];

async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= MAX_BYTES) return file;
  const src = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error('画像読込失敗'));
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const el = new Image();
    el.onload = () => res(el);
    el.onerror = () => rej(new Error('画像変換失敗'));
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
    setError(e.target.files.length > MAX_IMAGES ? `最大${MAX_IMAGES}枚までです` : null);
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
      const text = await res.text();
      let data: unknown = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = null; }
      if (!res.ok) {
        const msg = data && typeof data === 'object' && 'error' in data ? String((data as { error?: unknown }).error ?? '') : '';
        throw new Error(msg || `診断失敗（HTTP ${res.status}）`);
      }
      setResult(data as DiagnosisResult);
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
      `【AI家電・住設博士】\n品目: ${result.category}\n既存: ${result.existing_device.maker} ${result.existing_device.model_number}\n推奨: ${rec ? `${rec.maker} ${rec.model_number}` : '要確認'}\n部材: ${rec?.pro_view.required_optional_parts.map((p) => p.part_name).join(' / ') || 'なし'}\n注意: ${rec?.pro_view.installation_warnings.join(' / ') || 'なし'}`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const guide = CATEGORIES.find((c) => c.id === category)?.guide;
  const hasAns = Object.values(answers).some(Boolean);
    return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 py-3 shadow-sm">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-blue-600" />
            <h1 className="font-bold text-lg text-slate-900">AI家電・住設博士</h1>
          </div>
          <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
            <button onClick={() => setMode('user')} className={`flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-bold ${mode === 'user' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}>
              <Home className="w-3.5 h-3.5" />一般モード
            </button>
            <button onClick={() => setMode('pro')} className={`flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-bold ${mode === 'pro' ? 'bg-amber-600 text-white' : 'text-slate-600'}`}>
              <Wrench className="w-3.5 h-3.5" />プロ(業者)
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
        <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h2 className="text-sm font-bold text-slate-500 mb-3">STEP 1. 交換する機器を選択</h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {CATEGORIES.map((c) => (
              <button key={c.id} onClick={() => setCategory(c.id)} className={`py-2.5 px-2 rounded-lg text-sm font-bold border ${category === c.id ? (mode === 'user' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-amber-600 bg-amber-50 text-amber-800') : 'border-slate-200 bg-white text-slate-600'}`}>
                {c.label}
              </button>
            ))}
          </div>
        </section>

        <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-500">STEP 2. 銘板シールと設置状況の撮影</h2>
            <p className="text-xs text-slate-500 mt-1 bg-slate-100 p-2 rounded">撮影のコツ：<strong>{guide}</strong></p>
          </div>
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:bg-slate-50">
            <Camera className="w-8 h-8 text-slate-400 mb-2" />
            <span className="text-sm font-semibold text-slate-700">タップして写真を選択（最大{MAX_IMAGES}枚・自動圧縮）</span>
            <input type="file" accept="image/*" multiple onChange={onPick} className="hidden" />
          </label>
          {previews.length > 0 && (
            <div className="flex gap-2 overflow-x-auto py-1">
              {previews.map((src, i) => <img key={i} src={src} alt={`upload-${i}`} className="w-24 h-24 object-cover rounded-lg border border-slate-200" />)}
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">{mode === 'user' ? '要望（任意）' : '現場メモ・型番・採寸値（任意）'}</label>
            <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder={mode === 'user' ? '例：掃除しやすい機種にしたい' : '例：都市ガス24号オート、屋外壁掛'} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          {error && <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">{error}</div>}
          <button type="button" onClick={() => run(false)} disabled={loading} className={`w-full py-3.5 rounded-xl font-bold text-white shadow-md flex items-center justify-center gap-2 ${mode === 'user' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-amber-600 hover:bg-amber-700'} disabled:opacity-50`}>
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" />解析中...</> : 'この写真で診断する'}
          </button>
        </section>

        {result && (
          <section className="space-y-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-slate-500">{result.category}</span>
                  <h2 className="text-lg font-bold text-slate-900">{result.existing_device.maker} {result.existing_device.model_number}</h2>
                  <p className="text-xs text-slate-500">製造年: {result.existing_device.estimated_year || '不明'} / 確信度: {Math.round((result.existing_device.confidence_score || 0) * 100)}%</p>
                </div>
                <button type="button" onClick={copyKarte} className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700">
                  <Share2 className="w-3.5 h-3.5" />{copied ? 'コピー済' : 'カルテコピー'}
                </button>
              </div>
              {result.existing_device.detected_specs && Object.keys(result.existing_device.detected_specs).length > 0 && (
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                  {Object.entries(result.existing_device.detected_specs).map(([k, v]) => (
                    <div key={k} className="bg-slate-50 p-2 rounded">
                      <span className="text-slate-500 block">{k}</span>
                      <strong className="text-slate-800">{v}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {result.missing_info_questions?.length > 0 && (
              <div className="bg-amber-50 p-5 rounded-xl border border-amber-200 space-y-3">
                <div className="flex items-center gap-1.5 text-sm font-bold text-amber-900"><HelpCircle className="w-4 h-4" />追加で確認したい条件</div>
                {result.missing_info_questions.map((q, i) => (
                  <div key={i} className="space-y-1.5">
                    <p className="text-xs font-bold text-slate-800">{mode === 'pro' ? q.question_for_pro : q.question_for_user}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {q.choices.map((ch) => (
                        <button key={ch} type="button" onClick={() => setAnswers((p) => ({ ...p, [i]: p[i] === ch ? '' : ch }))} className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${answers[i] === ch ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-slate-700 border-amber-300'}`}>
                          {ch}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <button type="button" onClick={() => run(true)} disabled={loading || !hasAns} className="w-full py-2.5 rounded-lg bg-amber-600 text-white text-xs font-bold disabled:opacity-50">選んだ条件で再診断する</button>
              </div>
            )}

            {result.recommendations.map((rec, i) => (
              <div key={i} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3 text-xs">
                <div>
                  <span className="inline-block px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold mb-1">{rec.tier}</span>
                  <h3 className="text-base font-bold text-slate-900">{rec.maker} {rec.model_number}</h3>
                  <p className="text-slate-500">{rec.product_name}</p>
                </div>
                {mode === 'user' ? (
                  <div className="space-y-2">
                    <p className="text-slate-700">{rec.user_view.doctor_comment}</p>
                    <ul className="space-y-1">
                      {rec.user_view.key_benefits.map((b, bi) => <li key={bi} className="flex items-start gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /><span>{b}</span></li>)}
                    </ul>
                    <div className="bg-blue-50 p-3 rounded-lg text-blue-900 space-y-1">
                      <p className="font-bold">工事費込相場目安: {rec.user_view.estimated_total_price_jpy}</p>
                      <p>{rec.user_view.advice_for_ordering}</p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-slate-700">{rec.pro_view.compatibility_note}</p>
                    <p className="text-slate-600">希望小売価格目安: <strong>{rec.pro_view.reference_list_price_jpy}</strong></p>
                    <div className="font-bold text-slate-800">必要別売部材</div>
                    {rec.pro_view.required_optional_parts.length > 0 ? (
                      <ul className="space-y-1">
                        {rec.pro_view.required_optional_parts.map((pt, pi) => (
                          <li key={pi} className="flex items-start gap-2 bg-slate-50 p-2 rounded">
                            <input type="checkbox" className="mt-0.5" defaultChecked />
                            <div><strong className="text-slate-900">{pt.part_name}</strong><span className="text-slate-600 block">{pt.condition}</span></div>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="text-slate-500">特になし</p>}
                    {rec.pro_view.installation_warnings.length > 0 && (
                      <div className="bg-red-50 p-3 rounded-lg border border-red-200 text-red-900 space-y-1">
                        <span className="font-bold flex items-center gap-1 text-red-700"><AlertTriangle className="w-3.5 h-3.5" />施工上の注意点</span>
                        <ul className="list-disc list-inside">{rec.pro_view.installation_warnings.map((w, wi) => <li key={wi}>{w}</li>)}</ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}

