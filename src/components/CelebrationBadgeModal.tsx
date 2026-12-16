import { useEffect, useRef, useState } from 'react';
import { Award, Download, ShieldCheck, Sparkles, X } from 'lucide-react';
import { LANDMARKS, NEWTON_SCHOOLS, type CategoryName, type WitnessCode } from '../data/competitionData';
import { LOGO_MARK, SCHOOL_LOGO_NIS } from '../lib/brandAssets';
import { useLanguage } from '../i18n/translations';
import { useToast } from './Toast';
import { ModalPortal } from './ModalPortal';

interface CelebrationBadgeModalProps {
  open: boolean;
  onClose: () => void;
}

const TRACKS: Array<{ id: CategoryName; en: string; ar: string }> = [
  { id: 'Graphic Design', en: 'Graphic Design Track', ar: 'مسار التصميم الجرافيكي' },
  { id: 'Presentation', en: 'Presentation Track', ar: 'مسار العروض التقديمية' },
  { id: 'Programming', en: 'Programming Track', ar: 'مسار البرمجة' },
];

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function CelebrationBadgeModal({ open, onClose }: CelebrationBadgeModalProps) {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [campusCode, setCampusCode] = useState('NISWB');
  const [witnessCode, setWitnessCode] = useState<WitnessCode>('NMoQ');
  const [track, setTrack] = useState<CategoryName>('Programming');
  const [badgeLang, setBadgeLang] = useState<'en' | 'ar'>(lang);

  useEffect(() => {
    setBadgeLang(lang);
  }, [lang]);

  useEffect(() => {
    if (!open) return;
    let active = true;

    const drawBadge = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const SIZE = 1080;
      canvas.width = SIZE;
      canvas.height = SIZE;

      const [markImg, nisImg] = await Promise.all([
        loadImage(LOGO_MARK),
        loadImage(SCHOOL_LOGO_NIS),
      ]);
      if (!active) return;

      const isAr = badgeLang === 'ar';
      const school = NEWTON_SCHOOLS.find((s) => s.code === campusCode) ?? NEWTON_SCHOOLS[0];
      const landmark = LANDMARKS.find((l) => l.code === witnessCode) ?? LANDMARKS[0];
      const trackMeta = TRACKS.find((tr) => tr.id === track) ?? TRACKS[0];

      // 1. Deep Heritage Navy radial backdrop
      const grad = ctx.createRadialGradient(SIZE * 0.5, SIZE * 0.35, 40, SIZE * 0.5, SIZE * 0.5, SIZE * 0.78);
      grad.addColorStop(0, '#172A52');
      grad.addColorStop(0.65, '#0F1D3A');
      grad.addColorStop(1, '#091326');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, SIZE, SIZE);

      // 2. Subtle Qatari diamond lattice watermark
      ctx.save();
      ctx.strokeStyle = 'rgba(201, 154, 46, 0.08)';
      ctx.lineWidth = 1.5;
      for (let x = 0; x <= SIZE; x += 90) {
        for (let y = 0; y <= SIZE; y += 90) {
          ctx.beginPath();
          ctx.moveTo(x, y - 24);
          ctx.lineTo(x + 24, y);
          ctx.lineTo(x, y + 24);
          ctx.lineTo(x - 24, y);
          ctx.closePath();
          ctx.stroke();
        }
      }
      ctx.restore();

      // 3. Double heritage gold ornamental frame
      ctx.strokeStyle = '#C99A2E';
      ctx.lineWidth = 6;
      ctx.strokeRect(34, 34, SIZE - 68, SIZE - 68);
      ctx.strokeStyle = 'rgba(234, 215, 164, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(52, 52, SIZE - 104, SIZE - 104);

      // 4. Archival ivory central crest medallion
      const cardX = 96;
      const cardY = 96;
      const cardW = SIZE - 192;
      const cardH = SIZE - 192;

      ctx.fillStyle = '#FDFBF7';
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 28);
      ctx.fill();
      ctx.strokeStyle = '#C99A2E';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Top Navy Ribbon inside card
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, 138, [28, 28, 0, 0]);
      ctx.fillStyle = '#0F1D3A';
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#C99A2E';
      ctx.fillRect(cardX, cardY + 138, cardW, 5);

      ctx.textAlign = 'center';
      ctx.direction = isAr ? 'rtl' : 'ltr';

      // Ribbon Title
      ctx.fillStyle = '#EAD7A4';
      ctx.font = isAr
        ? '600 22px "IBM Plex Sans Arabic", sans-serif'
        : '600 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        isAr
          ? 'المسابقة السنوية الخامسة للحوسبة · مدارس نيوتن'
          : 'THE 5TH ANNUAL NEWTON GROUP COMPUTING COMPETITION',
        SIZE / 2,
        cardY + 58,
      );

      ctx.fillStyle = '#FFFFFF';
      ctx.font = isAr
        ? '700 34px "IBM Plex Sans Arabic", serif'
        : '700 34px "Playfair Display", Georgia, serif';
      ctx.fillText(
        isAr ? 'الشهود — رحلة رقمية في رحاب التراث' : 'The Witnesses — Digital Heritage',
        SIZE / 2,
        cardY + 108,
      );

      // Emblem Circle
      const cx = SIZE / 2;
      const cy = cardY + 286;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 114, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#C99A2E';
      ctx.stroke();
      if (markImg) {
        const aspect = markImg.width / Math.max(1, markImg.height);
        const target = 166;
        const dw = aspect >= 1 ? target : target * aspect;
        const dh = aspect >= 1 ? target / aspect : target;
        ctx.drawImage(markImg, cx - dw / 2, cy - dh / 2, dw, dh);
      }
      ctx.restore();

      // Official Witness Pill
      const pillW = 430;
      const pillH = 48;
      ctx.fillStyle = '#0F1D3A';
      ctx.beginPath();
      ctx.roundRect(cx - pillW / 2, cy + 134, pillW, pillH, 24);
      ctx.fill();
      ctx.fillStyle = '#EAD7A4';
      ctx.font = isAr
        ? '700 22px "IBM Plex Sans Arabic", sans-serif'
        : '700 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        isAr ? 'شاهد رسمي · مؤرخ رقمي معتمد 2027' : 'OFFICIAL WITNESS · DIGITAL ARCHIVIST 2027',
        cx,
        cy + 165,
      );

      // Student First Name / Celebratory Heading (Privacy-safe: zero email/phone/serial)
      const shownName =
        displayName.trim() ||
        (isAr ? 'مبدع مدارس نيوتن' : 'Newton Student Innovator');
      ctx.fillStyle = '#0F1D3A';
      ctx.font = isAr
        ? '700 50px "IBM Plex Sans Arabic", serif'
        : '700 50px "Playfair Display", Georgia, serif';
      ctx.fillText(shownName.slice(0, 32), cx, cy + 252);

      // Gold hairline divider
      ctx.fillStyle = '#C99A2E';
      ctx.fillRect(cx - 90, cy + 276, 180, 3);

      // School Name
      ctx.fillStyle = '#1E293B';
      ctx.font = isAr
        ? '600 26px "IBM Plex Sans Arabic", sans-serif'
        : '600 25px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(isAr ? school.nameAr : school.name, cx, cy + 324);

      // Track & Witness Cultural Pill Row
      ctx.fillStyle = '#8C6508';
      ctx.font = isAr
        ? '600 23px "IBM Plex Sans Arabic", sans-serif'
        : '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        `${isAr ? trackMeta.ar : trackMeta.en}  ·  ${isAr ? landmark.nameAr : landmark.name}`,
        cx,
        cy + 368,
      );

      // Footer strip inside ivory card with Host Crest
      const footerY = cardY + cardH - 118;
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cardX + 48, footerY);
      ctx.lineTo(cardX + cardW - 48, footerY);
      ctx.stroke();

      if (nisImg) {
        ctx.drawImage(nisImg, cardX + 64, footerY + 22, 72, 72);
      }

      ctx.textAlign = isAr ? 'right' : 'left';
      const textX = isAr ? cardX + cardW - 64 : cardX + 154;
      ctx.fillStyle = '#0F1D3A';
      ctx.font = isAr
        ? '700 21px "IBM Plex Sans Arabic", sans-serif'
        : '700 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        isAr
          ? 'باستضافة مدرسة نيوتن الدولية — الخليج الغربي'
          : 'Hosted by Newton International School West Bay',
        textX,
        footerY + 52,
      );
      ctx.fillStyle = '#64748B';
      ctx.font = isAr
        ? '500 18px "IBM Plex Sans Arabic", sans-serif'
        : '500 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        isAr
          ? 'الدوحة، قطر · الحفل الختامي 29 أبريل 2027 (أكاديمية نيوتن لوسيل)'
          : 'Doha, Qatar · Grand Finale 29 April 2027 (NIA Lusail)',
        textX,
        footerY + 84,
      );
    };

    void drawBadge();
    return () => {
      active = false;
    };
  }, [open, displayName, campusCode, witnessCode, track, badgeLang]);

  if (!open) return null;

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `Official_Witness_Badge_2027_${campusCode}_${badgeLang.toUpperCase()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast(
      t('1080×1080 Celebration Badge downloaded — ready to share with family!', 'تم تحميل شارة الاحتفال (1080×1080) — جاهزة للمشاركة مع الأسرة!'),
      'success',
    );
  };

  return (
    <ModalPortal onClose={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Official Witness Celebration Badge Generator', 'مولّد شارة الشاهد الرسمية للمشاركة')}
        className="fixed inset-0 bg-[#091326]/70 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
        >
          <div className="bg-[#0F1D3A] text-white px-6 py-4 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-2.5">
              <Award className="w-5 h-5 text-[#EAD7A4] shrink-0" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EAD7A4]">
                  {t('Privacy-Safe Social & Family Keepsake · 1080×1080 PNG', 'شارة تذكارية آمنة للخصوصية · صورة 1080×1080')}
                </p>
                <h2 className="font-serif text-lg sm:text-xl font-bold">
                  {t('Shareable “Official Witness” Celebration Badge', 'شارة الاحتفال «الشاهد الرسمي» القابلة للمشاركة')}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Close badge generator', 'إغلاق')}
              className="text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 overflow-y-auto flex-1 items-start">
            {/* Controls */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  {t(
                    '100% Privacy-Safe: Rendered locally in your browser with zero email, phone number, or Witness ID serial printed on the badge.',
                    'آمنة 100% للخصوصية: تُنشأ محلياً في متصفحك دون طباعة أي بريد إلكتروني أو رقم هاتف أو رقم تسلسلي.',
                  )}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Badge Language', 'لغة الشارة')}
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F7FB] border border-slate-200 rounded-lg text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setBadgeLang('en')}
                    className={`py-1.5 rounded-md cursor-pointer ${
                      badgeLang === 'en' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setBadgeLang('ar')}
                    className={`py-1.5 rounded-md cursor-pointer ${
                      badgeLang === 'ar' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600'
                    }`}
                  >
                    العربية
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('First Name / Celebratory Label (Optional)', 'الاسم الأول أو اللقب التذكاري (اختياري)')}
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t('e.g. Maryam · Year 5', 'مثال: مريم · الصف الخامس')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Newton Campus', 'فرع مدرسة نيوتن')}
                </label>
                <select
                  value={campusCode}
                  onChange={(e) => setCampusCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {NEWTON_SCHOOLS.map((s) => (
                    <option key={s.code} value={s.code}>
                      {badgeLang === 'ar' ? s.nameAr : s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                    {t('Track', 'المسار')}
                  </label>
                  <select
                    value={track}
                    onChange={(e) => setTrack(e.target.value as CategoryName)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {TRACKS.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {badgeLang === 'ar' ? tr.ar : tr.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                    {t('Cultural Witness', 'المعلم الثقافي')}
                  </label>
                  <select
                    value={witnessCode}
                    onChange={(e) => setWitnessCode(e.target.value as WitnessCode)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {LANDMARKS.map((lm) => (
                      <option key={lm.code} value={lm.code}>
                        {lm.code} — {badgeLang === 'ar' ? lm.nameAr : lm.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDownloadPng}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-xs font-semibold text-white bg-[#0F1D3A] rounded-xl hover:bg-[#172A52] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#EAD7A4]" />
                <span>{t('Download 1080×1080 PNG Badge', 'تحميل الشارة بجودة عالية (PNG 1080×1080)')}</span>
              </button>
            </div>

            {/* Live Canvas Preview */}
            <div className="lg:col-span-7 flex flex-col items-center gap-2">
              <div className="w-full max-w-[430px] aspect-square rounded-xl overflow-hidden border border-slate-200 shadow-md bg-[#0F1D3A]">
                <canvas
                  ref={canvasRef}
                  className="w-full h-full block"
                  aria-label={t('Live preview of Official Witness Celebration Badge', 'معاينة حية لشارة الشاهد الرسمي')}
                />
              </div>
              <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <Sparkles className="w-3.5 h-3.5 text-[#A87B0A]" />
                <span>{t('Square 1:1 format — ideal for WhatsApp family groups & Instagram.', 'مقاس مربع 1:1 مثالي لمجموعات العائلة وواتساب وإنستغرام.')}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
