import { useMemo, useState } from 'react';
import { Award, CheckCircle2, Lightbulb, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { computeMasteryTier } from '../data/competitionData';
import { useLanguage } from '../i18n/translations';
import { ModalPortal } from './ModalPortal';

interface RubricSimulatorModalProps {
  open: boolean;
  onClose: () => void;
}

interface PillarConfig {
  key: 'technical' | 'heritage' | 'design' | 'integrity';
  max: number;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  tipEn: string;
  tipAr: string;
}

const PILLARS: PillarConfig[] = [
  {
    key: 'technical',
    max: 35,
    titleEn: 'Technical Mastery & Coding',
    titleAr: 'الإتقان التقني والبرمجي',
    descEn: 'Clean execution, reliable functionality, and age-appropriate computing depth.',
    descAr: 'دقة التنفيذ وسلامة التشغيل والعمق التقني المناسب للمرحلة الدراسية.',
    tipEn: 'Test every slide transition, link, or code branch on a second device and record a crisp 2–3 min walkthrough for Programming.',
    tipAr: 'اختبر جميع الروابط والشرائح أو الأوامر البرمجية على جهاز آخر وسجّل فيديو شرح واضحاً (2–3 دقائق) لفئات البرمجة.',
  },
  {
    key: 'heritage',
    max: 25,
    titleEn: 'Heritage & Field Research',
    titleAr: 'البحث الميداني والأصالة التراثية',
    descEn: 'Authentic Qatari details drawn from QNL, NMoQ, QNT, or verified Qatar Digital Library archives.',
    descAr: 'تفاصيل تراثية قطرية دقيقة مستمدة من الزيارة الميدانية أو أرشيف مكتبة قطر الرقمية.',
    tipEn: 'Include at least 3 specific artefact names, architectural details, or verified qdl.qa references linked directly to your quest.',
    tipAr: 'أدرج 3 تفاصيل محددة على الأقل لقطع أثرية أو عناصر معمارية أو مراجع موثّقة من qdl.qa مرتبطة بمهمتك.',
  },
  {
    key: 'design',
    max: 25,
    titleEn: 'Design, Creativity & Usability',
    titleAr: 'الإبداع والتصميم وتجربة المستخدم',
    descEn: 'Original storytelling, clean visual hierarchy, typography legibility, and intuitive flow.',
    descAr: 'الأصالة في السرد البصري، وضوح الخطوط وتنسيق العناصر وسهولة التصفح.',
    tipEn: 'Check colour contrast, avoid crowded slides/screens, and ensure your full name, school, and quest title appear cleanly on the cover.',
    tipAr: 'تأكد من تباين الألوان وتجنب ازدحام الشاشات، وأظهر اسمك الكامل وفرع المدرسة وعنوان المهمة بوضوح على الغلاف.',
  },
  {
    key: 'integrity',
    max: 15,
    titleEn: 'Integrity, Originality & Logbook',
    titleAr: 'النزاهة وسجل التأمل والمصادر',
    descEn: 'Completed 15-mark Reflection Logbook, full bibliography with access dates, and transparent AI disclosure.',
    descAr: 'إكمال سجل التأمل (15 درجة)، توثيق قائمة المراجع بالتواريخ، والإفصاح الشفاف عن الذكاء الاصطناعي.',
    tipEn: 'Use our Responsible AI Disclosure Builder to paste a clear declaration and document two debugging or design improvements you made.',
    tipAr: 'استخدم مولّد إفصاح الذكاء الاصطناعي لإضافة إقرار واضح ووثّق تحسينين قمت بهما أثناء التصميم أو البرمجة.',
  },
];

export function RubricSimulatorModal({ open, onClose }: RubricSimulatorModalProps) {
  const { lang, t } = useLanguage();
  const [scores, setScores] = useState<Record<PillarConfig['key'], number>>({
    technical: 28,
    heritage: 20,
    design: 20,
    integrity: 12,
  });

  const total = scores.technical + scores.heritage + scores.design + scores.integrity;
  const tier = useMemo(() => computeMasteryTier(total), [total]);

  // Identify top 2 coaching areas (lowest percentage relative to pillar max)
  const coachingTips = useMemo(() => {
    return [...PILLARS]
      .sort((a, b) => scores[a.key] / a.max - scores[b.key] / b.max)
      .slice(0, 2);
  }, [scores]);

  if (!open) return null;

  const badgeToneClass =
    tier.tone === 'emerald'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : tier.tone === 'navy'
        ? 'bg-[#EEF2F7] text-[#0F1D3A] border-[#0F1D3A]/30'
        : tier.tone === 'amber'
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-rose-50 text-rose-800 border-rose-200';

  return (
    <ModalPortal onClose={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Interactive 100-Mark Score Estimator', 'حاسبة تقدير الدرجة التفاعلية (100 درجة)')}
        className="fixed inset-0 bg-[#091326]/65 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
        >
          {/* Header */}
          <div className="bg-[#0F1D3A] text-white px-6 py-5 flex items-start justify-between gap-4 shrink-0">
            <div>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#EAD7A4]">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{t('Official 35 / 25 / 25 / 15 Self-Check', 'التقييم الذاتي الرسمي 35 / 25 / 25 / 15')}</span>
              </p>
              <h2 className="font-serif text-xl sm:text-2xl font-bold mt-1">
                {t('Interactive 100-Mark Score Estimator', 'محاكي التقييم التفاعلي (100 درجة)')}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Close score estimator', 'إغلاق')}
              className="text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 space-y-5 overflow-y-auto flex-1">
            {/* Live Score & Mastery Band Summary */}
            <div className="bg-[#FAF6EC]/85 border border-[#C99A2E]/50 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#8C6508]">
                  {t('Estimated Competition Score', 'الدرجة التقديرية للمشروع')}
                </p>
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-3xl sm:text-4xl font-bold text-[#0F1D3A] tabular-nums">
                    {total}
                  </span>
                  <span className="font-mono text-sm text-slate-500">/ 100</span>
                </div>
              </div>

              <div className="flex flex-col items-end gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${badgeToneClass}`}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? tier.labelAr : tier.label}</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setScores({ technical: 28, heritage: 20, design: 20, integrity: 12 })
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-[#0F1D3A] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{t('Reset sliders', 'إعادة الضبط')}</span>
                </button>
              </div>
            </div>

            {/* Sliders for all 4 Rubric Pillars */}
            <div className="space-y-4">
              {PILLARS.map((p) => {
                const val = scores[p.key];
                const pct = Math.round((val / p.max) * 100);
                return (
                  <div
                    key={p.key}
                    className="bg-white border border-slate-200 rounded-xl p-4 space-y-2"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#0F1D3A]">
                          {lang === 'ar' ? p.titleAr : p.titleEn}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {lang === 'ar' ? p.descAr : p.descEn}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#A87B0A] tabular-nums shrink-0">
                        {val} / {p.max}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={p.max}
                      step={1}
                      value={val}
                      aria-label={lang === 'ar' ? p.titleAr : p.titleEn}
                      onChange={(e) =>
                        setScores((prev) => ({ ...prev, [p.key]: Number(e.target.value) }))
                      }
                      className="w-full accent-[#0F1D3A] cursor-pointer"
                    />
                    <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                      <span>0</span>
                      <span>{pct}%</span>
                      <span>{p.max}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Coaching Next Steps */}
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-2.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F1D3A]">
                <Lightbulb className="w-4 h-4 text-[#B8860B]" />
                <span>
                  {total >= 90
                    ? t('Exemplary Band Achieved — Final Polish Tips', 'بلغت مستوى التميز — نصائح اللمسات الأخيرة')
                    : t('Top Next-Step Coaching Tips to Boost Your Score', 'أهم خطوتين لرفع درجتك نحو التميز')}
                </span>
              </p>
              <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
                {coachingTips.map((pillar) => (
                  <li key={pillar.key} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#A87B0A] shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-[#0F1D3A]">
                        {lang === 'ar' ? pillar.titleAr : pillar.titleEn}:
                      </strong>{' '}
                      {lang === 'ar' ? pillar.tipAr : pillar.tipEn}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="px-6 py-3.5 border-t border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-3 shrink-0">
            <p className="text-[11px] text-slate-500">
              {t(
                'Self-assessment estimator only — official marks are awarded by cross-campus Newton judges.',
                'أداة تقدير ذاتي فقط — الدرجات الرسمية تُعتمد من لجنة التحكيم المتبادل في مدارس نيوتن.',
              )}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] shrink-0 cursor-pointer"
            >
              {t('Done', 'تم')}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
