import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronRight,
  Code2,
  Copy,
  FileCode2,
  Palette,
  Presentation,
  Printer,
  RotateCcw,
  Save,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { addDoc, collection, getDocs, limit, query, serverTimestamp, where } from 'firebase/firestore';
import {
  CATEGORIES,
  LANDMARKS,
  NEWTON_SCHOOLS,
  QUESTS,
  getQuestRoadmap,
  type CategoryName,
  type KeyStage,
  type QuestItem,
  type WitnessCode,
} from '../data/competitionData';
import { getLocalizedQuest, getQuestArabic } from '../data/questTranslationsAr';
import { useLanguage } from '../i18n/translations';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from './Toast';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { COMPETITION_VISUALS } from '../lib/brandAssets';
import { buildShareUrl } from '../lib/shareLinks';
import { EditorialImage } from './EditorialImage';
import { ModalPortal } from './ModalPortal';
import { QuestMatchmakerModal } from './QuestMatchmakerModal';
import { RubricSimulatorModal } from './RubricSimulatorModal';
import { AiDisclosureModal } from './AiDisclosureBuilder';
import type { LogbookRecord, PortalView } from '../types/portal';

interface QuestExplorerProps {
  initialLandmark?: WitnessCode | 'ALL';
  initialKeyStage?: KeyStage | 'ALL';
  initialSkill?: CategoryName | 'ALL';
  initialQuestId?: string | null;
  onFilterStateChange?: (state: {
    ks: KeyStage | 'ALL';
    skill: CategoryName | 'ALL';
    landmark: WitnessCode | 'ALL';
    questId: string | null;
  }) => void;
  onNavigate?: (view: PortalView) => void;
}

interface SkillCategoryMeta {
  name: CategoryName;
  nameAr: string;
  index: string;
  stagesNote: string;
  stagesNoteAr: string;
  desc: string;
  descAr: string;
}

const SKILL_CATEGORIES: SkillCategoryMeta[] = [
  {
    name: 'Graphic Design',
    nameAr: 'التصميم الجرافيكي',
    index: '01',
    stagesNote: 'KS1 & KS2 (Years 1–6)',
    stagesNoteAr: 'المرحلتان 1 و2 (الصفوف 1–6)',
    desc: 'Digital seals, exhibition posters, wayfinding maps, and visual heritage identity.',
    descAr: 'الأختام الرقمية، ملصقات المعارض، الخرائط الإرشادية والهوية البصرية التراثية.',
  },
  {
    name: 'Presentation',
    nameAr: 'العروض التقديمية',
    index: '02',
    stagesNote: 'KS1 – KS4 (Years 1–11)',
    stagesNoteAr: 'المراحل 1–4 (الصفوف 1–11)',
    desc: 'Narrated stories, interactive gallery tours, UX briefs, and executive heritage strategies.',
    descAr: 'القصص التفاعلية، الجولات الافتراضية، الدراسات التحليلية والخطط الاستراتيجية.',
  },
  {
    name: 'Programming',
    nameAr: 'البرمجة',
    index: '03',
    stagesNote: 'KS2 – KS4 (Years 3–11)',
    stagesNoteAr: 'المراحل 2–4 (الصفوف 3–11)',
    desc: 'Block-based simulations, interactive web guides, box-office prototypes, and database consoles.',
    descAr: 'المحاكاة البرمجية، الأدلة التفاعلية، تطبيقات التذاكر وقواعد البيانات.',
  },
];

const WITNESS_ORDER: WitnessCode[] = ['QNL', 'NMoQ', 'QNT'];

const KS_LABELS: Record<KeyStage, { en: string; ar: string }> = {
  KS1: { en: 'KS1 · Years 1–2', ar: 'المرحلة 1 · الصفوف 1–2' },
  KS2: { en: 'KS2 · Years 3–6', ar: 'المرحلة 2 · الصفوف 3–6' },
  KS3: { en: 'KS3 · Years 7–9', ar: 'المرحلة 3 · الصفوف 7–9' },
  KS4: { en: 'KS4 · Years 10–11', ar: 'المرحلة 4 · الصفوف 10–11' },
};

const SKILL_IMAGES: Record<CategoryName, string> = {
  'Graphic Design': COMPETITION_VISUALS.trackGraphicDesign,
  Presentation: COMPETITION_VISUALS.trackPresentation,
  Programming: COMPETITION_VISUALS.trackProgramming,
};

function SkillIcon({ skill, className = 'w-4 h-4' }: { skill: CategoryName; className?: string }) {
  if (skill === 'Graphic Design') return <Palette className={className} />;
  if (skill === 'Presentation') return <Presentation className={className} />;
  return <Code2 className={className} />;
}

export function QuestExplorer({
  initialLandmark = 'ALL',
  initialKeyStage = 'ALL',
  initialSkill = 'ALL',
  initialQuestId = null,
  onFilterStateChange,
  onNavigate,
}: QuestExplorerProps) {
  const { lang, t } = useLanguage();
  const { user, authReady, signInWithGoogle } = useAuth();
  const { showToast } = useToast();

  const [ksFilter, setKsFilter] = useState<KeyStage | 'ALL'>(initialKeyStage);
  const [skillFilter, setSkillFilter] = useState<CategoryName | 'ALL'>(initialSkill);
  const [landmarkFilter, setLandmarkFilter] = useState<WitnessCode | 'ALL'>(initialLandmark);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedQuest, setSelectedQuest] = useState<QuestItem | null>(() =>
    initialQuestId ? QUESTS.find((q) => q.id === initialQuestId) ?? null : null,
  );
  const [copiedShareKey, setCopiedShareKey] = useState<string | null>(null);
  const [activeTier, setActiveTier] = useState<'starter' | 'standard' | 'challenge'>('standard');
  const [completedSteps, setCompletedSteps] = useState<Record<string, number[]>>({});

  // Toolkit modals
  const [showLogbookModal, setShowLogbookModal] = useState(false);
  const [showNamerModal, setShowNamerModal] = useState(false);
  const [showMatchmakerModal, setShowMatchmakerModal] = useState(false);
  const [showRubricModal, setShowRubricModal] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);

  // Reflection Logbook state
  const [lbPupil, setLbPupil] = useState('');
  const [lbCampus, setLbCampus] = useState('NISWB');
  const [lbQuestId, setLbQuestId] = useState(QUESTS[0].id);
  const [lbObservations, setLbObservations] = useState('');
  const [lbReflection, setLbReflection] = useState('');
  const [lbBibliography, setLbBibliography] = useState('');
  const [savingLogbook, setSavingLogbook] = useState(false);
  const [savedLogbooks, setSavedLogbooks] = useState<LogbookRecord[]>([]);

  // File Name Generator state
  const [fnCampus, setFnCampus] = useState('NISWB');
  const [fnQuestId, setFnQuestId] = useState(QUESTS[0].id);
  const [fnPupil, setFnPupil] = useState('');
  const [fnExt, setFnExt] = useState('.pdf');
  const [copiedFn, setCopiedFn] = useState(false);

  useEffect(() => {
    setLandmarkFilter(initialLandmark);
  }, [initialLandmark]);

  useEffect(() => {
    setKsFilter(initialKeyStage);
  }, [initialKeyStage]);

  useEffect(() => {
    setSkillFilter(initialSkill);
  }, [initialSkill]);

  useEffect(() => {
    if (!initialQuestId) return;
    const match = QUESTS.find((q) => q.id === initialQuestId);
    if (match) setSelectedQuest(match);
  }, [initialQuestId]);

  useEffect(() => {
    onFilterStateChange?.({
      ks: ksFilter,
      skill: skillFilter,
      landmark: landmarkFilter,
      questId: selectedQuest?.id ?? null,
    });
  }, [ksFilter, skillFilter, landmarkFilter, selectedQuest, onFilterStateChange]);

  const handleCopyShareLink = async (questOverride?: QuestItem) => {
    const shareKey = questOverride ? questOverride.id : 'filtered';
    const url = buildShareUrl({
      view: 'quests',
      ks: questOverride ? questOverride.ks : ksFilter,
      skill: questOverride ? questOverride.catName : skillFilter,
      landmark: questOverride ? questOverride.witness : landmarkFilter,
      quest: questOverride?.id,
    });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShareKey(shareKey);
      showToast(
        questOverride
          ? t(
              `Direct link to ${questOverride.id} copied — ready for Google Classroom or email.`,
              `تم نسخ الرابط المباشر للمهمة ${questOverride.id} — جاهز للمشاركة.`,
            )
          : t(
              'Direct link to this filtered quest view copied — ready for Google Classroom or email.',
              'تم نسخ الرابط المباشر لهذا العرض — جاهز للمشاركة في الصفوف أو البريد.',
            ),
        'success',
      );
      window.setTimeout(() => setCopiedShareKey(null), 2000);
    } catch {
      showToast(t('Unable to copy link automatically.', 'تعذر نسخ الرابط تلقائياً.'), 'info');
    }
  };

  useEffect(() => {
    if (!authReady || !user || !showLogbookModal) return;
    const loadMyLogbooks = async () => {
      try {
        const q = query(
          collection(db, 'logbooks'),
          where('ownerUid', '==', user.uid),
          limit(20),
        );
        const snap = await getDocs(q);
        setSavedLogbooks(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LogbookRecord, 'id'>) })),
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'logbooks');
      }
    };
    void loadMyLogbooks();
  }, [authReady, user, showLogbookModal]);

  // Count quests available per skill under the currently active Key Stage + Witness + Search filters
  const skillCountsInCurrentScope = useMemo(() => {
    const qRaw = searchQuery.trim();
    const qLower = qRaw.toLowerCase();
    const counts: Record<CategoryName, number> = {
      'Graphic Design': 0,
      Presentation: 0,
      Programming: 0,
    };
    for (const item of QUESTS) {
      if (ksFilter !== 'ALL' && item.ks !== ksFilter) continue;
      if (landmarkFilter !== 'ALL' && item.witness !== landmarkFilter) continue;
      if (qLower) {
        const lm = LANDMARKS.find((l) => l.code === item.witness);
        const tr = getQuestArabic(item.id);
        const sk = SKILL_CATEGORIES.find((s) => s.name === item.catName);
        const hay = `${item.id} ${item.title} ${item.brief} ${item.catName} ${item.witness} ${item.ks} ${lm?.name ?? ''} ${lm?.nameAr ?? ''} ${sk?.nameAr ?? ''} ${tr?.titleAr ?? ''} ${tr?.briefAr ?? ''}`.toLowerCase();
        if (!hay.includes(qLower)) continue;
      }
      counts[item.catName] += 1;
    }
    return counts;
  }, [ksFilter, landmarkFilter, searchQuery]);

  const filteredQuests = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return QUESTS.filter((item) => {
      if (ksFilter !== 'ALL' && item.ks !== ksFilter) return false;
      if (skillFilter !== 'ALL' && item.catName !== skillFilter) return false;
      if (landmarkFilter !== 'ALL' && item.witness !== landmarkFilter) return false;
      if (qLower) {
        const lm = LANDMARKS.find((l) => l.code === item.witness);
        const tr = getQuestArabic(item.id);
        const sk = SKILL_CATEGORIES.find((s) => s.name === item.catName);
        const hay = `${item.id} ${item.title} ${item.brief} ${item.catName} ${item.witness} ${item.ks} ${lm?.name ?? ''} ${lm?.nameAr ?? ''} ${sk?.nameAr ?? ''} ${tr?.titleAr ?? ''} ${tr?.briefAr ?? ''}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
  }, [ksFilter, skillFilter, landmarkFilter, searchQuery]);

  // Structured hierarchy: Skill Category -> Cultural Witness Subcategory -> Quests
  const groupedSections = useMemo(() => {
    return SKILL_CATEGORIES.map((skillMeta) => {
      const skillQuests = filteredQuests.filter((q) => q.catName === skillMeta.name);
      const witnessGroups = WITNESS_ORDER.map((witnessCode) => {
        const landmark = LANDMARKS.find((l) => l.code === witnessCode)!;
        const quests = skillQuests.filter((q) => q.witness === witnessCode);
        return { witnessCode, landmark, quests };
      }).filter((wg) => wg.quests.length > 0);

      const categoryNums = Array.from(new Set(skillQuests.map((q) => q.catNum))).sort(
        (a, b) => a - b,
      );
      const keyStages = Array.from(new Set(skillQuests.map((q) => q.ks)));

      return {
        skillMeta,
        totalQuests: skillQuests.length,
        categoryNums,
        keyStages,
        witnessGroups,
      };
    }).filter((section) => section.totalQuests > 0);
  }, [filteredQuests]);

  const handleSelectKeyStage = (nextKs: KeyStage | 'ALL') => {
    setKsFilter(nextKs);
    if (nextKs !== 'ALL' && skillFilter !== 'ALL') {
      const hasSkillInStage = QUESTS.some(
        (q) => q.ks === nextKs && q.catName === skillFilter,
      );
      if (!hasSkillInStage) {
        setSkillFilter('ALL');
      }
    }
  };

  const handleSelectSkill = (nextSkill: CategoryName | 'ALL') => {
    if (nextSkill === 'ALL') {
      setSkillFilter('ALL');
      return;
    }
    if (ksFilter !== 'ALL') {
      const hasInStage = QUESTS.some(
        (q) => q.ks === ksFilter && q.catName === nextSkill,
      );
      if (!hasInStage) {
        const meta = SKILL_CATEGORIES.find((s) => s.name === nextSkill);
        setKsFilter('ALL');
        setSkillFilter(nextSkill);
        showToast(
          t(
            `${nextSkill} is offered in ${meta?.stagesNote ?? 'other Key Stages'} — showing all matching Key Stages.`,
            `يتوفر مسار ${meta?.nameAr ?? nextSkill} في ${meta?.stagesNoteAr ?? 'مراحل أخرى'} — تم عرض جميع المراحل المطابقة.`,
          ),
          'info',
        );
        return;
      }
    }
    setSkillFilter(nextSkill);
  };

  const toggleQuestStep = (questId: string, stepNum: number) => {
    setCompletedSteps((prev) => {
      const current = prev[questId] ?? [];
      const next = current.includes(stepNum)
        ? current.filter((n) => n !== stepNum)
        : [...current, stepNum];
      return { ...prev, [questId]: next };
    });
  };

  const generatedFilename = useMemo(() => {
    const q = QUESTS.find((item) => item.id === fnQuestId) ?? QUESTS[0];
    const cat = CATEGORIES.find((c) => c.num === q.catNum);
    const cleanName = (fnPupil.trim() || 'PupilName')
      .replace(/[^a-zA-Z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '_');
    return `${fnCampus}_${q.ks}_Cat${q.catNum}_${cat?.fnVal ?? 'Project'}_${q.code}_${cleanName}${fnExt}`;
  }, [fnCampus, fnQuestId, fnPupil, fnExt]);

  const handleCopyFilename = async () => {
    try {
      await navigator.clipboard.writeText(generatedFilename);
      setCopiedFn(true);
      showToast(t('Filename copied to clipboard.', 'تم نسخ اسم الملف القياسي بنجاح.'), 'success');
      window.setTimeout(() => setCopiedFn(false), 2000);
    } catch {
      showToast(t('Unable to copy automatically—please select and copy.', 'تعذر النسخ التلقائي، يرجى النسخ يدوياً.'), 'info');
    }
  };

  const handleSaveLogbook = async () => {
    if (!user) {
      showToast(t('Please sign in with Google to save your logbook to the cloud.', 'يرجى تسجيل الدخول بحساب جوجل لحفظ سجل التأمل سحابياً.'), 'info');
      return;
    }
    if (lbPupil.trim().length < 2) {
      showToast(t('Enter the pupil full name before saving.', 'أدخل اسم الطالب الكامل قبل الحفظ.'), 'error');
      return;
    }
    setSavingLogbook(true);
    try {
      const payload = {
        ownerUid: user.uid,
        pupilName: lbPupil.trim().slice(0, 100),
        campusCode: lbCampus,
        questId: lbQuestId,
        observations: lbObservations.trim().slice(0, 3000),
        reflection: lbReflection.trim().slice(0, 3000),
        bibliography: lbBibliography.trim().slice(0, 2000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'logbooks'), payload);
      setSavedLogbooks((prev) => [{ id: ref.id, ...payload }, ...prev]);
      showToast(t('Reflection Logbook saved to your account.', 'تم حفظ سجل التأمل في حسابك بنجاح.'), 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'logbooks');
    } finally {
      setSavingLogbook(false);
    }
  };

  const resetFilters = () => {
    setKsFilter('ALL');
    setSkillFilter('ALL');
    setLandmarkFilter('ALL');
    setSearchQuery('');
  };

  const openLogbookForQuest = (q: QuestItem) => {
    setLbQuestId(q.id);
    setSelectedQuest(null);
    setShowLogbookModal(true);
  };

  const openNamerForQuest = (q: QuestItem) => {
    setFnQuestId(q.id);
    setSelectedQuest(null);
    setShowNamerModal(true);
  };

  const visibleSkillCount = groupedSections.length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Section Header & Student Toolkit Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center border-b border-slate-300 pb-8">
        <div className="lg:col-span-7 space-y-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#A87B0A] mb-2">
              {t('For Students · Years 1–11 (KS1–KS4)', 'للطلاب · الصفوف 1–11 (المراحل 1–4)')}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F1D3A] text-balance">
              {t('54 Heritage Quests by Skill & Witness', '54 مهمة تراثية حسب المسار المهاري والمعلم الثقافي')}
            </h1>
            <p className="text-sm text-slate-600 mt-2.5 leading-relaxed max-w-2xl">
              {t(
                'Explore quests by Key Stage and Skill Category (Graphic Design, Presentation, or Programming), organised under Qatar’s Three Cultural Witnesses (QNL, NMoQ, and QNT).',
                'استكشف المهمات حسب مرحلتك الدراسية والمسار المهاري (التصميم الجرافيكي، العروض التقديمية، أو البرمجة)، مقسّمة تحت المعالم الثقافية الثلاثة.',
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('student')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-[#EAD7A4]" />
                <span>{t('Track 5-Step Roadmap in Student Hub', 'تابع خارطة المهمة في بوابة الطالب')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowMatchmakerModal(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-[#0F1D3A] bg-[#FAF6EC] border border-[#C99A2E]/60 rounded-lg hover:bg-[#F3E9CE] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#A87B0A]" />
              <span>{t('60s Quest Matchmaker', 'مكتشف المهمة (60 ثانية)')}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowRubricModal(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-[#0F1D3A] bg-white border border-slate-300 rounded-lg hover:bg-[#F4F7FB] transition-colors whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#B8860B]" />
              <span>{t('100-Mark Estimator', 'محاكي التقييم (100)')}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-[#0F1D3A] bg-white border border-slate-300 rounded-lg hover:bg-[#F4F7FB] transition-colors whitespace-nowrap cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#B8860B]" />
              <span>{t('AI Disclosure Builder', 'مولّد إفصاح الذكاء الاصطناعي')}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNamerModal(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-[#0F1D3A] bg-white border border-slate-300 rounded-lg hover:bg-[#F4F7FB] transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileCode2 className="w-4 h-4 text-[#B8860B]" />
              <span>{t('File Name Generator', 'مولد اسم الملف')}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-xl overflow-hidden border border-slate-300 shadow-xs bg-white">
            <EditorialImage
              src={COMPETITION_VISUALS.digitalArchivistDesk}
              alt={t(
                'Student digital archivist desk with open reflection logbook, sketches of Qatar heritage, and laptop slides',
                'مكتب المؤرخ الرقمي ويضم سجل التأمل المفتوح ورسومات للتراث القطري وحاسوباً محمولاً',
              )}
              aspectClass="aspect-[16/9]"
              overlayKicker={t('54 Official Briefs · 3 Tracks · 3 Witnesses', '54 مهمة رسمية · 3 مسارات · 3 معالم')}
              overlayTitle={t('From Field Sketches to Digital Showcase', 'من الملاحظات الميدانية إلى العرض الرقمي')}
            />
          </div>
        </div>
      </div>

      {/* Interactive Filter Console */}
      <div className="bg-white/95 border border-slate-300 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          {/* 1. Key Stage Segmented Control */}
          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-[#0F1D3A] mb-2">
              {t('1. Key Stage', '1. المرحلة الدراسية')}
            </label>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 bg-[#F6F8FB] border border-slate-200 rounded-lg">
              {(['ALL', 'KS1', 'KS2', 'KS3', 'KS4'] as const).map((ks) => (
                <button
                  key={ks}
                  type="button"
                  onClick={() => handleSelectKeyStage(ks)}
                  className={`flex-1 px-2 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    ksFilter === ks
                      ? 'bg-[#0F1D3A] text-white'
                      : 'text-slate-600 hover:text-[#0F1D3A] hover:bg-white'
                  }`}
                >
                  {ks === 'ALL' ? t('All', 'الكل') : ks}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Skill Category Segmented Control */}
          <div className="lg:col-span-6">
            <label className="block text-xs font-semibold text-[#0F1D3A] mb-2">
              {t('2. Skill Category', '2. المسار المهاري')}
            </label>
            <div className="flex flex-wrap xl:flex-nowrap items-center gap-1 p-1 bg-[#F6F8FB] border border-slate-200 rounded-lg">
              <button
                type="button"
                onClick={() => handleSelectSkill('ALL')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  skillFilter === 'ALL'
                    ? 'bg-[#0F1D3A] text-white'
                    : 'text-slate-600 hover:text-[#0F1D3A] hover:bg-white'
                }`}
              >
                {t('All Skills', 'كل المسارات')}
              </button>
              {SKILL_CATEGORIES.map((skill) => {
                const count = skillCountsInCurrentScope[skill.name];
                const isActive = skillFilter === skill.name;
                return (
                  <button
                    key={skill.name}
                    type="button"
                    onClick={() => handleSelectSkill(skill.name)}
                    className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-[#0F1D3A] text-white'
                        : count === 0
                          ? 'text-slate-400 hover:text-[#0F1D3A] hover:bg-white'
                          : 'text-slate-700 hover:text-[#0F1D3A] hover:bg-white'
                    }`}
                  >
                    <span>{lang === 'ar' ? skill.nameAr : skill.name}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isActive ? 'text-[#EAD7A4]' : 'text-slate-400'
                      }`}
                    >
                      ({count})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Cultural Witness Subcategory Filter */}
          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-[#0F1D3A] mb-2">
              {t('3. Cultural Witness', '3. المعلم الثقافي')}
            </label>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 bg-[#F6F8FB] border border-slate-200 rounded-lg">
              {(['ALL', 'QNL', 'NMoQ', 'QNT'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setLandmarkFilter(w)}
                  className={`flex-1 px-2 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    landmarkFilter === w
                      ? 'bg-[#0F1D3A] text-white'
                      : 'text-slate-600 hover:text-[#0F1D3A] hover:bg-white'
                  }`}
                >
                  {w === 'ALL' ? t('All 3', 'الجميع') : w}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Search + Live Result Counter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3.5 border-t border-slate-200">
          <div className="relative flex-1 max-w-lg">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(
                'Search by quest title, skill, landmark, or code (e.g. Dhow, QNL1)...',
                'ابحث بعنوان المهمة أو المسار أو المعلم أو الرمز (مثل: المحمل، QNL1)...',
              )}
              className="w-full ps-9 pe-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
            <span>
              {ksFilter !== 'ALL' && (
                <strong className="text-[#0F1D3A]">
                  {lang === 'ar' ? KS_LABELS[ksFilter].ar : KS_LABELS[ksFilter].en}
                  {' · '}
                </strong>
              )}
              {t(
                `Showing ${filteredQuests.length} of ${QUESTS.length} quests across ${visibleSkillCount} ${visibleSkillCount === 1 ? 'skill category' : 'skill categories'}`,
                `عرض ${filteredQuests.length} من أصل ${QUESTS.length} مهمة ضمن ${visibleSkillCount} مسار`,
              )}
            </span>
            {(ksFilter !== 'ALL' ||
              skillFilter !== 'ALL' ||
              landmarkFilter !== 'ALL' ||
              searchQuery) && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-[#0F1D3A] font-semibold hover:text-[#A87B0A] whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('Reset', 'إعادة تعيين')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-[#0F1D3A] font-semibold hover:bg-[#FAF6EC] hover:border-[#C99A2E]/60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedShareKey === 'filtered' ? (
                <Check className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <Share2 className="w-3.5 h-3.5 text-[#A87B0A]" />
              )}
              <span>
                {copiedShareKey === 'filtered'
                  ? t('Link Copied', 'تم النسخ')
                  : t('Copy Direct Link', 'نسخ رابط مباشر')}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Quick Skill Category Explorer Strip (when browsing All Skills with 2+ categories visible) */}
      {skillFilter === 'ALL' && groupedSections.length > 1 && (
        <div
          className={`grid grid-cols-1 ${
            groupedSections.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
          } gap-5`}
        >
          {groupedSections.map(({ skillMeta, totalQuests, categoryNums }) => (
            <button
              key={skillMeta.name}
              type="button"
              onClick={() => handleSelectSkill(skillMeta.name)}
              className="group bg-white hover:bg-[#FAF7EF] border border-slate-300 rounded-xl overflow-hidden text-start transition-colors flex flex-col cursor-pointer"
            >
              <EditorialImage
                src={SKILL_IMAGES[skillMeta.name]}
                alt={lang === 'ar' ? skillMeta.nameAr : `${skillMeta.name} competition track`}
                aspectClass="aspect-[4/3]"
                imgClassName="group-hover:scale-[1.03] transition-transform duration-500"
              />
              <div className="p-5 flex-1 flex items-center justify-between gap-4 w-full">
                <div className="min-w-0 space-y-1">
                  <p className="font-mono text-[11px] font-semibold text-[#8C6508] tabular-nums">
                    {skillMeta.index} · {categoryNums.map((n) => `Cat ${n}`).join(' & ')}
                  </p>
                  <p className="font-serif text-base font-bold text-[#0F1D3A] flex items-center gap-2">
                    <SkillIcon skill={skillMeta.name} className="w-4 h-4 text-[#A87B0A] shrink-0" />
                    <span className="truncate">{lang === 'ar' ? skillMeta.nameAr : skillMeta.name}</span>
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {t(
                      `${totalQuests} quests · Explore this skill`,
                      `${totalQuests} مهمة · استكشف هذا المسار`,
                    )}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0F1D3A] group-hover:translate-x-0.5 transition-transform shrink-0" />
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Categorised Quest Sections: Skill Category -> Cultural Witness Subcategory -> Bordered Quest Grid */}
      {groupedSections.length === 0 ? (
        <div className="bg-white border border-slate-300 rounded-xl p-12 text-center space-y-3">
          <p className="font-serif text-xl font-semibold text-[#0F1D3A]">
            {t('No matching quests found', 'لم يتم العثور على مهمات مطابقة')}
          </p>
          <p className="text-sm text-slate-600">
            {t(
              'Try clearing your search term or resetting the Key Stage, Skill Category, or Witness filter.',
              'جرّب مسح نص البحث أو إعادة تعيين فلاتر المرحلة أو المسار المهاري أو المعلم الثقافي.',
            )}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
          >
            {t('Show All 54 Quests', 'عرض جميع المهمات الـ54')}
          </button>
        </div>
      ) : (
        <div className="space-y-10">
          {groupedSections.map(({ skillMeta, totalQuests, categoryNums, keyStages, witnessGroups }) => {
            const catSummary =
              categoryNums.length === 1
                ? t(`Category ${categoryNums[0]}`, `الفئة ${categoryNums[0]}`)
                : t(
                    `Categories ${categoryNums.join(', ')}`,
                    `الفئات ${categoryNums.join('، ')}`,
                  );
            const stageSummary =
              ksFilter !== 'ALL'
                ? lang === 'ar'
                  ? KS_LABELS[ksFilter].ar
                  : KS_LABELS[ksFilter].en
                : keyStages.join(' · ');

            return (
              <section
                key={skillMeta.name}
                aria-label={lang === 'ar' ? skillMeta.nameAr : skillMeta.name}
                className="bg-white border border-slate-300 rounded-xl overflow-hidden"
              >
                {/* Level 1: Skill Category Header Band */}
                <header className="bg-[#0F1D3A] text-white px-5 sm:px-6 py-4 border-b-2 border-[#C99A2E] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-mono text-xs text-[#EAD7A4] tabular-nums">
                      {skillMeta.index} · {catSummary} · {stageSummary}
                    </p>
                    <h2 className="font-serif text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
                      <SkillIcon skill={skillMeta.name} className="w-5 h-5 text-[#EAD7A4] shrink-0" />
                      <span>{lang === 'ar' ? skillMeta.nameAr : skillMeta.name}</span>
                    </h2>
                    <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                      {lang === 'ar' ? skillMeta.descAr : skillMeta.desc}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <p className="text-xs text-slate-200 tabular-nums whitespace-nowrap">
                      {t(
                        `${totalQuests} ${totalQuests === 1 ? 'Quest' : 'Quests'} · ${witnessGroups.length} ${witnessGroups.length === 1 ? 'Witness' : 'Witnesses'}`,
                        `${totalQuests} مهمة · ${witnessGroups.length} معالم`,
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        handleSelectSkill(skillFilter === skillMeta.name ? 'ALL' : skillMeta.name)
                      }
                      className="px-3 py-1.5 text-xs font-semibold text-[#EAD7A4] border border-white/25 rounded-lg hover:border-[#EAD7A4] hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {skillFilter === skillMeta.name
                        ? t('Show All Skills', 'عرض كل المسارات')
                        : t(`Only ${skillMeta.name}`, `عرض ${skillMeta.nameAr} فقط`)}
                    </button>
                  </div>
                </header>

                {/* Level 2: Cultural Witness Subcategories */}
                <div className="divide-y divide-slate-300">
                  {witnessGroups.map(({ witnessCode, landmark, quests }) => {
                    const useTwoCols = quests.length >= 2;
                    const needsTrailingSpacer = useTwoCols && quests.length % 2 === 1;

                    return (
                      <div key={`${skillMeta.name}-${witnessCode}`}>
                        {/* Witness Subcategory Sub-header */}
                        <div className="bg-[#F6F8FB] border-b border-slate-200 px-5 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                            <span className="font-mono text-xs font-bold text-[#8C6508]">
                              {witnessCode}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              /
                            </span>
                            <h3 className="font-serif text-base font-bold text-[#0F1D3A]">
                              {lang === 'ar' ? landmark.nameAr : landmark.name}
                            </h3>
                            <span className="text-xs text-slate-500 hidden sm:inline">
                              · {lang === 'ar' ? landmark.subtitleAr : landmark.subtitle}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 text-xs tabular-nums">
                            <span className="text-slate-500">
                              {t(
                                `${quests.length} ${quests.length === 1 ? 'Quest' : 'Quests'}`,
                                `${quests.length} مهمة`,
                              )}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setLandmarkFilter(
                                  landmarkFilter === witnessCode ? 'ALL' : witnessCode,
                                )
                              }
                              className="font-semibold text-[#0F1D3A] hover:text-[#8C6508] whitespace-nowrap cursor-pointer"
                            >
                              {landmarkFilter === witnessCode
                                ? t('All 3 Witnesses', 'كل المعالم')
                                : t(`Filter ${witnessCode}`, `تصفية ${witnessCode}`)}
                            </button>
                          </div>
                        </div>

                        {/* Level 3: Bordered Editorial Quest Grid */}
                        <div
                          className={`grid grid-cols-1 ${
                            useTwoCols ? 'md:grid-cols-2' : ''
                          } bg-slate-200 gap-px`}
                        >
                          {quests.map((quest) => {
                            const loc = getLocalizedQuest(quest, lang);
                            const openQuest = () => {
                              setSelectedQuest(quest);
                              setActiveTier('standard');
                            };

                            return (
                              <article
                                key={quest.id}
                                role="button"
                                tabIndex={0}
                                onClick={openQuest}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    openQuest();
                                  }
                                }}
                                className="group bg-white hover:bg-[#FCFBF7] p-5 sm:p-6 flex flex-col justify-between gap-4 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#C99A2E]"
                              >
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                                    <span className="font-mono font-bold text-[#9A7008]">
                                      {quest.id}
                                    </span>
                                    <span className="tabular-nums">
                                      {t(
                                        `Cat ${quest.catNum} · ${quest.ks} (${quest.years})`,
                                        `الفئة ${quest.catNum} · ${quest.ks} (${quest.years})`,
                                      )}
                                    </span>
                                  </div>

                                  <h4 className="font-serif text-lg font-bold text-[#0F1D3A] group-hover:text-[#172A52] leading-snug">
                                    {loc.title}
                                  </h4>

                                  <p className="text-sm text-slate-600 leading-relaxed">
                                    {loc.brief}
                                  </p>
                                </div>

                                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
                                  <span className="text-slate-500">
                                    {lang === 'ar' ? skillMeta.nameAr : quest.catName} · {quest.witness}
                                  </span>
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#0F1D3A] group-hover:text-[#8C6508] whitespace-nowrap tabular-nums">
                                    <span>
                                      {t('View Quest Brief', 'عرض تفاصيل المهمة')}
                                    </span>
                                    <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180 transition-transform group-hover:translate-x-0.5" />
                                  </span>
                                </div>
                              </article>
                            );
                          })}

                          {needsTrailingSpacer && (
                            <div
                              aria-hidden="true"
                              className="hidden md:block bg-[#FAFBFD]"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Public Quest Brief & Ability Tiers Modal (5-Step Roadmap is Private inside Student Hub) */}
      {selectedQuest && (() => {
        const { tiers } = getQuestRoadmap(selectedQuest);
        const landmark = LANDMARKS.find((l) => l.code === selectedQuest.witness);
        const selectedSkillMeta = SKILL_CATEGORIES.find((s) => s.name === selectedQuest.catName);
        const loc = getLocalizedQuest(selectedQuest, lang);

        return (
          <ModalPortal onClose={() => setSelectedQuest(null)}>
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 bg-[#091326]/65 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setSelectedQuest(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
              >
                {/* Modal Header (Always Visible) */}
                <div className="bg-[#0F1D3A] text-white px-6 py-5 flex items-start justify-between gap-4 shrink-0">
                  <div>
                    <p className="font-mono text-xs text-[#EAD7A4]">
                      {selectedQuest.id} · {selectedQuest.ks} ({selectedQuest.years}) ·{' '}
                      {t(
                        `Cat ${selectedQuest.catNum} ${selectedQuest.catName}`,
                        `الفئة ${selectedQuest.catNum} ${selectedSkillMeta?.nameAr ?? selectedQuest.catName}`,
                      )}
                    </p>
                    <h2 className="font-serif text-2xl font-bold mt-1">{loc.title}</h2>
                    <p className="text-xs text-slate-300 mt-1">
                      {t('Witness Landmark:', 'المعلم الوطني:')}{' '}
                      {lang === 'ar' ? landmark?.nameAr : landmark?.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedQuest(null)}
                    aria-label={t('Close quest brief', 'إغلاق')}
                    className="text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Scrollable Modal Body */}
                <div className="p-6 space-y-5 overflow-y-auto flex-1">
                  <div>
                    <p className="text-xs font-semibold text-[#A87B0A] mb-1">
                      {t('Quest Brief', 'ملخص المهمة')}
                    </p>
                    <p className="text-sm text-slate-700 leading-relaxed">{loc.brief}</p>
                  </div>

                  {/* 3-Tier Differentiation Tabs */}
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#0F1D3A]">
                        {t('Ability Differentiation Tiers', 'مستويات التمايز (تأسيسي · قياسي · تحدي)')}
                      </p>
                      <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
                        {(['starter', 'standard', 'challenge'] as const).map((tierKey) => (
                          <button
                            key={tierKey}
                            type="button"
                            onClick={() => setActiveTier(tierKey)}
                            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                              activeTier === tierKey
                                ? 'bg-[#0F1D3A] text-white'
                                : 'text-slate-600 hover:text-[#0F1D3A]'
                            }`}
                          >
                            {lang === 'ar' ? tiers[tierKey].titleAr : tiers[tierKey].title}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {lang === 'ar' ? tiers[activeTier].detailAr : tiers[activeTier].detail}
                    </p>
                  </div>

                  {/* Private 5-Step Quest Roadmap Callout -> Student Hub */}
                  <div className="bg-[#FAF6EC] border border-[#C99A2E]/50 rounded-xl p-4 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#8C6508]">
                      {t('Private Progress & Tools · Student Hub', 'متابعة التقدم والأدوات الخاصة · بوابة الطالب')}
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {t(
                        'Your interactive 5-Step Quest Roadmap, Witness ID Studio, Reflection Logbook, and Project Submission tools are saved privately inside your Student Hub account.',
                        'تتوفر خارطة الطريق التفاعلية من 5 خطوات، وبطاقة الشاهد، وسجل التأمل، وبوابة تسليم المشروع بشكل خاص داخل حسابك في بوابة الطالب.',
                      )}
                    </p>
                  </div>

                  {/* Modal Action Footer */}
                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      {onNavigate && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedQuest(null);
                            onNavigate('student');
                          }}
                          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-[#EAD7A4]" />
                          <span>{t('Start & Track in Student Hub', 'ابدأ وتابع التقدم في بوابة الطالب')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openNamerForQuest(selectedQuest)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
                      >
                        <FileCode2 className="w-3.5 h-3.5 text-[#B8860B]" />
                        <span>{t('Generate Filename', 'توليد اسم الملف')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyShareLink(selectedQuest)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] border border-[#C99A2E]/50 bg-[#FAF6EC] rounded-lg hover:bg-[#F3E9CE] cursor-pointer"
                      >
                        {copiedShareKey === selectedQuest.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5 text-[#A87B0A]" />
                        )}
                        <span>
                          {copiedShareKey === selectedQuest.id
                            ? t('Quest Link Copied', 'تم نسخ الرابط')
                            : t('Copy Quest Link', 'نسخ رابط المهمة')}
                        </span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedQuest(null)}
                      className="text-xs font-semibold text-slate-500 hover:text-[#0F1D3A] cursor-pointer"
                    >
                      {t('Close', 'إغلاق')}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Reflection Logbook Builder Modal (15 Marks) */}
      {showLogbookModal && (
        <ModalPortal onClose={() => setShowLogbookModal(false)}>
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 bg-[#091326]/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setShowLogbookModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="bg-[#0F1D3A] text-white px-6 py-5 flex items-center justify-between gap-4 shrink-0">
                <div>
                  <p className="text-xs text-[#EAD7A4] font-medium">
                    {t('15 Marks · Academic Integrity & Field Notes', '15 درجة · النزاهة الأكاديمية والملاحظات الميدانية')}
                  </p>
                  <h2 className="font-serif text-xl font-bold mt-0.5">
                    {t('Pupil Field Guide & Reflection Logbook', 'الدليل الميداني وسجل التأمل للطالب')}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLogbookModal(false)}
                  aria-label={t('Close logbook', 'إغلاق')}
                  className="text-slate-300 hover:text-white p-1.5 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                    {t('Pupil Full Name', 'اسم الطالب الكامل')}
                  </label>
                  <input
                    type="text"
                    value={lbPupil}
                    onChange={(e) => setLbPupil(e.target.value)}
                    placeholder={t('e.g. Maryam Al-Thani', 'مثال: مريم آل ثاني')}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                    {t('Newton Campus', 'فرع مدرسة نيوتن')}
                  </label>
                  <select
                    value={lbCampus}
                    onChange={(e) => setLbCampus(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {NEWTON_SCHOOLS.map((s) => (
                      <option key={s.code} value={s.code}>
                        {lang === 'ar' ? s.nameAr : s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                    {t('Selected Quest', 'المهمة المختارة')}
                  </label>
                  <select
                    value={lbQuestId}
                    onChange={(e) => setLbQuestId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {QUESTS.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.id} — {getLocalizedQuest(q, lang).title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('1. Primary Field Research Observations', '1. ملاحظات البحث الميداني الأولي')}
                </label>
                <textarea
                  rows={3}
                  value={lbObservations}
                  onChange={(e) => setLbObservations(e.target.value)}
                  placeholder={t(
                    'What artefacts, architecture, or stories inspired your project during your visit or virtual archive tour?',
                    'ما القطع التراثية أو التفاصيل المعمارية أو القصص التي ألهمت مشروعك؟',
                  )}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('2. Design & Debugging Reflection', '2. تأملات التصميم وحل المشكلات التقنية')}
                </label>
                <textarea
                  rows={3}
                  value={lbReflection}
                  onChange={(e) => setLbReflection(e.target.value)}
                  placeholder={t(
                    'Which software tools did you choose, what technical challenges did you solve, and how did you improve your work?',
                    'ما الأدوات التي استخدمتها؟ وما التحديات التقنية التي واجهتها وكيف طورت مشروعك؟',
                  )}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('3. Bibliography & Asset Citations', '3. قائمة المراجع وتوثيق المصادر')}
                </label>
                <textarea
                  rows={2}
                  value={lbBibliography}
                  onChange={(e) => setLbBibliography(e.target.value)}
                  placeholder={t(
                    'List QNL manuscripts, NMoQ gallery plaques, Qatar Digital Library links, or original photos captured...',
                    'اذكر المخطوطات أو لوحات المتحف أو روابط مكتبة قطر الرقمية أو الصور الأصلية...',
                  )}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
                <div className="flex flex-wrap items-center gap-3">
                  {user ? (
                    <button
                      type="button"
                      disabled={savingLogbook}
                      onClick={() => void handleSaveLogbook()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-60 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-[#EAD7A4]" />
                      <span>
                        {savingLogbook
                          ? t('Saving...', 'جارٍ الحفظ...')
                          : t('Save Logbook to Cloud', 'حفظ السجل في حسابي')}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void signInWithGoogle()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                    >
                      <span>{t('Sign In to Save Drafts', 'سجل الدخول لحفظ المسودة')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#B8860B]" />
                    <span>{t('Print Workbook', 'طباعة السجل')}</span>
                  </button>
                </div>

                {savedLogbooks.length > 0 && (
                  <span className="text-xs text-slate-500 tabular-nums">
                    {t(
                      `${savedLogbooks.length} saved cloud draft(s)`,
                      `${savedLogbooks.length} مسودة محفوظة سحابياً`,
                    )}
                  </span>
                )}
              </div>

              {savedLogbooks.length > 0 && (
                <div className="pt-4 border-t border-slate-200 space-y-2">
                  <p className="text-xs font-semibold text-[#0F1D3A]">
                    {t('Load a Saved Cloud Logbook', 'تحميل مسودة محفوظة')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {savedLogbooks.map((lb) => (
                      <button
                        key={lb.id}
                        type="button"
                        onClick={() => {
                          setLbPupil(lb.pupilName);
                          setLbCampus(lb.campusCode);
                          setLbQuestId(lb.questId);
                          setLbObservations(lb.observations);
                          setLbReflection(lb.reflection);
                          setLbBibliography(lb.bibliography);
                        }}
                        className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg hover:border-[#C99A2E] text-slate-700 cursor-pointer"
                      >
                        {lb.pupilName} · {lb.questId}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Submission File Name Generator Modal */}
      {showNamerModal && (
        <ModalPortal onClose={() => setShowNamerModal(false)}>
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 bg-[#091326]/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setShowNamerModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="bg-[#0F1D3A] text-white px-6 py-4 flex items-center justify-between shrink-0">
                <h2 className="font-serif text-lg font-bold">
                  {t('Submission File Name Generator', 'مولد اسم الملف القياسي للتسليم')}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNamerModal(false)}
                  aria-label={t('Close generator', 'إغلاق')}
                  className="text-slate-300 hover:text-white p-1 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                    {t('Campus', 'الفرع')}
                  </label>
                  <select
                    value={fnCampus}
                    onChange={(e) => setFnCampus(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {NEWTON_SCHOOLS.map((s) => (
                      <option key={s.code} value={s.code}>
                        {lang === 'ar' ? s.nameAr : s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                    {t('File Format', 'صيغة الملف')}
                  </label>
                  <select
                    value={fnExt}
                    onChange={(e) => setFnExt(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value=".pdf">.pdf (Poster / Deck / Logbook)</option>
                    <option value=".pptx">.pptx (Presentation)</option>
                    <option value=".png">.png (Graphic Design)</option>
                    <option value=".zip">.zip (Code + Walkthrough Bundle)</option>
                    <option value=".mp4">.mp4 (Walkthrough Video)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Quest Code', 'رمز المهمة')}
                </label>
                <select
                  value={fnQuestId}
                  onChange={(e) => setFnQuestId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {QUESTS.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.id} ({q.ks} {q.catName}) — {getLocalizedQuest(q, lang).title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Pupil Full Name (English letters for filename)', 'اسم الطالب بالإنجليزية لاسم الملف')}
                </label>
                <input
                  type="text"
                  value={fnPupil}
                  onChange={(e) => setFnPupil(e.target.value)}
                  placeholder="e.g. Rashid Al Kuwari"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-500">
                  {t('Compliant Competition Filename', 'اسم الملف المطابق للمعايير')}
                </p>
                <p dir="ltr" className="font-mono text-sm font-semibold text-[#0F1D3A] break-all">
                  {generatedFilename}
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => void handleCopyFilename()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                >
                  {copiedFn ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-[#EAD7A4]" />}
                  <span>{copiedFn ? t('Copied', 'تم النسخ') : t('Copy Filename', 'نسخ اسم الملف')}</span>
                </button>
              </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Creative Student Interactive Toolkit Modals */}
      <QuestMatchmakerModal
        open={showMatchmakerModal}
        onClose={() => setShowMatchmakerModal(false)}
        onSelectQuest={(q) => {
          setKsFilter(q.ks);
          setSkillFilter(q.catName);
          setLandmarkFilter(q.witness);
          setSelectedQuest(q);
          setActiveTier('standard');
        }}
      />
      <RubricSimulatorModal
        open={showRubricModal}
        onClose={() => setShowRubricModal(false)}
      />
      <AiDisclosureModal
        open={showAiModal}
        onClose={() => setShowAiModal(false)}
        questId={selectedQuest?.id}
      />
    </div>
  );
}
