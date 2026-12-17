'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, Wrench, Home, X, Smartphone } from 'lucide-react';
import { CategoryType, DiagnosisResult } from '@/types/diagnosis';
import { CATEGORY_SEO_LIST } from '@/data/categories';
import DiagnosisResultView from '@/components/DiagnosisResultView';

const MAX_IMAGES = 5;
const MAX_SIDE = 1280;
const MAX_BYTES = 1048576;
const VENT_HINT = '例：トイレ 0.5坪 ／ 浴室 1坪 ／ 居室 8帖 ／ 厨房 15㎡ 天井高2.7m（広さと用途を入れると必要風量を自動計算します）';
const LIGHT_HINT = '例：ダウンライト φ150mm ／ 逆富士 40形2灯 全長1250mm ／ リビング 12畳 昼白色（形・穴径や長さ・広さと用途を入れると推奨ルーメンを自動計算します）';

const CATEGORIES: { id: CategoryType; label: string; guide: string }[] = [
  { id: '換気扇', label: '換気扇', guide: 'カバー内の銘板シールと天井全体' },
  { id: 'レンジフード', label: 'レンジフード', guide: 'フィルター奥の銘板と引き写真' },
  { id: 'エアコン', label: 'エアコン', guide: '室内機・室外機の銘板（家庭用はコンセント、業務用は全体とリモコンも）' },
  { id: '食洗機', label: '食洗機', guide: 'ドア側面の銘板とキャビネット全体' },
  { id: 'ビルトインガスコンロ', label: 'ビルトインガスコンロ', guide: 'グリル扉内側の銘板・天板全体（60/75cm）・コンロ下収納内部' },
  { id: 'ビルトインIHクッキングヒーター', label: 'ビルトインIHクッキングヒーター', guide: '操作部付近/側面の銘板・天板全体・200Vコンセント形状' },
  { id: 'トイレ', label: 'トイレ', guide: '便器側面の品番と止水栓まわり' },
  { id: '水栓・蛇口', label: '水栓・蛇口', guide: '根元の品番とシンク下（止水栓・穴）' },
  { id: '給湯器', label: '給湯器', guide: '銘板・配管まわり・設置全体（PSは開ける）' },
  { id: 'ポンプ', label: 'ポンプ', guide: '銘板（型番・電源/Hz）・配管まわり・設置全体' },
  { id: 'エコキュート', label: 'エコキュート', guide: '貯湯タンクとヒートポンプ両方の銘板・設置全体' },
  { id: '照明器具', label: '照明器具', guide: '器具全体の形・天井との取付部（品番が見えない場合は形・寸法・部屋の広さをメモへ）' },
  { id: '厨房フード', label: '厨房フード', guide: 'フード全体・グリスフィルター・排気ダクトや壁付け換気扇の接続部' },
];

const GUIDES: { title: string; body: string }[] = [
  {
    title: '1. 換気扇交換の失敗を防ぐ「必要風量（m³/h）」とダクト径の確認ポイント',
    body: '天井埋め込み型やパイプファンの換気扇を交換する際は、既存の接続ダクト径（φ100mm・φ150mmなど）と天井開口寸法の一致が必須です。さらに部屋の広さと用途に応じた換気回数を満たす風量を選ぶ必要があります。一般的に厨房・飲食店キッチンは1時間あたり30回、浴室・トイレ・洗面所は8回、事務所は5回、居室の24時間換気は0.5回が目安となり、ダクトの曲がりや長さを考慮して計算値の約1.15倍の余裕を持った機種を選定すると換気不足を防げます。',
  },
  {
    title: '2. ガス給湯器・エコキュートの買い替え前に見るべき「号数・設置タイプ・追い焚き」',
    body: '給湯器交換では、まず号数（16号・20号・24号）と設置場所（屋外壁掛形・据置形・マンションPS扉内設置形）を確認します。特にPS（パイプシャフト）設置の場合は、本体寸法が数ミリ違うだけで収まらないケースがあるため、メーカー純正のPS取替用金枠が必要になります。また、ノーリツ・リンナイ・パロマなど他社メーカーへ切り替える際は、台所リモコン・浴室リモコンの両方を一式交換する必要があります。',
  },
  {
    title: '3. ビルトイン食洗機の入れ替えで確認する「幅45cm・ディープ型・面材仕様」',
    body: 'システムキッチン組み込みのビルトイン食洗機は、本体幅（主に45cm幅・一部60cm幅）と高さタイプ（ミドルタイプ・ディープタイプ）の確認が重要です。既存の下部収納キャビネットを残してミドル型へ交換するか、キャビネットを撤去して大容量のディープ型へグレードアップするかで必要な別売部材が変わります。ドアパネル仕様（素地仕上げ・パネル対応・面材対応）の違いも事前に把握しておくと仕上がりに違和感が残りません。',
  },
  {
    title: '4. レンジフード（台所換気扇）をプロペラファンからシロッコファンへ交換する条件',
    body: '築年数の経った住宅に多い壁付けプロペラファン（羽根が見えるタイプ）から、現代の主流であるスリム型シロッコファンへ交換する場合は、既存の壁開口部を塞ぐ「プロペラファン取替用リニューアル部材キット（不燃枠・アタッチメント）」と、排気ダクトを接続するための防鳥網付きウェザーカバー・アルミフレキダクトの追加手配が必要です。本体幅（60cm・75cm・90cm）と幕板高さも必ず確認しましょう。',
  },
  {
    title: '5. ビルトインガスコンロ・IHクッキングヒーター交換の規格と電源チェック',
    body: '日本のビルトインコンロおよびビルトインIHは、キャビネット側の開口寸法がJIS規格（幅560mm×奥行460mm）でほぼ統一されているため、天板幅60cmから75cmへのサイズアップも可能です。ただし、ガスコンロからIHクッキングヒーターへ切り替える場合は、分電盤からの単相200V（30A）専用回路の増設と200V専用コンセントの設置工事、さらにガス管の閉栓処置が別途必要になります。',
  },
  {
    title: '6. キッチン・洗面水栓とトイレ交換で必ず確認したい「取付穴径と止水栓」',
    body: 'ワンホール混合水栓の交換では、天板の取付穴径（現在の主流はφ35〜39mm、古い規格はφ24〜25mm等）によって変換アダプターが必要になる場合があります。また、トイレ便器の交換では「床排水」か「壁排水（床上排水）」かの区分と、床排水の「排水芯（壁から排水管中心までの距離：200mm標準か、305〜540mmのリモデル対応か）」を既存品番から特定することが誤発注を防ぐ最大のポイントです。',
  },
  {
    title: '7. 蛍光灯からLED照明への交換（ダウンライト・逆富士・照度選定）',
    body: '品番が見えない照明器具でも、器具形状（ダウンライト・逆富士・トラフ等）、埋込穴径（φ100/125/150mm）や全長（40形約1250mm・20形約630mm）、部屋の広さと用途（居室約400lm/㎡、事務所約700lm/㎡目安）からパナソニック・オーデリック・東芝等の適合LED機種を選定できます。既存安定器を残したままのLEDランプ交換は発火リスクがあるため、器具ごと一式交換が基本です。',
  },
  {
    title: '8. エアコン・エコキュート・井戸ポンプの買い替え事前チェック',
    body: 'エアコンは電源電圧（100V/200V）とコンセント形状・配管穴径、エコキュートはタンク容量（370L/460L）と搬入経路・寒冷地仕様、ポンプは浅井戸・深井戸の別と電源周波数（50Hz/60Hz）・吸込口径の確認が必須です。',
  },
  {
    title: '9. 業務用厨房フードの換気風量計算とシロッコファン・有圧扇の選定基準',
    body: '飲食店などの厨房フードは、フード開口面積（W×D）、コンロからフードまでの離隔距離H、熱源（ガス・電気）や機器種別（フライヤー・中華レンジ等）に応じた面風速から必要風量（m³/h）を算出します。さらに接続ダクトの長さや曲がり数による静圧損失（Pa）を考慮し、高静圧ダクトにはシロッコファン、壁直付排気には有圧換気扇を選定します。',
  },
];
const POLICY_TEXT: Record<'terms' | 'privacy', { title: string; body: string[] }> = {
  terms: {
    title: '免責事項',
    body: [
      '1. 当アプリ「設備博士」が提示する診断結果・後継機種・同等品候補・必要部材・風量や照度の計算結果は、アップロードされた画像および入力情報をもとにAIが自動生成する参考情報であり、その正確性・完全性・適合性を保証するものではありません。',
      '2. 実際の機器選定・発注・施工にあたっては、必ず各メーカーの最新カタログ・仕様書・施工説明書をご確認のうえ、有資格者または専門の施工業者による現地確認を行ってください。',
      '3. 当アプリの情報を利用したことによって生じた機器の誤発注、施工トラブル、損害等について、運営者は一切の責任を負いかねます。',
    ],
  },
  privacy: {
    title: 'プライバシーポリシー・広告について',
    body: [
      '1. アップロードされた画像および入力データは、AIによる設備診断の実行のみに使用し、運営者のサーバー上に永続保存いたしません。個人情報や住所・氏名等が写り込まないようご注意ください。',
      '2. 当サイトは、楽天市場・Amazon・Yahoo!ショッピングおよび各種アフィリエイトサービスプロバイダ（ASP）が提供するアフィリエイトプログラムに参加しており、適格販売およびサービス申込により紹介料を得る場合があります。',
      '3. 当サイトでは、利便性向上や利用状況の把握、広告配信のためにCookie（クッキー）を使用することがあります。Cookieはブラウザの設定により無効化することが可能です。',
    ],
  },
};

type HoodForm = {
  hoodW: string; hoodD: string; distH: string; mount: string;
  heat: string; burner: string; stoveW: string; stoveD: string;
  ductLen: string; ductBends: string; power: string;
};

const INIT_HOOD: HoodForm = {
  hoodW: '', hoodD: '', distH: '850', mount: '壁付型',
  heat: 'ガス', burner: '3口コンロ', stoveW: '', stoveD: '',
  ductLen: '', ductBends: '2', power: 'わからない',
};

function renderHoodDiagram(h: typeof React.createElement) {
  return h('svg', { viewBox: '0 0 340 165', className: 'w-full max-w-sm mx-auto bg-white rounded-lg border border-amber-200 p-2' },
    h('line', { x1: 15, y1: 14, x2: 325, y2: 14, stroke: '#94a3b8', strokeWidth: 2 }),
    h('rect', { x: 135, y: 14, width: 42, height: 22, fill: '#cbd5e1', stroke: '#475569', strokeWidth: 1.5 }),
    h('text', { x: 156, y: 28, fontSize: 9, textAnchor: 'middle', fill: '#1e293b', fontWeight: 'bold' }, 'ダクト'),
    h('polygon', { points: '85,36 227,36 245,66 67,66', fill: '#e2e8f0', stroke: '#334155', strokeWidth: 1.5 }),
    h('text', { x: 156, y: 55, fontSize: 10, textAnchor: 'middle', fill: '#0f172a', fontWeight: 'bold' }, '厨房フード'),
    h('line', { x1: 67, y1: 74, x2: 245, y2: 74, stroke: '#2563eb', strokeWidth: 1.5 }),
    h('text', { x: 156, y: 84, fontSize: 9.5, textAnchor: 'middle', fill: '#1d4ed8', fontWeight: 'bold' }, 'フード幅 W × 奥行 D (mm)'),
    h('line', { x1: 256, y1: 66, x2: 256, y2: 118, stroke: '#dc2626', strokeWidth: 1.5, strokeDasharray: '3,2' }),
    h('text', { x: 262, y: 95, fontSize: 9.5, fill: '#b91c1c', fontWeight: 'bold' }, '距離 H (mm)'),
    h('rect', { x: 82, y: 118, width: 148, height: 32, rx: 3, fill: '#fed7aa', stroke: '#9a3412', strokeWidth: 1.5 }),
    h('text', { x: 156, y: 136, fontSize: 9.5, textAnchor: 'middle', fill: '#7c2d12', fontWeight: 'bold' }, 'コンロ・フライヤー'),
    h('text', { x: 156, y: 159, fontSize: 9, textAnchor: 'middle', fill: '#475569' }, 'コンロ台 幅 × 奥行 (mm)')
  );
}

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
      return blob ? new File([blob], 'photo_' + Date.now() + '_' + index + '.jpg', { type: 'image/jpeg' }) : file;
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
  const [hood, setHood] = useState<HoodForm>(INIT_HOOD);
  const [images, setImages] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DiagnosisResult | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [installModal, setInstallModal] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const previewsRef = useRef<string[]>([]);
  useEffect(() => { previewsRef.current = previews; }, [previews]);
  useEffect(() => () => { previewsRef.current.forEach((u) => URL.revokeObjectURL(u)); }, []);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone) {
      setIsStandalone(true);
    }
    const onPrompt = (e: any) => { e.preventDefault(); setInstallPrompt(e); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const handleInstallClick = async () => {
    if (installPrompt) {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice?.outcome === 'accepted') setInstallPrompt(null);
      return;
    }
    setInstallModal(true);
  };

  const selectCategory = (next: CategoryType) => {
    if (next === category || loading) return;
    previews.forEach((u) => URL.revokeObjectURL(u));
    setCategory(next);
    setImages([]);
    setPreviews([]);
    setNote('');
    setHood(INIT_HOOD);
    setResult(null);
    setAnswers({});
    setError(null);
    setCopied(false);
  };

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
      for (let i = 0; i < raw.length; i++) added.push(await compressImage(raw[i], images.length + i));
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
      let fullNote = note;
      if (category === '厨房フード') {
        const hSpec = [
          hood.hoodW ? 'フード幅W:' + hood.hoodW + 'mm' : '',
          hood.hoodD ? 'フード奥行D:' + hood.hoodD + 'mm' : '',
          hood.distH ? '距離H:' + hood.distH + 'mm' : '',
          '設置:' + hood.mount,
          '熱源:' + hood.heat,
          '機器:' + hood.burner,
          hood.stoveW ? 'コンロ台幅:' + hood.stoveW + 'mm' : '',
          hood.stoveD ? 'コンロ台奥行:' + hood.stoveD + 'mm' : '',
          hood.ductLen ? 'ダクト長さ:' + hood.ductLen + 'm' : '',
          hood.ductBends ? '曲がり数:' + hood.ductBends + '個' : '',
          '電源:' + hood.power,
        ].filter(Boolean).join(' / ');
        fullNote = [hSpec, note].filter(Boolean).join('\n');
      }
      fd.append('note', fullNote);
      if (withAns && result?.missing_info_questions?.length) {
        const lines = result.missing_info_questions
          .map((q, i) => (answers[i] ? '- ' + (mode === 'pro' ? q.question_for_pro : q.question_for_user) + ': ' + answers[i] : ''))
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
    const eq = result.cross_maker_equivalents?.[0];
    const parts = rec?.pro_view.required_optional_parts.map((p) => p.part_name).join(' / ') || 'なし';
    const eqParts = eq?.pro_view.required_optional_parts.map((p) => p.part_name).join(' / ') || 'なし';
    const warns = rec?.pro_view.installation_warnings.join(' / ') || 'なし';
    const lines = [
      '【設備博士 現場調査・発注カルテ】',
      '品目: ' + result.category,
      '既存: ' + result.existing_device.maker + ' ' + result.existing_device.model_number,
      '同一メーカー推奨: ' + (rec ? rec.maker + ' ' + rec.model_number : '要確認'),
      '必要別売部材: ' + parts,
      '他社同等候補: ' + (eq ? eq.maker + ' ' + eq.model_number + '（部材: ' + eqParts + '）' : 'なし'),
      '施工注意点: ' + warns,
    ];
    navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const h = React.createElement;
  const isUser = mode === 'user';
  const guide = CATEGORIES.find((c) => c.id === category)?.guide;
  const activeHint = category === '換気扇' ? VENT_HINT : category === '照明器具' ? LIGHT_HINT : '';
  const ph = activeHint ? '補足メモ・現場状況（' + activeHint + '）' : '補足メモ・現場状況（任意）';
  const btnCls = isUser ? 'w-full py-3 rounded-xl font-bold text-white bg-blue-600 disabled:opacity-50' : 'w-full py-3 rounded-xl font-bold text-white bg-amber-600 disabled:opacity-50';
  const userCls = isUser ? 'flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold bg-blue-600 text-white' : 'flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold text-slate-600';
  const proCls = !isUser ? 'flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold bg-amber-600 text-white' : 'flex items-center gap-1 px-3 py-1.5 rounded text-xs font-bold text-slate-600';
  const dropCls = 'flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:bg-slate-50';

  const setH = (k: keyof HoodForm, v: string) => setHood((p) => ({ ...p, [k]: v }));
  const inp = (label: string, k: keyof HoodForm, placeholder: string) =>
    h('div', null,
      h('label', { className: 'block text-[11px] font-bold text-slate-600 mb-1' }, label),
      h('input', { type: 'text', inputMode: 'decimal', value: hood[k], onChange: (e: any) => setH(k, e.target.value), placeholder, className: 'w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs' })
    );
  const sel = (label: string, k: keyof HoodForm, opts: string[]) =>
    h('div', null,
      h('label', { className: 'block text-[11px] font-bold text-slate-600 mb-1' }, label),
      h('select', { value: hood[k], onChange: (e: any) => setH(k, e.target.value), className: 'w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs' },
        opts.map((o) => h('option', { key: o, value: o }, o))
      )
    );

  const hoodBox = category === '厨房フード' ? h('div', { className: 'bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-3' },
    h('p', { className: 'text-xs font-bold text-amber-950' }, '厨房フード採寸・機器条件（風量＆ダクト静圧を自動計算）'),
    renderHoodDiagram(h),
    h('div', { className: 'grid grid-cols-3 gap-2' },
      inp('フード幅 W (mm)', 'hoodW', '例: 1200'),
      inp('フード奥行 D (mm)', 'hoodD', '例: 750'),
      inp('距離 H (mm)', 'distH', '例: 850')
    ),
    h('div', { className: 'grid grid-cols-3 gap-2' },
      sel('設置タイプ', 'mount', ['壁付型', 'アイランド型']),
      sel('熱源', 'heat', ['ガス', '電気']),
      sel('機器・口数', 'burner', ['2口コンロ', '3口コンロ', 'フライヤー・焼物器', '中華レンジ'])
    ),
    h('div', { className: 'grid grid-cols-2 gap-2' },
      inp('コンロ台 幅 (mm)', 'stoveW', '例: 900'),
      inp('コンロ台 奥行 (mm)', 'stoveD', '例: 600')
    ),
    h('div', { className: 'grid grid-cols-3 gap-2' },
      inp('ダクト長さ (m)', 'ductLen', '例: 5'),
      inp('曲がり数 (個)', 'ductBends', '例: 2'),
      sel('電源', 'power', ['わからない', '単相100V', '三相200V'])
    )
  ) : null;

  const header = h('header', { className: 'sticky top-0 z-10 bg-white border-b px-4 py-3 shadow-sm' }, h('div', { className: 'max-w-3xl mx-auto flex items-center justify-between' }, h('div', { className: 'flex items-center gap-2' }, h('img', { src: '/hakase.jpg', alt: '設備博士', className: 'w-9 h-9 rounded-full object-cover border' }), h('h1', { className: 'font-bold text-lg text-slate-900' }, '設備博士')), h('div', { className: 'flex bg-slate-100 p-1 rounded-lg border' }, h('button', { type: 'button', onClick: () => setMode('user'), className: userCls }, h(Home, { className: 'w-3.5 h-3.5' }), '一般モード'), h('button', { type: 'button', onClick: () => setMode('pro'), className: proCls }, h(Wrench, { className: 'w-3.5 h-3.5' }), 'プロ(業者)'))));
  const installBanner = !isStandalone ? h('div', { className: 'bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3' }, h('div', { className: 'flex items-center gap-2.5 text-xs text-blue-950' }, h(Smartphone, { className: 'w-5 h-5 text-blue-600 shrink-0' }), h('div', null, h('p', { className: 'font-bold' }, 'スマホのホーム画面に追加（無料・アプリ化）'), h('p', { className: 'text-blue-800 mt-0.5' }, '現場やご自宅から1タップで素早く起動できます'))), h('button', { type: 'button', onClick: handleInstallClick, className: 'shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white hover:bg-blue-700' }, '追加方法')) : null;
  const catBtns = CATEGORIES.map((c) => h('button', { key: c.id, type: 'button', onClick: () => selectCategory(c.id), className: category === c.id ? (isUser ? 'py-2.5 px-2 rounded-lg text-xs sm:text-sm font-bold border-2 border-blue-600 bg-blue-50 text-blue-700 leading-tight' : 'py-2.5 px-2 rounded-lg text-xs sm:text-sm font-bold border-2 border-amber-600 bg-amber-50 text-amber-700 leading-tight') : 'py-2.5 px-2 rounded-lg text-xs sm:text-sm font-bold border border-slate-200 bg-white text-slate-700 leading-tight' }, c.label));
  const step1 = h('section', { className: 'bg-white p-5 rounded-xl border shadow-sm' }, h('h2', { className: 'text-sm font-bold text-slate-500 mb-3' }, 'STEP 1. 交換する機器を選択'), h('div', { className: 'grid grid-cols-3 gap-2' }, catBtns));
  const thumbs = previews.length ? h('div', { className: 'grid grid-cols-3 sm:grid-cols-5 gap-2' }, previews.map((src, i) => h('div', { key: src, className: 'relative aspect-square rounded-lg overflow-hidden border' }, h('img', { src, alt: '写真' + (i + 1), className: 'w-full h-full object-cover' }), h('button', { type: 'button', onClick: () => removeImage(i), className: 'absolute top-1 right-1 bg-black/60 text-white rounded-full p-1', 'aria-label': '写真を削除' }, h(X, { className: 'w-3.5 h-3.5' }))))) : null;
  const step2Head = h('div', { className: 'flex items-center justify-between' }, h('h2', { className: 'text-sm font-bold text-slate-500' }, 'STEP 2. 銘板シールと設置状況の撮影'), h('span', { className: 'text-xs text-slate-500' }, images.length + ' / 5枚'));
  const guideEl = guide ? h('p', { className: 'text-xs text-slate-600 bg-slate-50 border rounded-lg px-3 py-2' }, '撮影のコツ：' + guide) : null;
  const picker = h('label', { className: dropCls }, h(Camera, { className: 'w-7 h-7 text-slate-400 mb-1' }), h('span', { className: 'text-sm font-bold text-slate-600' }, 'タップして写真を追加（あと' + (5 - images.length) + '枚まで）'), h('input', { type: 'file', accept: 'image/*', multiple: true, onChange: onPick, className: 'hidden' }));
  const memoEl = h('textarea', { value: note, onChange: (e: any) => setNote(e.target.value), rows: 3, placeholder: ph, className: 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm' });
  const hintEl = activeHint ? h('p', { className: 'text-xs text-slate-600' }, activeHint) : null;
  const errEl = error ? h('p', { className: 'text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2' }, error) : null;
  const submitBtn = h('button', { type: 'button', onClick: () => run(false), disabled: loading, className: btnCls }, loading ? '診断中...' : 'この写真で診断する');
  const step2 = h('section', { className: 'bg-white p-5 rounded-xl border shadow-sm space-y-4' }, step2Head, guideEl, hoodBox, picker, thumbs, memoEl, hintEl, errEl, submitBtn);
  const resNode = result ? h(DiagnosisResultView as any, { result, mode, answers, setAnswers, onReDiagnose: () => run(true), loading, onCopyKarte: copyKarte, copied }) : null;
  const guideCards = GUIDES.map((g, i) => h('article', { key: i, className: 'bg-white p-4 rounded-xl border space-y-1.5' }, h('h3', { className: 'font-bold text-sm text-slate-800' }, g.title), h('p', { className: 'text-xs text-slate-600 leading-relaxed' }, g.body)));
  const guideSec = h('section', { className: 'space-y-3 pt-4' }, h('h2', { className: 'text-sm font-bold text-slate-600 px-1' }, '住宅設備の交換・機種選定お役立ちガイド（全9回）'), h('div', { className: 'space-y-3' }, guideCards));
  const categoryLinks = CATEGORY_SEO_LIST.map((item) => h('a', { key: item.slug, href: '/category/' + item.slug, className: 'px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:border-blue-500 hover:text-blue-600' }, item.name + 'のAI診断・交換ガイド'));
  const categoryLinkSec = h('section', { className: 'space-y-2.5 pt-2' }, h('h2', { className: 'text-sm font-bold text-slate-600 px-1' }, '品目別の詳しい診断・交換ポイント（全13品目）'), h('div', { className: 'flex flex-wrap gap-2' }, categoryLinks));
  const footer = h('footer', { className: 'max-w-3xl mx-auto px-4 pt-10 pb-6 text-center text-xs text-slate-500 space-y-2' }, h('div', { className: 'flex justify-center gap-4' }, h('button', { type: 'button', onClick: () => setLegalModal('terms'), className: 'underline hover:text-slate-700' }, '免責事項'), h('button', { type: 'button', onClick: () => setLegalModal('privacy'), className: 'underline hover:text-slate-700' }, 'プライバシーポリシー・広告について')), h('p', null, '© 設備博士'));
  const activePolicy = legalModal ? POLICY_TEXT[legalModal] : null;
  const modal = activePolicy ? h('div', { className: 'fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4', onClick: () => setLegalModal(null) }, h('div', { className: 'bg-white rounded-xl max-w-lg w-full p-5 space-y-3 shadow-lg', onClick: (e: any) => e.stopPropagation() }, h('div', { className: 'flex items-center justify-between border-b pb-2' }, h('h3', { className: 'font-bold text-slate-900' }, activePolicy.title), h('button', { type: 'button', onClick: () => setLegalModal(null), className: 'text-slate-400 hover:text-slate-600' }, h(X, { className: 'w-5 h-5' }))), h('div', { className: 'space-y-2 text-xs text-slate-700 leading-relaxed' }, activePolicy.body.map((line, i) => h('p', { key: i }, line))))) : null;
  const installGuideModal = installModal ? h('div', { className: 'fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4', onClick: () => setInstallModal(false) }, h('div', { className: 'bg-white rounded-xl max-w-md w-full p-5 space-y-3 shadow-lg', onClick: (e: any) => e.stopPropagation() }, h('div', { className: 'flex items-center justify-between border-b pb-2' }, h('h3', { className: 'font-bold text-slate-900' }, 'スマホのホーム画面に追加する方法'), h('button', { type: 'button', onClick: () => setInstallModal(false), className: 'text-slate-400 hover:text-slate-600' }, h(X, { className: 'w-5 h-5' }))), h('div', { className: 'space-y-3 text-xs text-slate-700 leading-relaxed' }, h('div', { className: 'bg-slate-50 p-3 rounded-lg border space-y-1' }, h('p', { className: 'font-bold text-slate-900' }, '■ iPhone（Safari）の場合'), h('p', null, '1. 画面下の共有ボタン（四角から上矢印が出ているマーク）をタップ'), h('p', null, '2. メニューを下にスクロールして「ホーム画面に追加」をタップ'), h('p', null, '3. 右上の「追加」を押すとホーム画面に設備博士のアイコンが並びます')), h('div', { className: 'bg-slate-50 p-3 rounded-lg border space-y-1' }, h('p', { className: 'font-bold text-slate-900' }, '■ Android（Chrome）の場合'), h('p', null, '1. 画面右上の「⋮（メニュー）」をタップ'), h('p', null, '2. 「ホーム画面に追加」または「アプリをインストール」をタップ'))))) : null;
  return h('div', { className: 'min-h-screen bg-slate-100 pb-12' }, header, h('main', { className: 'max-w-3xl mx-auto px-4 pt-6 space-y-6' }, installBanner, step1, step2, resNode, guideSec, categoryLinkSec), footer, modal, installGuideModal);
}
