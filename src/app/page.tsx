'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, Wrench, Home, X } from 'lucide-react';
import { CategoryType, DiagnosisResult } from '@/types/diagnosis';
import DiagnosisResultView from '@/components/DiagnosisResultView';

const MAX_IMAGES = 5;
const MAX_SIDE = 1280;
const MAX_BYTES = 1048576;
const VENT_HINT =
  '例：トイレ 0.5坪 ／ 浴室 1坪 ／ 居室 8帖 ／ 厨房 15㎡ 天井高2.7m（広さと用途を入れると必要風量を自動計算します）';

const CATEGORIES: { id: CategoryType; label: string; guide: string }[] = [
  { id: '換気扇', label: '換気扇', guide: 'カバー内の銘板シールと天井全体' },
  { id: 'レンジフード', label: 'レンジフード', guide: 'フィルター奥の銘板と引き写真' },
  {
    id: 'エアコン',
    label: 'エアコン',
    guide: '室内機・室外機の銘板（家庭用はコンセント形状、業務用は室内機全体とリモコンも）',
  },
  { id: '食洗機', label: '食洗機', guide: 'ドア側面の銘板とキャビネット全体' },
  { id: 'トイレ', label: 'トイレ', guide: '便器側面の品番と止水栓まわり' },
  { id: '水栓・蛇口', label: '水栓・蛇口', guide: '根元の品番とシンク下（止水栓・穴）' },
  { id: '給湯器', label: '給湯器', guide: '銘板・配管まわり・設置全体（PSは開ける）' },
  { id: 'ポンプ', label: 'ポンプ', guide: '銘板（型番・電源/Hz）・配管まわり・設置全体' },
  {
    id: 'エコキュート',
    label: 'エコキュート',
    guide: '貯湯タンクとヒートポンプ両方の銘板・設置全体',
  },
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
    const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let blob: Blob | null = null;
      for (let q = 0.78; q >= 0.42; q -= 0.12) {
        blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', q));
        if (blob && blob.size <= MAX_BYTES) break;
      }
      if (!blob) return file;
      return new File([blob], 'photo_' + Date.now() + '_' + index + '.jpg', {
        type: 'image/jpeg',
      });
    } finally {
      canvas.width = 0;
      canvas.height = 0;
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

  const onPick = async (e: any) => {
    if (!e.target.files?.length) return;
    const rem = MAX_IMAGES - images.length;
    if (rem <= 0) {
      setError('写真は最大5枚までです');
      e.target.value = '';
      return;
    }
    const sel: File[] = Array.from(e.target.files);
    const raw = sel.slice(0, rem);
    setError(sel.length > rem ? '最大5枚までのため一部のみ追加しました' : null);
    try {
      const added: File[] = [];
      for (let i = 0; i < raw.length; i++) {
        added.push(await compressImage(raw[i], images.length + i));
      }
      setImages((p) => [...p, ...added]);
      setPreviews((p) => [...p, ...added.map((f) => URL.createObjectURL(f))]);
    } catch (err) {
      setError(err instanceof Error ? err.message : '画像処理エラー');
    } finally {
      e.target.value = '';
    }
  };

  const removeImage = (idx: number) => {
    if (previews[idx]) URL.revokeObjectURL(previews[idx]);
    setImages((p) => p.filter((_, i) => i !== idx));
    setPreviews((p) => p.filter((_, i) => i !== idx));
    setError(null);
  };

  const run = async (withAns: boolean) => {
    if (!images.length) return setError('写真を1枚以上選んでください。');
    setLoading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('category', category);
      fd.append('note', note);
      if (withAns && result?.missing_info_questions?.length) {
        const lines = result.missing_info_questions
          .map((q, i) => {
            if (!answers[i]) return '';
            const label = mode === 'pro' ? q.question_for_pro : q.question_for_user;
            return '- ' + label + ': ' + answers[i];
          })
          .filter(Boolean)
          .join('\n');
        if (lines) fd.append('answers', lines);
      }
      images.forEach((f) => fd.append('images', f));
      const res = await fetch('/api/diagnose', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '診断失敗');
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
    const parts =
      rec?.pro_view.required_optional_parts.map((p) => p.part_name).join(' / ') || 'なし';
    const warns = rec?.pro_view.installation_warnings.join(' / ') || 'なし';
    const text = [
      '【設備博士】',
      '品目: ' + result.category,
      '既存: ' + result.existing_device.maker + ' ' + result.existing_device.model_number,
      '推奨: ' + (rec ? rec.maker + ' ' + rec.model_number : '要確認'),
      '部材: ' + parts,
      '注意: ' + warns,
    ].join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const h = React.createElement;
  const isUser = mode === 'user';
  const guide = CATEGORIES.find((c) => c.id === category)?.guide;
  const memoPh =
    category === '換気扇'
      ? '補足メモ・現場状況（' + VENT_HINT + '）'
      : '補足メモ・現場状況（任意）';
  const btnCls = isUser
    ? 'w-full py-3 rounded-xl font-bold text-white bg-blue-600 disabled:opacity-50'
    : 'w-full py-3 rounded-xl font-bold text-white bg-amber-600 disabled:opacity-50';

  const userBtnCls = isUser
    ? 'flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold bg-blue-600 text-white'
    : 'flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold text-slate-600';
  const proBtnCls = !isUser
    ? 'flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold bg-amber-600 text-white'
    : 'flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold text-slate-600';

  const header = h(
    'header',
    { className: 'sticky top-0 z-10 bg-white border-b px-4 py-3 shadow-sm' },
    h(
      'div',
      { className: 'max-w-3xl mx-auto flex items-center justify-between' },
      h(
        'div',
        { className: 'flex items-center gap-2' },
        h('img', {
          src: '/hakase.jpg',
          alt: '設備博士',
          className: 'w-9 h-9 rounded-full object-cover border',
        }),
        h('h1', { className: 'font-bold text-lg text-slate-900' }, '設備博士')
      ),
      h(
        'div',
        { className: 'flex bg-slate-100 p-1 rounded-lg border' },
        h(
          'button',
          { type: 'button', onClick: () => setMode('user'), className: userBtnCls },
          h(Home, { className: 'w-3.5 h-3.5' }),
          '一般モード'
        ),
        h(
          'button',
          { type: 'button', onClick: () => setMode('pro'), className: proBtnCls },
          h(Wrench, { className: 'w-3.5 h-3.5' }),
          'プロ(業者)'
        )
      )
    )
  );

  const catButtons = CATEGORIES.map((c) => {
    const cls =
      category === c.id
        ? isUser
          ? 'py-2.5 px-2 rounded-lg text-sm font-bold border-2 border-blue-600 bg-blue-50 text-blue-700'
          : 'py-2.5 px-2 rounded-lg text-sm font-bold border-2 border-amber-600 bg-amber-50 text-amber-700'
        : 'py-2.5 px-2 rounded-lg text-sm font-bold border border-slate-200 bg-white text-slate-700';
    return h('button', { key: c.id, type: 'button', onClick: () => setCategory(c.id), className: cls }, c.label);
  });

  const step1 = h(
    'section',
    { className: 'bg-white p-5 rounded-xl border shadow-sm' },
    h('h2', { className: 'text-sm font-bold text-slate-500 mb-3' }, 'STEP 1. 交換する機器を選択'),
    h('div', { className: 'grid grid-cols-3 gap-2' }, catButtons)
  );

  const thumbs = previews.length
    ? h(
        'div',
        { className: 'grid grid-cols-3 sm:grid-cols-5 gap-2' },
        previews.map((src, i) =>
          h(
            'div',
            { key: src, className: 'relative aspect-square rounded-lg overflow-hidden border' },
            h('img', { src, alt: '写真' + (i + 1), className: 'w-full h-full object-cover' }),
            h(
              'button',
              {
                type: 'button',
                onClick: () => removeImage(i),
                className: 'absolute top-1 right-1 bg-black/60 text-white rounded-full p-1',
                'aria-label': '写真を削除',
              },
              h(X, { className: 'w-3.5 h-3.5' })
            )
          )
        )
      )
    : null;

  const step2Head = h(
    'div',
    { className: 'flex items-center justify-between' },
    h('h2', { className: 'text-sm font-bold text-slate-500' }, 'STEP 2. 銘板シールと設置状況の撮影'),
    h('span', { className: 'text-xs text-slate-500' }, images.length + ' / 5枚')
  );

  const guideEl = guide
    ? h(
        'p',
        { className: 'text-xs text-slate-600 bg-slate-50 border rounded-lg px-3 py-2' },
        '撮影のコツ：' + guide
      )
    : null;

  const picker = h(
    'label',
    {
      className:
