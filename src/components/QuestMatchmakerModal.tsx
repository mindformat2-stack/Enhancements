import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Code2,
  Compass,
  Landmark,
  Palette,
  Presentation,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  LANDMARKS,
  QUESTS,
  type CategoryName,
  type KeyStage,
  type QuestItem,
  type WitnessCode,
} from '../data/competitionData';
import { getLocalizedQuest } from '../data/questTranslationsAr';
import { useLanguage } from '../i18n/translations';
import { ModalPortal } from './ModalPortal';

interface QuestMatchmakerModalProps {
  open: boolean;
  onClose: () => void;
  onSelectQuest?: (quest: QuestItem) => void;
  onExploreTrack?: (ks: KeyStage, skill: CategoryName, landmark?: WitnessCode) => void;
}

const YEARS: Array<{ year: number; ks: KeyStage; en: string; ar: string }> = [
  { year: 1, ks: 'KS1', en: 'Year 1', ar: 'الصف 1' },
  { year: 2, ks: 'KS1', en: 'Year 2', ar: 'الصف 2' },
  { year: 3, ks: 'KS2', en: 'Year 3', ar: 'الصف 3' },
  { year: 4, ks: 'KS2', en: 'Year 4', ar: 'الصف 4' },
  { year: 5, ks: 'KS2', en: 'Year 5', ar: 'الصف 5' },
  { year: 6, ks: 'KS2', en: 'Year 6', ar: 'الصف 6' },
  { year: 7, ks: 'KS3', en: 'Year 7', ar: 'الصف 7' },
  { year: 8, ks: 'KS3', en: 'Year 8', ar: 'الصف 8' },
  { year: 9, ks: 'KS3', en: 'Year 9', ar: 'الصف 9' },
  { year: 10, ks: 'KS4', en: 'Year 10', ar: 'الصف 10' },
  { year: 11, ks: 'KS4', en: 'Year 11', ar: 'الصف 11' },
];

function TrackIcon({ skill }: { skill: CategoryName }) {
  if (skill === 'Graphic Design') return <Palette className="w-5 h-5 text-[#A87B0A]" />;
  if (skill === 'Presentation') return <Presentation className="w-5 h-5 text-[#A87B0A]" />;
  return <Code2 className="w-5 h-5 text-[#A87B0A]" />;
}

export function QuestMatchmakerModal({
  open,
  onClose,
  onSelectQuest,
  onExploreTrack,
}: QuestMatchmakerModalProps) {
  const { lang, t } = useLanguage();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedYear, setSelectedYear] = useState<number>(4);
  const [selectedSkill, setSelectedSkill] = useState<CategoryName | null>(null);
  const [selectedWitness, setSelectedWitness] = useState<WitnessCode | null>(null);

  const yearMeta = YEARS.find((y) => y.year === selectedYear) ?? YEARS[3];
  const eligibleCategories = useMemo(
    () => CATEGORIES.filter((c) => c.ks === yearMeta.ks),
    [yearMeta.ks],
  );

  const effectiveSkill: CategoryName =
    selectedSkill && eligibleCategories.some((c) => c.name === selectedSkill)
      ? selectedSkill
      : eligibleCategories[0].name;

  const matchedQuests = useMemo(() => {
    if (!selectedWitness) return [];
    return QUESTS.filter(
      (q) => q.ks === yearMeta.ks && q.catName === effectiveSkill && q.witness === selectedWitness,
    ).slice(0, 2);
  }, [yearMeta.ks, effectiveSkill, selectedWitness]);

  if (!open) return null;

  const reset = () => {
    setStep(1);
    setSelectedSkill(null);
    setSelectedWitness(null);
  };

  return (
    <ModalPortal onClose={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('60-Second Quest Matchmaker', 'مكتشف المهمة المثالية في 60 ثانية')}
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
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t('60-Second Quest Matchmaker', 'مكتشف المهمة المثالية (60 ثانية)')}</span>
              </p>
              <h2 className="font-serif text-xl sm:text-2xl font-bold mt-1">
                {t('Find Your Top 2 Matched Heritage Quests', 'اعثر على أفضل مهمتين تراثيتين لك')}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Close matchmaker', 'إغلاق')}
              className="text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 3-Step Indicator */}
          <div className="grid grid-cols-3 border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold shrink-0">
            {[
              { n: 1 as const, label: t('1. Year Group', '1. الصف الدراسي') },
              { n: 2 as const, label: t('2. Skill Track', '2. المسار المهاري') },
              { n: 3 as const, label: t('3. Cultural Witness', '3. المعلم الثقافي') },
            ].map((s) => (
              <button
                key={s.n}
                type="button"
                onClick={() => {
                  if (s.n === 1) setStep(1);
                  else if (s.n === 2) setStep(2);
                  else if (s.n === 3 && (selectedSkill || step >= 2)) setStep(3);
                }}
                className={`py-3 px-2 text-center border-b-2 transition-colors cursor-pointer ${
                  step === s.n
                    ? 'border-[#B8860B] text-[#0F1D3A] bg-white'
                    : step > s.n
                      ? 'border-emerald-600 text-emerald-800'
                      : 'border-transparent text-slate-500'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* Body */}
          <div className="p-6 space-y-5 overflow-y-auto flex-1">
            {step === 1 && (
              <div className="space-y-4">
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                    {t('Step 1: Which Year Group are you in?', 'الخطوة 1: في أي صف دراسي أنت؟')}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    {t(
                      'Students compete strictly within their enrolled Key Stage (KS1–KS4).',
                      'يتنافس كل طالب حصراً ضمن مرحلته الدراسية المسجل بها لضمان تكافؤ الفرص.',
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {YEARS.map((y) => {
                    const active = y.year === selectedYear;
                    return (
                      <button
                        key={y.year}
                        type="button"
                        onClick={() => {
                          setSelectedYear(y.year);
                          setSelectedSkill(null);
                          setSelectedWitness(null);
                        }}
                        className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                          active
                            ? 'bg-[#0F1D3A] text-white border-[#0F1D3A] shadow-sm'
                            : 'bg-white text-[#0F1D3A] border-slate-200 hover:border-[#C99A2E]'
                        }`}
                      >
                        <p className="text-sm font-bold">{lang === 'ar' ? y.ar : y.en}</p>
                        <p
                          className={`text-[11px] font-mono mt-0.5 ${
                            active ? 'text-[#EAD7A4]' : 'text-slate-500'
                          }`}
                        >
                          {y.ks}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="bg-[#FAF6EC] border border-[#C99A2E]/40 rounded-xl p-3.5 text-xs text-slate-700 flex items-center justify-between gap-2">
                  <span>
                    {t(
                      `${yearMeta.en} (${yearMeta.ks}) unlocks ${eligibleCategories.length} eligible competition tracks.`,
                      `${yearMeta.ar} (${yearMeta.ks}) يتيح لك ${eligibleCategories.length} مسارات تنافسية معتمدة.`,
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSkill(eligibleCategories[0].name);
                      setStep(2);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] shrink-0 cursor-pointer"
                  >
                    <span>{t('Next: Pick Track', 'التالي: اختر المسار')}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                    {t(
                      `Step 2: Choose Your Preferred Track (${yearMeta.ks})`,
                      `الخطوة 2: اختر مسارك المهاري المفضل (${yearMeta.ks})`,
                    )}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    {t(
                      'All tracks are 100% software-agnostic — use the tools you enjoy most.',
                      'جميع المسارات مفتوحة لجميع البرامج — استخدم الأدوات التي تتقنها وتحبها.',
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {eligibleCategories.map((cat) => {
                    const active = effectiveSkill === cat.name;
                    return (
                      <button
                        key={cat.num}
                        type="button"
                        onClick={() => {
                          setSelectedSkill(cat.name);
                          setStep(3);
                        }}
                        className={`p-4 rounded-xl border text-start transition-all cursor-pointer space-y-2 ${
                          active
                            ? 'bg-[#FAF6EC] border-[#B8860B] ring-2 ring-[#C99A2E]/30'
                            : 'bg-white border-slate-200 hover:border-[#0F1D3A]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <TrackIcon skill={cat.name} />
                          <span className="font-mono text-[11px] font-semibold text-[#8C6508]">
                            {t(`Category ${cat.num}`, `الفئة ${cat.num}`)}
                          </span>
                        </div>
                        <p className="font-serif text-base font-bold text-[#0F1D3A]">
                          {lang === 'ar' ? cat.nameAr : cat.name}
                        </p>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {cat.name === 'Graphic Design'
                            ? t('Posters, seals, wayfinding maps & exhibition identity.', 'ملصقات، أختام رقمية، خرائط إرشادية وهوية بصرية.')
                            : cat.name === 'Presentation'
                              ? t('Interactive slide stories, virtual tours & heritage briefs.', 'قصص تفاعلية، جولات افتراضية ودراسات تراثية.')
                              : t('Games, simulations, apps & database prototypes (+ 2–3 min video).', 'ألعاب، محاكاة، تطبيقات وقواعد بيانات (+ فيديو 2–3 دقائق).')}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                    <span>{t('Back to Year Group', 'العودة للصف الدراسي')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                  >
                    <span>{t('Next: Pick Witness', 'التالي: اختر المعلم')}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                    {t('Step 3: Pick Your Cultural Witness Landmark', 'الخطوة 3: اختر المعلم الثقافي القطري')}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    {t(
                      'Select one landmark to reveal your Top 2 recommended official quests.',
                      'اختر أحد المعالم الثلاثة لتظهر لك أفضل مهمتين رسميتين مناسبتين لك.',
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {LANDMARKS.map((lm) => {
                    const active = selectedWitness === lm.code;
                    return (
                      <button
                        key={lm.code}
                        type="button"
                        onClick={() => setSelectedWitness(lm.code)}
                        className={`p-3.5 rounded-xl border text-start transition-all cursor-pointer space-y-1.5 ${
                          active
                            ? 'bg-[#0F1D3A] text-white border-[#0F1D3A] shadow-sm'
                            : 'bg-white text-[#0F1D3A] border-slate-200 hover:border-[#C99A2E]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono text-xs font-bold ${
                              active ? 'text-[#EAD7A4]' : 'text-[#8C6508]'
                            }`}
                          >
                            {lm.code}
                          </span>
                          <Landmark className={`w-4 h-4 ${active ? 'text-[#EAD7A4]' : 'text-slate-400'}`} />
                        </div>
                        <p className="font-serif text-sm font-bold leading-snug">
                          {lang === 'ar' ? lm.nameAr : lm.name}
                        </p>
                        <p className={`text-[11px] leading-snug ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                          {lang === 'ar' ? lm.subtitleAr : lm.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {matchedQuests.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-slate-200">
                    <div className="flex items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>
                          {t(
                            `Top ${matchedQuests.length} Recommended Quests for You`,
                            `أفضل مهمتين مرشحتين لك`,
                          )}
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={reset}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#0F1D3A] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t('Start Over', 'إعادة')}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {matchedQuests.map((q) => {
                        const loc = getLocalizedQuest(q, lang);
                        return (
                          <div
                            key={q.id}
                            className="bg-[#FAF6EC]/85 border border-[#C99A2E]/55 rounded-xl p-4 flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-mono font-bold text-[#8C6508]">{q.id}</span>
                                <span className="text-slate-600">
                                  {t(`Cat ${q.catNum}`, `الفئة ${q.catNum}`)} · {q.ks}
                                </span>
                              </div>
                              <h4 className="font-serif text-base font-bold text-[#0F1D3A] leading-snug">
                                {loc.title}
                              </h4>
                              <p className="text-xs text-slate-600 leading-relaxed">{loc.brief}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (onSelectQuest) {
                                  onSelectQuest(q);
                                } else if (onExploreTrack) {
                                  onExploreTrack(q.ks, q.catName, q.witness);
                                }
                                onClose();
                              }}
                              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                            >
                              <Compass className="w-3.5 h-3.5 text-[#EAD7A4]" />
                              <span>{t('Open This Quest', 'فتح هذه المهمة')}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                    <span>{t('Back to Tracks', 'العودة للمسارات')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="text-xs font-semibold text-slate-500 hover:text-[#0F1D3A] cursor-pointer"
                  >
                    {t('Close', 'إغلاق')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
