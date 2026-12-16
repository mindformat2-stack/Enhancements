import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  Compass,
  ExternalLink,
  FileText,
  Globe,
  IdCard,
  Landmark,
  Mail,
  MapPin,
  Megaphone,
  Palette,
  Presentation,
  Printer,
  Rocket,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import { collection, doc, getDoc, getDocs, limit, query } from 'firebase/firestore';
import {
  CATEGORIES,
  FAQS,
  LANDMARKS,
  NEWTON_SCHOOLS,
  getPublicTimelineStages,
  type CategoryName,
  type KeyStage,
  type PhaseItem,
  type PublicTimelineStage,
  type WitnessCode,
} from '../data/competitionData';
import { HERITAGE_GLOSSARY_BY_LANDMARK } from '../data/heritageGlossary';
import {
  COMPETITION_VISUALS,
  LOGO_STACKED,
  NEWTON_GROUP_BLUE_LOGO,
  SCHOOL_LOGO_NIS,
} from '../lib/brandAssets';
import { EditorialImage } from './EditorialImage';
import { QuestMatchmakerModal } from './QuestMatchmakerModal';
import { RubricSimulatorModal } from './RubricSimulatorModal';
import { FieldPassportModal } from './FieldPassportModal';
import { CelebrationBadgeModal } from './CelebrationBadgeModal';
import { db } from '../lib/firebase';
import { OFFICIAL_MICROSOFT_EMAIL } from '../contexts/AuthContext';
import { useLanguage } from '../i18n/translations';
import type {
  AnnouncementRecord,
  CampusCoordinatorEntry,
  CoordinatorsConfigDoc,
  GalaHubTab,
  PortalView,
} from '../types/portal';

interface HomeHubProps {
  phases: PhaseItem[];
  onNavigate: (view: PortalView) => void;
  onExploreLandmark: (code: WitnessCode) => void;
  onExploreTrack?: (ks: KeyStage | 'ALL', skill: CategoryName | 'ALL') => void;
  onOpenGalaTab?: (tab: GalaHubTab) => void;
}

interface YearOption {
  year: number;
  ks: KeyStage;
  label: string;
  labelAr: string;
}

const YEAR_OPTIONS: YearOption[] = [
  { year: 1, ks: 'KS1', label: 'Year 1', labelAr: 'الصف 1' },
  { year: 2, ks: 'KS1', label: 'Year 2', labelAr: 'الصف 2' },
  { year: 3, ks: 'KS2', label: 'Year 3', labelAr: 'الصف 3' },
  { year: 4, ks: 'KS2', label: 'Year 4', labelAr: 'الصف 4' },
  { year: 5, ks: 'KS2', label: 'Year 5', labelAr: 'الصف 5' },
  { year: 6, ks: 'KS2', label: 'Year 6', labelAr: 'الصف 6' },
  { year: 7, ks: 'KS3', label: 'Year 7', labelAr: 'الصف 7' },
  { year: 8, ks: 'KS3', label: 'Year 8', labelAr: 'الصف 8' },
  { year: 9, ks: 'KS3', label: 'Year 9', labelAr: 'الصف 9' },
  { year: 10, ks: 'KS4', label: 'Year 10', labelAr: 'الصف 10' },
  { year: 11, ks: 'KS4', label: 'Year 11', labelAr: 'الصف 11' },
];

const KEY_STAGE_META: Record<
  KeyStage,
  { title: string; titleAr: string; years: string; yearsAr: string }
> = {
  KS1: {
    title: 'Key Stage 1',
    titleAr: 'المرحلة الدراسية الأولى (KS1)',
    years: 'Years 1–2',
    yearsAr: 'الصفوف 1–2',
  },
  KS2: {
    title: 'Key Stage 2',
    titleAr: 'المرحلة الدراسية الثانية (KS2)',
    years: 'Years 3–6',
    yearsAr: 'الصفوف 3–6',
  },
  KS3: {
    title: 'Key Stage 3',
    titleAr: 'المرحلة الدراسية الثالثة (KS3)',
    years: 'Years 7–9',
    yearsAr: 'الصفوف 7–9',
  },
  KS4: {
    title: 'Key Stage 4',
    titleAr: 'المرحلة الدراسية الرابعة (KS4)',
    years: 'Years 10–11',
    yearsAr: 'الصفوف 10–11',
  },
};

const MAIN_TRACKS: Array<{
  skill: CategoryName;
  nameAr: string;
  stages: string;
  stagesAr: string;
  categoriesNote: string;
  categoriesNoteAr: string;
  tools: string;
  toolsAr: string;
  desc: string;
  descAr: string;
  image: string;
  imageAlt: string;
  imageAltAr: string;
}> = [
  {
    skill: 'Graphic Design',
    nameAr: 'التصميم الجرافيكي',
    stages: 'KS1 & KS2 · Years 1–6',
    stagesAr: 'المرحلتان 1 و2 · الصفوف 1–6',
    categoriesNote: 'Categories 1 & 3 · 12 Quests',
    categoriesNoteAr: 'الفئتان 1 و3 · 12 مهمة',
    tools: 'Canva, Adobe Express, Inkscape, Vectornator, Paint, or digital illustration',
    toolsAr: 'Canva أو Adobe Express أو Inkscape أو أدوات الرسم الرقمي',
    desc: 'Illustrated book covers, desert rose badges, museum posters, wayfinding maps, and theatrical playbills.',
    descAr: 'أغلفة الكتب التراثية، شارات وردة الصحراء، ملصقات المعارض، الخرائط الإرشادية وبرامج المسرح.',
    image: COMPETITION_VISUALS.trackGraphicDesign,
    imageAlt: 'Primary school student designing an illustrated Qatari desert rose poster on a digital tablet',
    imageAltAr: 'طالبة في المرحلة الابتدائية تصمم ملصقاً رقمياً لوردة الصحراء القطرية',
  },
  {
    skill: 'Presentation',
    nameAr: 'العروض التقديمية',
    stages: 'KS1 – KS4 · Years 1–11',
    stagesAr: 'المراحل 1–4 · الصفوف 1–11',
    categoriesNote: 'Categories 2, 4, 6 & 8 · 24 Quests',
    categoriesNoteAr: 'الفئات 2، 4، 6، 8 · 24 مهمة',
    tools: 'PowerPoint, Google Slides, Keynote, Canva Decks, or narrated multimedia',
    toolsAr: 'PowerPoint أو Google Slides أو Keynote أو العروض التفاعلية المصوّرة',
    desc: 'Narrated cultural stories, hyperlinked gallery tours, UX briefs, and heritage innovation strategies.',
    descAr: 'قصص ثقافية مسموعة، جولات افتراضية تفاعلية، دراسات تحليلية واستراتيجيات حفظ التراث.',
    image: COMPETITION_VISUALS.trackPresentation,
    imageAlt: 'Students presenting an illustrated showcase about Qatari pearling dhows and heritage architecture',
    imageAltAr: 'طلاب يقدمون عرضاً تفاعلياً حول تراث الغوص والعمارة القطرية',
  },
  {
    skill: 'Programming',
    nameAr: 'البرمجة',
    stages: 'KS2 – KS4 · Years 3–11',
    stagesAr: 'المراحل 2–4 · الصفوف 3–11',
    categoriesNote: 'Categories 5, 7 & 9 · 18 Quests · 2–3 Min Walkthrough Video',
    categoriesNoteAr: 'الفئات 5، 7، 9 · 18 مهمة · يتطلب فيديو شرح (2–3 دقائق)',
    tools: 'Scratch, MakeCode, Python, HTML/CSS/JavaScript, C#, Java, or SQL',
    toolsAr: 'Scratch أو MakeCode أو Python أو HTML/CSS/JS أو C# أو Java أو SQL',
    desc: 'Block-based simulations, interactive web guides, box-office prototypes, and full-stack heritage tools.',
    descAr: 'محاكاة برمجية باللبنات، أدلة ويب تفاعلية، تطبيقات حجز التذاكر وأنظمة أرشفة رقمية.',
    image: COMPETITION_VISUALS.trackProgramming,
    imageAlt: 'Students collaborating at a laptop to code an interactive Qatari heritage map application',
    imageAltAr: 'طالبتان تتعاونان في برمجة تطبيق تفاعلي لخريطة المعالم التراثية القطرية',
  },
];

const RUBRIC_PILLARS = [
  {
    key: 'technical',
    title: 'Technical Mastery & Coding',
    titleAr: 'الإتقان التقني والبرمجي',
    marks: 35,
    desc: 'Execution quality, clean architecture or slide/design craftsmanship, reliability, and age-appropriate depth.',
    descAr: 'جودة التنفيذ، دقة التصميم أو الكود، سلامة التشغيل والعمق التقني المناسب للمرحلة.',
  },
  {
    key: 'heritage',
    title: 'Heritage & Field Research',
    titleAr: 'البحث الميداني والأصالة التراثية',
    marks: 25,
    desc: 'Accurate Qatari cultural detail drawn from QNL, NMoQ, QNT, or verified Qatar Digital Library archives.',
    descAr: 'دقة التفاصيل الثقافية القطرية المستمدة من الزيارة الميدانية أو أرشيف مكتبة قطر الرقمية.',
  },
  {
    key: 'design',
    title: 'Design, Creativity & Usability',
    titleAr: 'الإبداع والتصميم وتجربة المستخدم',
    marks: 25,
    desc: 'Original visual storytelling, clarity, accessibility, and engaging user or audience experience.',
    descAr: 'الأصالة في السرد البصري، وضوح العرض وسهولة الاستخدام والتفاعل.',
  },
  {
    key: 'integrity',
    title: 'Integrity, Originality & Logbook',
    titleAr: 'النزاهة وسجل التأمل والمصادر',
    marks: 15,
    desc: 'Completed Reflection Logbook, cited bibliography, and transparent disclosure of any AI assistant tools used.',
    descAr: 'إكمال سجل التأمل، توثيق المصادر، والإفصاح الشفاف عن أي أدوات ذكاء اصطناعي مستخدمة.',
  },
];

const PRIZE_TIERS = [
  {
    rank: '1st Place',
    rankAr: 'المركز الأول',
    awardsCount: 9,
    voucherQar: 600,
    subtotalQar: 5400,
    note: 'Gold winner in every category (Cats 1–9)',
    noteAr: 'فائز بالمركز الأول في كل فئة (الفئات 1–9)',
    accent: 'text-[#8C6508]',
    barBg: 'bg-[#C99A2E]',
  },
  {
    rank: '2nd Place',
    rankAr: 'المركز الثاني',
    awardsCount: 9,
    voucherQar: 400,
    subtotalQar: 3600,
    note: 'Silver winner in every category (Cats 1–9)',
    noteAr: 'فائز بالمركز الثاني في كل فئة (الفئات 1–9)',
    accent: 'text-[#0F1D3A]',
    barBg: 'bg-[#0F1D3A]',
  },
  {
    rank: '3rd Place',
    rankAr: 'المركز الثالث',
    awardsCount: 9,
    voucherQar: 200,
    subtotalQar: 1800,
    note: 'Bronze winner in every category (Cats 1–9)',
    noteAr: 'فائز بالمركز الثالث في كل فئة (الفئات 1–9)',
    accent: 'text-slate-700',
    barBg: 'bg-slate-500',
  },
];

const FEATURED_FAQ_IDS = [1, 4, 3, 6, 12];

interface CountdownTarget {
  label: string;
  labelAr: string;
  dateLabel: string;
  dateLabelAr: string;
  targetMs: number;
}

const KS_SHORT_AR: Record<KeyStage, string> = {
  KS1: 'المرحلة 1',
  KS2: 'المرحلة 2',
  KS3: 'المرحلة 3',
  KS4: 'المرحلة 4',
};

const COUNTDOWN_MILESTONES: CountdownTarget[] = [
  {
    label: 'Official Competition Launch',
    labelAr: 'الإطلاق الرسمي للمسابقة',
    dateLabel: '12 Jan 2027 · 08:00 GMT+3',
    dateLabelAr: '12 يناير 2027 · 08:00 صباحاً بتوقيت الدوحة',
    targetMs: new Date('2027-01-12T08:00:00+03:00').getTime(),
  },
  {
    label: 'Project Submission Freeze',
    labelAr: 'الموعد النهائي لتسليم المشاريع',
    dateLabel: '8 Apr 2027 · 23:59 GMT+3',
    dateLabelAr: '8 أبريل 2027 · 23:59 بتوقيت الدوحة',
    targetMs: new Date('2027-04-08T23:59:00+03:00').getTime(),
  },
  {
    label: 'Grand Finale & Awards Gala (Newton International Academy Lusail)',
    labelAr: 'الحفل الختامي وتوزيع الجوائز (أكاديمية نيوتن العالمية — لوسيل)',
    dateLabel: '29 Apr 2027 · 09:00 GMT+3',
    dateLabelAr: '29 أبريل 2027 · 09:00 صباحاً بتوقيت الدوحة',
    targetMs: new Date('2027-04-29T09:00:00+03:00').getTime(),
  },
];

function getNextCountdown(nowMs: number) {
  const upcoming =
    COUNTDOWN_MILESTONES.find((m) => m.targetMs > nowMs) ??
    COUNTDOWN_MILESTONES[COUNTDOWN_MILESTONES.length - 1];
  const diff = Math.max(0, upcoming.targetMs - nowMs);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  return { milestone: upcoming, days, hours, minutes, isCompleted: diff === 0 };
}

function renderStageIcon(iconKey: PublicTimelineStage['iconKey']) {
  switch (iconKey) {
    case 'launch':
      return <Rocket className="w-4 h-4 text-[#A87B0A]" />;
    case 'research':
      return <Landmark className="w-4 h-4 text-[#A87B0A]" />;
    case 'submission':
      return <Upload className="w-4 h-4 text-[#A87B0A]" />;
    case 'finale':
      return <Trophy className="w-4 h-4 text-[#A87B0A]" />;
  }
}

function renderTrackIcon(skill: CategoryName, className = 'w-5 h-5 text-[#A87B0A]') {
  if (skill === 'Graphic Design') return <Palette className={className} />;
  if (skill === 'Presentation') return <Presentation className={className} />;
  return <Code2 className={className} />;
}

function getToolRecommendation(catName: CategoryName, ks: KeyStage, lang: 'en' | 'ar'): string {
  if (catName === 'Graphic Design') {
    return lang === 'ar'
      ? 'Canva أو Adobe Express أو Inkscape أو أدوات الرسم الرقمي'
      : 'Canva, Adobe Express, Inkscape, or digital illustration';
  }
  if (catName === 'Presentation') {
    return lang === 'ar'
      ? 'PowerPoint أو Google Slides أو Keynote أو العروض التفاعلية'
      : 'PowerPoint, Google Slides, Keynote, or interactive decks';
  }
  if (ks === 'KS2') {
    return lang === 'ar'
      ? 'Scratch أو MakeCode (مع فيديو شرح 2–3 دقائق)'
      : 'Scratch or MakeCode (+ 2–3 min walkthrough video)';
  }
  return lang === 'ar'
    ? 'Python أو HTML/CSS/JS أو C# أو Java أو SQL (مع فيديو شرح 2–3 دقائق)'
    : 'Python, HTML/CSS/JS, C#, Java, or SQL (+ 2–3 min walkthrough video)';
}

function toTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function HomeHub({
  phases,
  onNavigate,
  onExploreLandmark,
  onExploreTrack,
  onOpenGalaTab,
}: HomeHubProps) {
  const { lang, t } = useLanguage();
  const [heroImgError, setHeroImgError] = useState(false);
  const [failedLandmarks, setFailedLandmarks] = useState<Record<string, boolean>>({});
  const [selectedYear, setSelectedYear] = useState<number>(4);
  const [openFaqId, setOpenFaqId] = useState<number | null>(FEATURED_FAQ_IDS[0]);
  const [showAllFaqs, setShowAllFaqs] = useState(false);
  const [openGlossaryCode, setOpenGlossaryCode] = useState<WitnessCode | null>(null);
  const [showMatchmaker, setShowMatchmaker] = useState(false);
  const [showRubricModal, setShowRubricModal] = useState(false);
  const [passportLandmark, setPassportLandmark] = useState<WitnessCode | null>(null);
  const [showBadgeModal, setShowBadgeModal] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [coordinatorsByCampus, setCoordinatorsByCampus] = useState<
    Record<string, CampusCoordinatorEntry>
  >({});

  const publicStages = getPublicTimelineStages(phases);

  // Live countdown ticker (updates every minute to stay light on CPU)
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // One-time quota-efficient load of public announcements published by faculty/admin
  useEffect(() => {
    let active = true;
    const loadAnnouncements = async () => {
      try {
        const snap = await getDocs(query(collection(db, 'announcements'), limit(12)));
        if (!active) return;
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementRecord, 'id'>) }))
          .sort((a, b) => {
            if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
            return toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt);
          })
          .slice(0, 3);
        setAnnouncements(rows);
      } catch {
        // Non-blocking fallback when offline or empty
      }
    };
    void loadAnnouncements();

    const loadCoordinators = async () => {
      try {
        const snap = await getDoc(doc(db, 'config', 'coordinators'));
        if (!active || !snap.exists()) return;
        const data = snap.data() as CoordinatorsConfigDoc;
        if (data.entries && typeof data.entries === 'object') {
          setCoordinatorsByCampus(data.entries);
        }
      } catch {
        // Non-blocking fallback to default campus computing desk contacts
      }
    };
    void loadCoordinators();

    return () => {
      active = false;
    };
  }, []);

  const countdown = useMemo(() => getNextCountdown(nowMs), [nowMs]);

  const selectedYearObj =
    YEAR_OPTIONS.find((y) => y.year === selectedYear) ?? YEAR_OPTIONS[3];
  const eligibleCategories = useMemo(
    () => CATEGORIES.filter((c) => c.ks === selectedYearObj.ks),
    [selectedYearObj.ks],
  );
  const featuredFaqs = useMemo(
    () =>
      FEATURED_FAQ_IDS.map((id) => FAQS.find((f) => f.id === id)).filter(
        (f): f is NonNullable<typeof f> => Boolean(f),
      ),
    [],
  );
  const visibleFaqs = showAllFaqs ? FAQS : featuredFaqs;

  const metrics = [
    { value: '10', label: t('Newton Campuses', 'فروع مدارس نيوتن') },
    { value: '54', label: t('Curated Quests', 'مهمة تراثية رقمية') },
    { value: t('KS1–4', 'المراحل 1–4'), label: t('Years 1 to 11', 'الصفوف 1 إلى 11') },
    { value: t('10,800 QAR', '10,800 ر.ق'), label: t('27 Fnac Prize Vouchers', '27 قسيمة جوائز فناك') },
  ];

  const handleOpenTrack = (ks: KeyStage | 'ALL', skill: CategoryName | 'ALL') => {
    if (onExploreTrack) {
      onExploreTrack(ks, skill);
    } else {
      onNavigate('quests');
    }
  };

  return (
    <div className="w-full">
      {/* Editorial Architectural Split Hero */}
      <section className="border-b border-slate-200/80 bg-white/74 backdrop-blur-[1px]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Copy Column */}
            <div className="lg:col-span-6 flex flex-col justify-center gap-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold tracking-wider text-[#A87B0A]">
                  {t(
                    'Qatar National Vision 2030 · Key Stages 1–4 · Software-Agnostic',
                    'رؤية قطر الوطنية 2030 · المراحل الدراسية 1–4 · مفتوحة لجميع البرامج',
                  )}
                </p>

                <h1 className="font-serif text-[32px] sm:text-[41px] font-bold text-[#0F1D3A] leading-[1.12] tracking-tight">
                  {t(
                    'The Witnesses: A Digital Journey Through Heritage',
                    'الشهود: رحلة رقمية في رحاب التراث القطري',
                  )}
                </h1>

                <p className="text-base text-slate-600 leading-normal">
                  {t(
                    'Inspired by our founders, the late Dr. Jabr Al Noaimi and CEO Mrs. Afaf Al Ma’adeed, students from Years 1 to 11 across all ten Newton Group campuses explore three iconic Qatari cultural landmarks and author an original digital artefact.',
                    'استلهاماً من مسيرة مؤسسينا الراحل د. جبر النعيمي والرئيسة التنفيذية السيدة عفاف المعاضيد، ينطلق طلاب الصفوف 1 إلى 11 في فروع مدارس نيوتن العشرة لاستكشاف ثلاثة معالم ثقافية قطرية وتصميم مشاريع رقمية أصيلة.',
                  )}
                </p>

                <div className="flex justify-center">
                  <blockquote className="ml-0 pl-[1px] py-2 w-fit max-w-full border-y border-slate-200 text-sm italic font-serif text-[#0F1D3A] text-center">
                    {t(
                      '“An international community of learners striving for excellence and celebrating success.”',
                      '«مجتمع دولي من المتعلمين يسعى نحو التميز ويحتفي بالنجاح.»',
                    )}
                  </blockquote>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('student')}
                  className="inline-flex items-center gap-2.5 px-5 sm:px-6 py-3 text-sm font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t('Student Login & Register', 'دخول وتسجيل الطلاب')}</span>
                  <ArrowRight className="w-4 h-4 text-[#EAD7A4] rtl:rotate-180" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('quests')}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-3 text-sm font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-[#B8860B]" />
                  <span>{t('Explore 54 Quests', 'استكشف 54 مهمة')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPassportLandmark('QNL')}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F1D3A] hover:text-[#A87B0A] underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#B8860B]" />
                  <span>{t('Field Passport (A4)', 'جواز البحث الميداني (A4)')}</span>
                </button>
              </div>
            </div>

            {/* Right Official Competition Stacked Logo Showcase */}
            <div className="lg:col-span-6 flex">
              <div className="relative w-full min-h-[290px] lg:min-h-0 lg:h-full rounded-xl overflow-hidden border border-[#C99A2E]/45 bg-gradient-to-b from-[#FDFBF7] via-white to-[#F4F7FB] flex flex-col justify-between">
                {/* Subtle Architectural Corner Hairlines */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-3.5 left-3.5 w-4 h-4 border-t border-l border-[#C99A2E]/60"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-3.5 right-3.5 w-4 h-4 border-t border-r border-[#C99A2E]/60"
                />

                <div className="flex-1 flex items-center justify-center p-4 sm:p-5 lg:p-6">
                  {!heroImgError ? (
                    <img
                      src={LOGO_STACKED}
                      alt={t(
                        'The Witnesses — A Digital Journey Through Heritage official competition emblem',
                        'شعار مسابقة الشهود — رحلة رقمية في رحاب التراث القطري',
                      )}
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgError(true)}
                      className="max-h-[340px] sm:max-h-[390px] lg:max-h-[430px] w-full object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-center">
                      <Landmark className="w-12 h-12 text-[#B8860B] mb-3" />
                      <p className="font-serif text-2xl font-bold text-[#0F1D3A]">
                        {t('The Witnesses', 'الشهود')}
                      </p>
                      <p className="text-xs tracking-widest uppercase text-[#8C6508] mt-1">
                        {t('A Digital Journey Through Heritage', 'رحلة رقمية في رحاب التراث')}
                      </p>
                    </div>
                  )}
                </div>

                <div className="bg-[#0F1D3A] border-t-2 border-[#C99A2E] px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-lg bg-white border border-[#C99A2E]/70 p-1 flex items-center justify-center shrink-0">
                      <img
                        src={SCHOOL_LOGO_NIS}
                        alt={t(
                          'Newton International School West Bay crest',
                          'شعار مدرسة نيوتن الدولية — الخليج الغربي',
                        )}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-[13px] text-[#EAD7A4] font-semibold tracking-wide leading-snug">
                        {t(
                          'The 5th Annual Computing Competition',
                          'المسابقة السنوية الخامسة للحوسبة',
                        )}
                      </p>
                      <p className="text-xs text-slate-200 leading-snug mt-0.5">
                        {t(
                          'Hosted by Newton International School West Bay',
                          'باستضافة مدرسة نيوتن الدولية — الخليج الغربي',
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Full-Width Quantitative Proof Strip */}
          <div className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
            {metrics.map((m) => (
              <div key={m.label}>
                <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#0F1D3A] tabular-nums">
                  {m.value}
                </p>
                <p className="text-xs text-slate-600 mt-1">{m.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live Milestone Countdown & Latest Official Announcements Bar */}
      <section className="bg-[#0F1D3A] text-white border-b-2 border-[#C99A2E]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Left: Live Milestone Countdown */}
            <div className="lg:col-span-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 lg:pe-6 lg:border-e lg:border-white/15">
              <div className="space-y-1">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#EAD7A4]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{t('Next Competition Milestone', 'المحطة القادمة في المسابقة')}</span>
                </p>
                <p className="font-serif text-lg sm:text-xl font-bold text-white leading-snug">
                  {lang === 'ar' ? countdown.milestone.labelAr : countdown.milestone.label}
                </p>
                <p className="text-xs text-slate-300 font-mono tabular-nums">
                  {lang === 'ar' ? countdown.milestone.dateLabelAr : countdown.milestone.dateLabel}
                </p>
              </div>

              <div className="flex items-center gap-4 shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-white/10">
                {[
                  { val: String(countdown.days).padStart(2, '0'), unit: t('Days', 'يوم') },
                  { val: String(countdown.hours).padStart(2, '0'), unit: t('Hours', 'ساعة') },
                  { val: String(countdown.minutes).padStart(2, '0'), unit: t('Mins', 'دقيقة') },
                ].map((unit, idx) => (
                  <div key={unit.unit} className="flex items-center gap-4">
                    <div className="text-center">
                      <p className="font-mono text-2xl sm:text-3xl font-bold text-[#EAD7A4] tabular-nums leading-none">
                        {unit.val}
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-slate-300 mt-1">
                        {unit.unit}
                      </p>
                    </div>
                    {idx < 2 && (
                      <span aria-hidden="true" className="text-white/25 text-xl font-light">
                        :
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Live Official Announcements Feed (or Competition Notice) */}
            <div className="lg:col-span-6 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#EAD7A4]">
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>{t('Latest Official Updates', 'أحدث الإعلانات الرسمية')}</span>
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('resources')}
                  className="text-[11px] font-semibold text-slate-200 hover:text-[#EAD7A4] underline underline-offset-4 cursor-pointer"
                >
                  {t('Open Official Packs', 'فتح الحزم الرسمية')}
                </button>
              </div>

              {announcements.length > 0 ? (
                <div className="divide-y divide-white/10">
                  {announcements.map((ann) => (
                    <div key={ann.id} className="py-2 first:pt-0 last:pb-0">
                      <p className="text-xs font-semibold text-white">
                        {lang === 'ar' && ann.titleAr ? ann.titleAr : ann.title}
                        {ann.pinned && (
                          <span className="text-[#EAD7A4] font-normal ms-2">
                            · {t('Pinned', 'مثبّت')}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-300 line-clamp-1 mt-0.5">
                        {lang === 'ar' && ann.bodyAr ? ann.bodyAr : ann.body}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-200 leading-relaxed space-y-1">
                  <p className="font-semibold text-white">
                    {t(
                      'Open to Years 1–11 across all 10 Newton Group Schools — Solo or Teams of up to 3 Pupils',
                      'مفتوحة لطلاب الصفوف 1–11 في جميع فروع مدارس نيوتن العشرة — فردياً أو في فرق حتى 3 طلاب',
                    )}
                  </p>
                  <p className="text-slate-300">
                    {t(
                      'Submissions freeze on 8 April 2027 (23:59 GMT+3) ahead of the Grand Finale Gala at Newton International Academy Lusail on 29 April 2027.',
                      'يُغلق باب التسليم في 8 أبريل 2027 الساعة 23:59 بتوقيت الدوحة، ويُقام الحفل الختامي في أكاديمية نيوتن لوسيل يوم 29 أبريل 2027.',
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 01. Three Cultural Landmarks Curatorial Showcase */}
      <section className="py-16 bg-[#F8FAFC]/76 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold tracking-wider text-[#A87B0A] mb-2">
              {t('01. Three Cultural Witnesses', '01. ثلاثة معالم وطنية شاهدة')}
            </p>
            <h2 className="font-serif text-3xl font-bold text-[#0F1D3A]">
              {t(
                'Choose One of Qatar’s Three Iconic Places',
                'اختر أحد المعالم القطرية الثلاثة لرحلتك البحثية',
              )}
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              {t(
                'Every Key Stage features tailored quests split evenly across Qatar National Library, National Museum of Qatar, and Qatar National Theatre.',
                'تتضمن كل مرحلة دراسية مهمات متخصصة موزعة بالتساوي بين مكتبة قطر الوطنية ومتحف قطر الوطني ومسرح قطر الوطني.',
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {LANDMARKS.map((landmark) => {
              const glossaryPack = HERITAGE_GLOSSARY_BY_LANDMARK[landmark.code];
              const glossaryOpen = openGlossaryCode === landmark.code;
              return (
                <article
                  key={landmark.code}
                  className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div>
                    <div className="aspect-[4/3] bg-[#0F1D3A] overflow-hidden relative">
                      {!failedLandmarks[landmark.code] ? (
                        <img
                          src={landmark.image}
                          alt={lang === 'ar' ? landmark.nameAr : landmark.name}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedLandmarks((prev) => ({ ...prev, [landmark.code]: true }))
                          }
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white">
                          <Landmark className="w-9 h-9 text-[#EAD7A4] mb-2" />
                          <p className="font-serif text-base">{landmark.name}</p>
                        </div>
                      )}
                    </div>

                    <div className="p-6 space-y-3">
                      <p className="text-xs text-slate-500">
                        <span>{landmark.code}</span>
                        <span aria-hidden="true" className="mx-1.5">
                          ·
                        </span>
                        <span>{lang === 'ar' ? landmark.subtitleAr : landmark.subtitle}</span>
                      </p>

                      <h3 className="font-serif text-xl font-bold text-[#0F1D3A]">
                        {lang === 'ar' ? landmark.nameAr : landmark.name}
                      </h3>

                      <p className="text-sm text-slate-600 leading-relaxed">
                        {lang === 'ar' ? landmark.descriptionAr : landmark.description}
                      </p>

                      <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                        {(lang === 'ar' ? landmark.focusThemesAr : landmark.focusThemes).join(' · ')}
                      </p>

                      {/* Expandable Bilingual Qatari Heritage Mini-Glossary & Digital Parity Starters */}
                      <div className="pt-2">
                        <button
                          type="button"
                          aria-expanded={glossaryOpen}
                          onClick={() =>
                            setOpenGlossaryCode(glossaryOpen ? null : landmark.code)
                          }
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF6EC]/85 border border-[#C99A2E]/45 text-xs font-semibold text-[#0F1D3A] hover:bg-[#F3E9CE] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Globe className="w-3.5 h-3.5 text-[#A87B0A] shrink-0" />
                            <span>
                              {t(
                                'Heritage Mini-Glossary & Virtual Archive',
                                'معجم التراث والأرشيف الرقمي المتكافئ',
                              )}
                            </span>
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-[#A87B0A] shrink-0 transition-transform ${
                              glossaryOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {glossaryOpen && (
                          <div className="mt-2.5 p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-3 text-xs">
                            <p className="text-[11px] text-slate-600 leading-relaxed">
                              {lang === 'ar' ? glossaryPack.parityNoteAr : glossaryPack.parityNoteEn}
                            </p>
                            <dl className="space-y-2 divide-y divide-slate-200/80">
                              {glossaryPack.terms.map((item) => (
                                <div key={item.termEn} className="pt-2 first:pt-0">
                                  <dt className="font-bold text-[#0F1D3A] flex flex-wrap items-baseline justify-between gap-1">
                                    <span>{lang === 'ar' ? item.termAr : item.termEn}</span>
                                    <span className="text-[10.5px] font-medium text-[#8C6508]">
                                      {lang === 'ar' ? item.termEn : item.termAr}
                                    </span>
                                  </dt>
                                  <dd className="text-[11.5px] text-slate-600 leading-relaxed mt-0.5">
                                    {lang === 'ar' ? item.defAr : item.defEn}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                            <div className="pt-2 border-t border-slate-200 flex flex-col gap-1.5">
                              <a
                                href={glossaryPack.virtualArchiveUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-md bg-white border border-[#C99A2E]/45 text-[11px] font-semibold text-[#0F1D3A] hover:bg-[#FAF6EC]"
                              >
                                <span>
                                  {lang === 'ar'
                                    ? glossaryPack.virtualArchiveLabelAr
                                    : glossaryPack.virtualArchiveLabelEn}
                                </span>
                                <ExternalLink className="w-3 h-3 text-[#A87B0A] shrink-0" />
                              </a>
                              <a
                                href={glossaryPack.secondaryLinkUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-md bg-white border border-slate-200 text-[11px] font-medium text-slate-700 hover:text-[#0F1D3A]"
                              >
                                <span>
                                  {lang === 'ar'
                                    ? glossaryPack.secondaryLinkLabelAr
                                    : glossaryPack.secondaryLinkLabelEn}
                                </span>
                                <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                              </a>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-6 pb-6 space-y-2">
                    <button
                      type="button"
                      onClick={() => onExploreLandmark(landmark.code)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#0F1D3A] hover:text-white hover:border-[#0F1D3A] transition-colors cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>
                        {t(`View 18 ${landmark.code} Quests`, `استعرض 18 مهمة لـ ${landmark.nameAr}`)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPassportLandmark(landmark.code)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[11px] font-semibold text-[#8C6508] bg-[#FAF6EC]/70 border border-[#C99A2E]/40 rounded-lg hover:bg-[#F3E9CE] transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>
                        {t(
                          `Print ${landmark.code} Field Passport (A4)`,
                          `طباعة جواز البحث الميداني (${landmark.code})`,
                        )}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 02. Interactive "Find Your Track" & 3 Main Competition Categories */}
      <section className="py-16 bg-white/78 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-[#A87B0A] mb-2">
                {t('02. Competition Tracks & Year Group Finder', '02. المسارات الرئيسية واختيار الصف الدراسي')}
              </p>
              <h2 className="font-serif text-3xl font-bold text-[#0F1D3A]">
                {t(
                  'Three Main Tracks Across Key Stages 1 to 4',
                  'ثلاثة مسارات رئيسية عبر المراحل الدراسية 1 إلى 4',
                )}
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                {t(
                  'Select a student’s Year Group below to immediately see their eligible competition categories, accepted software tools, and jump directly into their quests.',
                  'اختر الصف الدراسي للطالب أدناه للتعرف فوراً على الفئات المتاحة والأدوات المقبولة والانتقال مباشرة إلى المهمات المناسبة.',
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
              <button
                type="button"
                onClick={() => setShowMatchmaker(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#EAD7A4]" />
                <span>{t('60-Second Quest Matchmaker', 'مكتشف المهمة المثالية (60 ثانية)')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenTrack('ALL', 'ALL')}
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F1D3A] hover:text-[#A87B0A] underline underline-offset-4 cursor-pointer"
              >
                <span>{t('Browse All 54 Quests', 'تصفح جميع المهمات الـ54')}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
              </button>
            </div>
          </div>

          {/* Interactive Year Group Selector (Years 1–11) */}
          <div className="space-y-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <p className="text-xs font-semibold text-[#0F1D3A]">
                  {t('Select Your Year Group (Years 1–11):', 'اختر صفك الدراسي (الصفوف 1–11):')}
                </p>
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-[#0F1D3A]">
                    {lang === 'ar'
                      ? KEY_STAGE_META[selectedYearObj.ks].titleAr
                      : KEY_STAGE_META[selectedYearObj.ks].title}
                  </span>
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                  <span>
                    {lang === 'ar'
                      ? KEY_STAGE_META[selectedYearObj.ks].yearsAr
                      : KEY_STAGE_META[selectedYearObj.ks].years}
                  </span>
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                  <span className="text-[#8C6508] font-semibold">
                    {t(
                      `${eligibleCategories.length} Eligible Categories`,
                      `${eligibleCategories.length} فئات متاحة`,
                    )}
                  </span>
                </p>
              </div>

              <div
                role="tablist"
                aria-label={t('Select Year Group', 'اختيار الصف الدراسي')}
                className="flex flex-wrap gap-1.5 p-1.5 bg-[#F4F7FB] border border-slate-200 rounded-xl"
              >
                {YEAR_OPTIONS.map((yr) => {
                  const active = yr.year === selectedYear;
                  return (
                    <button
                      key={yr.year}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedYear(yr.year)}
                      className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F1D3A] text-white shadow-sm'
                          : 'text-slate-700 hover:bg-white hover:text-[#0F1D3A]'
                      }`}
                    >
                      {lang === 'ar' ? yr.labelAr : yr.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Eligible Categories Output for Selected Year */}
            <div
              className={`grid grid-cols-1 gap-5 ${
                eligibleCategories.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'
              }`}
            >
              {eligibleCategories.map((cat) => {
                const needsWalkthrough = cat.name === 'Programming';
                return (
                  <div
                    key={cat.num}
                    className="bg-[#FAF6EC]/70 border border-[#C99A2E]/45 rounded-xl p-6 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold text-[#8C6508]">
                          {t(`Category ${cat.num} · ${cat.ks}`, `الفئة ${cat.num} · ${KS_SHORT_AR[cat.ks]}`)}
                        </span>
                        {renderTrackIcon(cat.name, 'w-4 h-4 text-[#A87B0A]')}
                      </div>
                      <h3 className="font-serif text-xl font-bold text-[#0F1D3A]">
                        {lang === 'ar' ? cat.nameAr : cat.name}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        <strong className="text-[#0F1D3A]">
                          {t('Accepted tools:', 'الأدوات المقبولة:')}
                        </strong>{' '}
                        {getToolRecommendation(cat.name, cat.ks, lang)}
                      </p>
                      <p className="text-[11px] text-slate-500 pt-2 border-t border-[#C99A2E]/25">
                        {needsWalkthrough
                          ? t(
                              '6 Quests (QNL, NMoQ, QNT) · Requires 2–3 min walkthrough video + 15-mark Logbook',
                              '6 مهمات (المكتبة، المتحف، المسرح) · يتطلب فيديو شرح (2–3 دقائق) + سجل التأمل',
                            )
                          : t(
                              '6 Quests (QNL, NMoQ, QNT) · Deliverable file + 15-mark Reflection Logbook',
                              '6 مهمات (المكتبة، المتحف، المسرح) · ملف المشروع + سجل التأمل (15 درجة)',
                            )}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenTrack(cat.ks, cat.name)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
                    >
                      <span>
                        {t(
                          `Explore ${cat.ks} ${cat.name} Quests`,
                          `استعرض مهمات ${cat.nameAr} (${KS_SHORT_AR[cat.ks]})`,
                        )}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#EAD7A4] rtl:rotate-180" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3 Main Tracks Visual Photographic Showcase */}
          <div className="pt-8 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-7">
            {MAIN_TRACKS.map((track) => (
              <article
                key={track.skill}
                className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div>
                  <EditorialImage
                    src={track.image}
                    alt={lang === 'ar' ? track.imageAltAr : track.imageAlt}
                    aspectClass="aspect-[4/3]"
                    imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
                    fallbackTitle={lang === 'ar' ? track.nameAr : track.skill}
                  />
                  <div className="p-6 space-y-2.5">
                    <p className="text-xs font-semibold text-[#8C6508]">
                      {lang === 'ar' ? track.stagesAr : track.stages}
                    </p>
                    <div className="flex items-center gap-2">
                      {renderTrackIcon(track.skill, 'w-4 h-4 text-[#A87B0A] shrink-0')}
                      <h3 className="font-serif text-xl font-bold text-[#0F1D3A]">
                        {lang === 'ar' ? track.nameAr : track.skill}
                      </h3>
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {lang === 'ar' ? track.descAr : track.desc}
                    </p>
                    <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                      {lang === 'ar' ? track.categoriesNoteAr : track.categoriesNote}
                    </p>
                  </div>
                </div>
                <div className="px-6 pb-6">
                  <button
                    type="button"
                    onClick={() => handleOpenTrack('ALL', track.skill)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#0F1D3A] hover:text-white hover:border-[#0F1D3A] transition-colors cursor-pointer"
                  >
                    <span>
                      {t(`View all ${track.skill} quests`, `عرض جميع مهمات ${track.nameAr}`)}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 03. 4-Step "How to Participate" Journey */}
      <section className="py-16 bg-[#F8FAFC]/76 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-3">
              <p className="text-xs font-semibold tracking-wider text-[#A87B0A]">
                {t('03. How to Participate', '03. خطوات المشاركة في المسابقة')}
              </p>
              <h2 className="font-serif text-3xl font-bold text-[#0F1D3A] text-balance">
                {t(
                  'From Registration to the Grand Finale in Four Steps',
                  'من التسجيل إلى الحفل الختامي في أربع خطوات واضحة',
                )}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
                {t(
                  'Every student steps into the role of an Accredited Digital Archivist—sketching primary observations in their Field Guide, authoring an original digital project in their preferred software, and logging their creative journey for Newton Group judges.',
                  'يخوض كل طالب تجربة المؤرخ الرقمي المعتمد، بدءاً من تدوين الملاحظات الميدانية والرسومات في الدليل الميداني، مروراً بتصميم مشروعه الرقمي بالبرنامج الذي يفضله، وصولاً إلى توثيق رحلته في سجل التأمل.',
                )}
              </p>
            </div>

            <div className="lg:col-span-6">
              <EditorialImage
                src={COMPETITION_VISUALS.digitalArchivistDesk}
                alt={t(
                  'Student Digital Archivist workspace with heritage field notebook, desert rose and dhow sketches, laptop presentation, and maroon Witness ID lanyard',
                  'مكتب المؤرخ الرقمي للطالب ويظهر فيه دفتر الملاحظات الميدانية ورسومات وردة الصحراء والمحمل التقليدي وبطاقة الشاهد والحاسوب المحمول',
                )}
                aspectClass="aspect-[16/9]"
                className="rounded-xl overflow-hidden border border-[#C99A2E]/40"
                overlayKicker={t('The Digital Archivist Toolkit', 'عدة المؤرخ الرقمي')}
                overlayTitle={t(
                  'Field Guide Sketches · Original Project · 15-Mark Reflection Logbook',
                  'رسومات الدليل الميداني · المشروع الرقمي الأصيل · سجل التأمل (15 درجة)',
                )}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                num: '01',
                icon: IdCard,
                title: t('Register & Get Witness ID', 'التسجيل وإصدار بطاقة الشاهد'),
                body: t(
                  'Create your Student Hub account solo or in a team of up to 3 pupils, select your quest, and submit parent consent to receive your official Witness ID.',
                  'أنشئ حسابك في بوابة الطالب فردياً أو ضمن فريق حتى 3 طلاب، اختر مهمتك، وقدّم موافقة ولي الأمر لإصدار بطاقة الشاهد الرسمية.',
                ),
              },
              {
                num: '02',
                icon: Landmark,
                title: t('Explore a Qatari Landmark', 'استكشاف أحد المعالم القطرية'),
                body: t(
                  'Visit QNL, NMoQ, or QNT with your family (or explore the Qatar Digital Library and 20-min curatorial masterclasses) to gather authentic heritage notes.',
                  'قم بزيارة المكتبة الوطنية أو المتحف الوطني أو المسرح الوطني برفقة أسرتك (أو استكشف مكتبة قطر الرقمية والدروس التوجيهية) لجمع الملاحظات التراثية.',
                ),
              },
              {
                num: '03',
                icon: BookOpen,
                title: t('Build & Log Your Journey', 'التصميم وتوثيق سجل التأمل'),
                body: t(
                  'Author your original artefact using any software. Responsible AI assistance is welcome for learning and debugging when transparently logged in your 15-mark Logbook.',
                  'صمّم مشروعك بأي أداة تفضلها، مع إمكانية الاستعانة بالذكاء الاصطناعي بشكل مسؤول عند توثيقه بشفافية في سجل التأمل (15 درجة).',
                ),
              },
              {
                num: '04',
                icon: Trophy,
                title: t('Upload & Celebrate in Lusail', 'التسليم والحفل الختامي في لوسيل'),
                body: t(
                  'Upload your project into your School → Category → Key Stage folder before 8 April 2027 (23:59 GMT+3). Finalists showcase live at Newton International Academy Lusail on 29 April 2027.',
                  'ارفع مشروعك في مجلد مدرستك وفئتك ومرحلتك قبل 8 أبريل 2027، ويُكرَّم المتأهلون على مسرح أكاديمية نيوتن العالمية — لوسيل يوم 29 أبريل 2027.',
                ),
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <article
                  key={step.num}
                  className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#A87B0A] tracking-wider">
                        {t(`STEP ${step.num}`, `الخطوة ${step.num}`)}
                      </span>
                      <Icon className="w-4 h-4 text-[#0F1D3A]" />
                    </div>
                    <h3 className="font-serif text-lg font-bold text-[#0F1D3A] leading-snug">
                      {step.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{step.body}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 04. 100-Mark Judging Rubric & QAR 10,800 Statutory Prize Purse */}
      <section className="py-16 bg-white/78 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-[#A87B0A] mb-2">
                {t('04. Assessment & Awards', '04. معيار التحكيم والجوائز الرسمية')}
              </p>
              <h2 className="font-serif text-3xl font-bold text-[#0F1D3A]">
                {t(
                  '100-Mark Judging Rubric & QAR 10,800 Statutory Prize Purse',
                  'معيار التحكيم (100 درجة) وميزانية الجوائز الرسمية (10,800 ر.ق)',
                )}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowRubricModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors self-start sm:self-auto cursor-pointer shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#EAD7A4]" />
              <span>{t('Try 100-Mark Score Estimator', 'جرّب محاكي التقييم (100 درجة)')}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Column: 100-Mark Judging Rubric Card with Genuine Student & Faculty Stage Photo */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <EditorialImage
                src={COMPETITION_VISUALS.ceremonySecondaryFinale}
                alt={t(
                  'Newton Group student laureates, school leaders, and Computing teachers celebrating with crystal shields and certificates on stage',
                  'الطلاب الفائزون وقيادات ومعلمو مدارس نيوتن يحتفلون بالدروع الكريستالية والشهادات على مسرح الحفل الختامي',
                )}
                aspectClass="aspect-[16/10]"
                imgClassName="object-[50%_4%]"
                overlayKicker={t(
                  'Cross-Campus Adjudication · 100 Marks',
                  'تحكيم متبادل بين الفروع · 100 درجة',
                )}
                overlayTitle={t(
                  'Celebrating Merit Across All 10 Newton Schools',
                  'تكريم التميز عبر جميع فروع مدارس نيوتن العشرة',
                )}
              />

              <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-6">
                <div className="space-y-6">
                  <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-slate-200">
                    <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#0F1D3A]">
                      {t('How Every Project Is Judged', 'كيف يتم تقييم كل مشروع')}
                    </h3>
                    <span className="font-mono text-sm font-bold text-[#A87B0A] tabular-nums shrink-0">
                      {t('100 Marks Total', '100 درجة')}
                    </span>
                  </div>

                  {/* Clean Segmented Proportional Bar */}
                  <div
                    aria-label={t('100-mark rubric distribution', 'توزيع درجات التحكيم')}
                    className="w-full h-3 rounded-full overflow-hidden flex bg-slate-100"
                  >
                    <div className="bg-[#0F1D3A] h-full" style={{ width: '35%' }} title="Technical Mastery & Coding (35)" />
                    <div className="bg-[#C99A2E] h-full" style={{ width: '25%' }} title="Heritage & Field Research (25)" />
                    <div className="bg-[#2B4373] h-full" style={{ width: '25%' }} title="Design, Creativity & Usability (25)" />
                    <div className="bg-[#8C6508] h-full" style={{ width: '15%' }} title="Integrity, Originality & Logbook (15)" />
                  </div>

                  <div className="divide-y divide-slate-200">
                    {RUBRIC_PILLARS.map((pillar) => (
                      <div key={pillar.key} className="py-3.5 first:pt-1 space-y-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="text-sm font-bold text-[#0F1D3A]">
                            {lang === 'ar' ? pillar.titleAr : pillar.title}
                          </p>
                          <span className="font-mono text-sm font-bold text-[#A87B0A] tabular-nums shrink-0">
                            {pillar.marks} / 100
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {lang === 'ar' ? pillar.descAr : pillar.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <p className="text-xs text-slate-500 pt-3 border-t border-slate-100">
                  <strong className="text-[#0F1D3A]">{t('Mastery Bands:', 'مستويات الإتقان:')}</strong>{' '}
                  {t(
                    'Exemplary (90–100) · Proficient (75–89) · Developing (60–74) · Emerging (0–59). Cross-campus moderated with zero teacher conflict of interest.',
                    'متميز (90–100) · متقن (75–89) · متطور (60–74) · ناشئ (0–59). تحكيم متبادل بين فروع نيوتن لضمان أعلى درجات الحيادية.',
                  )}
                </p>
              </div>
            </div>

            {/* Right Column: Official Statutory Prize Purse Breakdown with Teachers Ceremony Photograph */}
            <div className="lg:col-span-6 bg-[#FAF6EC]/75 border border-[#C99A2E]/50 rounded-xl overflow-hidden flex flex-col">
              <EditorialImage
                src={COMPETITION_VISUALS.galaAwards}
                alt={t(
                  'Newton Group Computing teachers and competition organisers celebrating with certificates and awards on the auditorium stage',
                  'معلمو الحوسبة ومنظمو مسابقة مدارس نيوتن يحتفلون بالشهادات والدروع التقديرية على مسرح الحفل الختامي',
                )}
                aspectClass="aspect-[16/10]"
                imgClassName="object-[50%_4%]"
                overlayKicker={t(
                  'Grand Finale Gala · 29 April 2027',
                  'الحفل الختامي الكبير · 29 أبريل 2027',
                )}
                overlayTitle={t(
                  'Newton International Academy Lusail Auditorium',
                  'مسرح أكاديمية نيوتن العالمية — لوسيل',
                )}
              />
              <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-6">
                <div className="space-y-6">
                  <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#C99A2E]/35">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#8C6508]">
                        {t('27 Fnac Qatar Gift Vouchers · Categories 1–9', '27 قسيمة هدايا من فناك قطر · الفئات 1–9')}
                      </p>
                      <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#0F1D3A] mt-1">
                        {t('Statutory Prize Breakdown', 'تفصيل الجوائز الرسمية')}
                      </h3>
                    </div>
                    <Award className="w-7 h-7 text-[#A87B0A] shrink-0" />
                  </div>

                  <div className="divide-y divide-[#C99A2E]/25">
                    {PRIZE_TIERS.map((tier, idx) => (
                      <div key={tier.rank} className="py-4 first:pt-0 space-y-2">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-2.5">
                            <span className="font-mono text-xs font-bold text-slate-400">
                              0{idx + 1}
                            </span>
                            <p className={`font-serif text-lg font-bold ${tier.accent}`}>
                              {lang === 'ar' ? tier.rankAr : tier.rank}
                            </p>
                          </div>
                          <p className="font-mono text-base font-bold text-[#0F1D3A] tabular-nums">
                            {tier.awardsCount} {t('awards', 'جوائز')} ×{' '}
                            {t(`QAR ${tier.voucherQar}`, `${tier.voucherQar} ر.ق`)}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-4 text-xs text-slate-600">
                          <span>{lang === 'ar' ? tier.noteAr : tier.note}</span>
                          <span className="font-mono font-semibold text-slate-700 tabular-nums shrink-0">
                            {t(
                              `QAR ${tier.subtotalQar.toLocaleString()}`,
                              `${tier.subtotalQar.toLocaleString()} ر.ق`,
                            )}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="pt-4 border-t-2 border-[#0F1D3A] flex flex-wrap items-baseline justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#8C6508]">
                        {t('Total Statutory Prize Purse', 'إجمالي ميزانية الجوائز الرسمية')}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {t(
                          '27 Fnac vouchers awarded live on stage at Newton International Academy Lusail',
                          '27 قسيمة فناك تُسلّم على المسرح في أكاديمية نيوتن العالمية — لوسيل',
                        )}
                      </p>
                    </div>
                    <p className="font-mono text-3xl font-bold text-[#0F1D3A] tabular-nums">
                      {t('QAR 10,800', '10,800 ر.ق')}
                    </p>
                  </div>

                  <p className="text-xs text-slate-600 pt-3 border-t border-[#C99A2E]/25">
                    {t(
                      'All finalists receive embossed Certificates of Excellence, supporting teachers receive Certificates of Professional Appreciation, and faculty judges receive Bespoke Engraved Crystal Shields.',
                      'يحصل جميع المتأهلين على شهادات تميز معتمدة، والمعلمون الداعمون على شهادات تقدير مهنية، والمحكمون على دروع كريستالية محفورة.',
                    )}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Genuine Student Laureate Gallery from Previous Annual Ceremonies */}
          <div className="mt-10 pt-8 border-t border-slate-200 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#A87B0A]">
                  {t('Ceremony Archive · Newton Group Computing Competition', 'أرشيف الحفل الختامي · مسابقة نيوتن للحوسبة')}
                </p>
                <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#0F1D3A] mt-0.5">
                  {t('Celebrating Our Student Champions on Stage', 'لحظات تكريم طلابنا الفائزين على المسرح')}
                </h3>
              </div>
              {onOpenGalaTab ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenGalaTab('programme')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] bg-white border border-slate-300 rounded-lg hover:bg-[#FAF6EC] hover:border-[#C99A2E]/60 transition-colors cursor-pointer"
                  >
                    <Ticket className="w-3.5 h-3.5 text-[#A87B0A]" />
                    <span>{t('Grand Finale Programme', 'برنامج الحفل الختامي')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenGalaTab('showcase')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
                  >
                    <Trophy className="w-3.5 h-3.5 text-[#EAD7A4]" />
                    <span>{t('Hall of Witnesses', 'قاعة الشهود')}</span>
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  {t(
                    'Real moments from the 4th Annual Computing Competition Awards Ceremony',
                    'لقطات حقيقية من حفل توزيع جوائز المسابقة السنوية الرابعة للحوسبة',
                  )}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  src: COMPETITION_VISUALS.ceremonyPrimaryWinners,
                  alt: t(
                    'Primary Newton Group students with their Computing teacher holding Certificates of Appreciation and crystal trophies on stage',
                    'طلاب المرحلة الابتدائية في مدارس نيوتن مع معلمهم يحملون شهادات التقدير والدروع الكريستالية على المسرح',
                  ),
                  objectPos: 'object-[50%_4%]',
                  kicker: t('Primary Finalists · KS1 & KS2', 'متأهلو المرحلة الابتدائية'),
                  title: t('Certificates of Appreciation & Crystal Awards', 'شهادات التقدير والدروع الكريستالية'),
                },
                {
                  src: COMPETITION_VISUALS.ceremonyAwardPresentation,
                  alt: t(
                    'Newton Group Principal presenting a 3rd Place KS2 Presentation crystal shield to a student winner on stage',
                    'مدير المدرسة يسلّم درع المركز الثالث في مسار العروض التقديمية لإحدى الطالبات الفائزات على المسرح',
                  ),
                  objectPos: 'object-top',
                  kicker: t('Stage Honours · Crystal Shield', 'تكريم المنصة · الدرع الكريستالي'),
                  title: t('Presenting Top Awards Live on Stage', 'تسليم الجوائز الكبرى على خشبة المسرح'),
                },
                {
                  src: COMPETITION_VISUALS.ceremonyStudentsStage,
                  alt: t(
                    'Newton Group award winners from across Key Stages with their Computing teachers holding crystal shields and prizes',
                    'الفائزون من مختلف المراحل الدراسية في مدارس نيوتن مع معلمي الحوسبة يحملون الدروع الكريستالية والهدايا',
                  ),
                  objectPos: 'object-[50%_10%]',
                  kicker: t('All Key Stages · Years 1–11', 'جميع المراحل الدراسية · الصفوف 1–11'),
                  title: t('Young Innovators Across Newton Campuses', 'مبدعون من مختلف فروع مدارس نيوتن'),
                },
              ].map((photo) => (
                <div
                  key={photo.src}
                  className="rounded-xl overflow-hidden border border-slate-200 bg-white group"
                >
                  <EditorialImage
                    src={photo.src}
                    alt={photo.alt}
                    aspectClass="aspect-[4/3]"
                    imgClassName={`${photo.objectPos} transition-transform duration-300 group-hover:scale-[1.03]`}
                    overlayKicker={photo.kicker}
                    overlayTitle={photo.title}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 05. 4-Stage Competition Timeline: Key Dates for Students & Parents */}
      <section className="py-16 bg-[#F8FAFC]/76 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 mb-8">
            <div>
              <p className="text-xs font-semibold tracking-wider uppercase text-[#A87B0A] mb-2">
                {t('05. Competition Timeline', '05. الجدول الزمني للمسابقة')}
              </p>
              <h2 className="font-serif text-3xl font-bold text-[#0F1D3A]">
                {t('Key Dates for Students & Parents', 'المواعيد الرئيسية للطلاب وأولياء الأمور')}
              </h2>
            </div>
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F1D3A] tabular-nums">
              <Calendar className="w-4 h-4 text-[#A87B0A] shrink-0" />
              <span>{t('2027 Schedule · Jan – Apr 2027', 'جدول 2027 · يناير – أبريل 2027')}</span>
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {publicStages.map((stage) => {
              const isDone = stage.status === 'completed';
              const isActive = stage.status === 'in-progress';

              return (
                <article
                  key={stage.step}
                  className={`rounded-xl border p-6 sm:p-7 flex flex-col justify-between transition-colors ${
                    isActive
                      ? 'bg-[#FAF6EC]/60 border-[#0F1D3A]'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="inline-flex items-center gap-2">
                        {renderStageIcon(stage.iconKey)}
                        <span className="font-mono text-xs font-semibold tracking-wider uppercase text-[#0F1D3A] tabular-nums">
                          {t(`Step ${stage.step}`, `المرحلة ${stage.step}`)}
                        </span>
                      </div>
                      {(isDone || isActive) && (
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            isDone ? 'text-emerald-700' : 'text-[#A87B0A]'
                          }`}
                        >
                          {isDone && <CheckCircle2 className="w-3.5 h-3.5" />}
                          <span>
                            {isDone
                              ? t('Completed', 'مكتملة')
                              : t('In Progress', 'جارية حالياً')}
                          </span>
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#0F1D3A]">
                        {lang === 'ar' ? stage.nameAr : stage.name}
                      </h3>
                      <p className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-[#A87B0A] tabular-nums">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>{lang === 'ar' ? stage.dateAr : stage.date}</span>
                      </p>
                    </div>

                    <p className="text-sm text-slate-600 leading-relaxed">
                      {lang === 'ar' ? stage.descAr : stage.desc}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-slate-500">
              {t(
                'Live schedule synchronised across all ten Newton Group campuses.',
                'جدول زمني مباشر متزامن عبر جميع فروع مجموعة مدارس نيوتن العشرة.',
              )}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('student')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
              >
                {t('Student Hub & Witness ID', 'بوابة الطالب وبطاقة الشاهد')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('teacher')}
                className="px-4 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-white transition-colors cursor-pointer"
              >
                {t('Teacher Schedule Editor', 'تعديل المواعيد للمعلمين')}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 06. Parent Essentials & Quick FAQ (Safeguarding, Teams & Ethical AI) */}
      <section className="py-16 bg-white/78 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left: Parent Safeguarding & Policy Pillars */}
            <div className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#A87B0A] mb-2">
                  {t('06. Parent Essentials & Safeguarding', '06. إرشادات أولياء الأمور والأسئلة الشائعة')}
                </p>
                <h2 className="font-serif text-3xl font-bold text-[#0F1D3A]">
                  {t('Built for Clarity, Safety & Ethical AI Literacy', 'واضحة وآمنة وتدعم الاستخدام المسؤول للذكاء الاصطناعي')}
                </h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  {t(
                    'Everything families need to know before registering, visiting a landmark, or submitting a digital artefact.',
                    'كل ما تحتاج الأسرة إلى معرفته قبل التسجيل أو زيارة المعالم الوطنية أو تسليم المشروع الرقمي.',
                  )}
                </p>
              </div>

              <EditorialImage
                src={COMPETITION_VISUALS.familyFieldwork}
                alt={t(
                  'Parents and children wearing Witness ID lanyards sketching notes together inside a sunlit Qatari museum gallery',
                  'أسرة وأطفال يرتدون بطاقات الشاهد ويدونون ملاحظاتهم الميدانية معاً داخل أحد المتاحف القطرية',
                )}
                aspectClass="aspect-[16/9]"
                className="rounded-xl overflow-hidden border border-slate-200"
                caption={t(
                  'Parent-supervised weekend family visits wearing official Witness ID breakaway lanyards.',
                  'زيارات عائلية بإشراف أولياء الأمور خلال عطلة نهاية الأسبوع مع ارتداء بطاقة الشاهد الرسمية.',
                )}
              />

              <div className="space-y-4 pt-2 border-t border-slate-200">
                {[
                  {
                    icon: Users,
                    title: t('Solo or Teams of Up to 3 Pupils', 'مشاركة فردية أو في فرق حتى 3 طلاب'),
                    desc: t(
                      'Students collaborate safely inside their Student Hub with a shared task board and teacher-moderated chat.',
                      'يتعاون الطلاب بأمان داخل بوابة الطالب عبر لوحة مهام مشتركة ومحادثة بإشراف المعلمين.',
                    ),
                  },
                  {
                    icon: ShieldCheck,
                    title: t('100% Parent-Supervised Visits & Digital Parity', 'زيارات بإشراف ولي الأمر وبدائل رقمية متكافئة'),
                    desc: t(
                      'All QNL, NMoQ, and QNT visits are family-led outside school hours. Pupils using Qatar Digital Library archives are judged equally.',
                      'جميع الزيارات الميدانية بإشراف الأسرة خارج الدوام، ولا يتأثر التقييم للطلاب المعتمدين على مكتبة قطر الرقمية.',
                    ),
                  },
                  {
                    icon: FileText,
                    title: t('Responsible AI Literacy Policy', 'سياسة الاستخدام المسؤول والشفاف للذكاء الاصطناعي'),
                    desc: t(
                      'Students may use AI tools to brainstorm, debug, or learn—provided they lead their own work and transparently log every AI tool in the 15-mark Logbook.',
                      'يُسمح بالاستعانة بالذكاء الاصطناعي للتعلم وتصحيح الأخطاء بشرط قيادة الطالب لمشروعه والإفصاح الشفاف في سجل التأمل.',
                    ),
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="flex items-start gap-3">
                      <Icon className="w-4 h-4 text-[#A87B0A] mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-bold text-[#0F1D3A]">{item.title}</p>
                        <p className="text-xs text-slate-600 leading-relaxed mt-0.5">{item.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {onOpenGalaTab && (
                  <button
                    type="button"
                    onClick={() => onOpenGalaTab('visit')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#EAD7A4]" />
                    <span>{t('72-Hour Family Visit Planner', 'دليل الزيارات العائلية (72 ساعة)')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('resources')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    onOpenGalaTab
                      ? 'text-[#0F1D3A] border border-slate-300 hover:bg-[#F4F7FB]'
                      : 'text-white bg-[#0F1D3A] hover:bg-[#172A52]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 text-[#B8860B]" />
                  <span>{t('Open All Official Packs', 'فتح جميع الحزم الرسمية')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('parents')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] transition-colors cursor-pointer"
                >
                  <span>{t('Full Witness ID & 14 FAQs', 'بطاقة الشاهد وجميع الأسئلة (14)')}</span>
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
              </div>
            </div>

            {/* Right: Interactive Quick FAQ Accordion with Inline Show All 14 / Top 5 Toggle */}
            <div className="lg:col-span-7 space-y-4">
              <div className="divide-y divide-slate-200 border-y border-slate-200">
                {visibleFaqs.map((faq) => {
                  const isOpen = openFaqId === faq.id;
                  return (
                    <div key={faq.id}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                        className="w-full py-4 text-start flex items-center justify-between gap-4 hover:text-[#A87B0A] transition-colors cursor-pointer"
                      >
                        <span className="font-serif text-base font-bold text-[#0F1D3A]">
                          <span className="font-mono text-xs text-[#A87B0A] me-2 tabular-nums">
                            {String(faq.id).padStart(2, '0')}.
                          </span>
                          {lang === 'ar' ? faq.qAr : faq.q}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#A87B0A] shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="pb-5 pe-6 text-sm text-slate-600 leading-relaxed">
                          {lang === 'ar' ? faq.aAr : faq.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-slate-500 tabular-nums">
                  {showAllFaqs
                    ? t('Showing all 14 official competition FAQs', 'عرض جميع الأسئلة الشائعة الرسمية (14)')
                    : t('Showing Top 5 featured FAQs of 14 official questions', 'عرض أبرز 5 أسئلة من أصل 14 سؤالاً رسمياً')}
                </p>
                <button
                  type="button"
                  onClick={() => setShowAllFaqs((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F1D3A] bg-[#FAF6EC] border border-[#C99A2E]/55 rounded-lg hover:bg-[#F3E9CE] transition-colors cursor-pointer"
                >
                  <span>
                    {showAllFaqs
                      ? t('Show Top 5 FAQs', 'عرض أبرز 5 أسئلة')
                      : t('Show All 14 FAQs', 'عرض جميع الأسئلة الـ14')}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#A87B0A] transition-transform ${
                      showAllFaqs ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 07. Participating 10 Newton Campuses Directory */}
      <section className="py-14 bg-[#F8FAFC]/76">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#A87B0A] mb-1">
                {t('07. Participating Campuses', '07. الفروع المشاركة في قطر')}
              </p>
              <h2 className="font-serif text-2xl font-bold text-[#0F1D3A]">
                {t('All 10 Newton Group Schools in Qatar', 'جميع فروع مجموعة مدارس نيوتن العشرة')}
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              {t(
                'Hosted by Newton International School West Bay · All 10 Newton Group Campuses',
                'باستضافة مدرسة نيوتن الدولية — الخليج الغربي · جميع فروع مجموعة مدارس نيوتن العشرة',
              )}
            </p>
          </div>

          {/* Combined Ceremonial Brand Lockup: Newton Group + The Witnesses + NIS West Bay */}
          <div className="mb-8 rounded-2xl overflow-hidden border border-[#C99A2E]/50 bg-white shadow-xs">
            <div className="h-1 w-full bg-gradient-to-r from-[#0F1D3A] via-[#C99A2E] to-[#0F1D3A]" />

            <div className="relative px-6 sm:px-10 py-8 sm:py-10 bg-gradient-to-b from-white via-white to-[#FAF6EC]/55">
              {/* Subtle geometric architectural corner brackets */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 border border-[#C99A2E]/20 rounded-xl"
              />

              <div className="relative grid grid-cols-1 md:grid-cols-[1fr_auto_1.55fr_auto_1fr] items-center gap-7 md:gap-5">
                {/* 1. Newton Group Blue Crest */}
                <div className="flex flex-col items-center text-center gap-3 px-2">
                  <div className="h-24 sm:h-28 flex items-center justify-center">
                    <img
                      src={NEWTON_GROUP_BLUE_LOGO}
                      alt={t('The Newton Group of Schools Crest', 'شعار مجموعة مدارس نيوتن')}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="max-h-full w-auto object-contain mix-blend-multiply"
                    />
                  </div>
                  <p className="font-serif text-sm sm:text-base font-bold text-[#0F1D3A]">
                    {t('The Newton Group of Schools', 'مجموعة مدارس نيوتن')}
                  </p>
                </div>

                {/* Hairline Ornamental Divider */}
                <div aria-hidden="true" className="hidden md:flex flex-col items-center justify-center gap-2.5 h-36">
                  <span className="w-px flex-1 bg-gradient-to-b from-transparent via-[#C99A2E]/55 to-[#C99A2E]/55" />
                  <span className="w-2 h-2 rotate-45 border border-[#C99A2E] bg-[#FAF6EC]" />
                  <span className="w-px flex-1 bg-gradient-to-t from-transparent via-[#C99A2E]/55 to-[#C99A2E]/55" />
                </div>
                <div aria-hidden="true" className="flex md:hidden items-center justify-center gap-3 w-40 mx-auto">
                  <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#C99A2E]/55" />
                  <span className="w-1.5 h-1.5 rotate-45 border border-[#C99A2E] bg-[#FAF6EC]" />
                  <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#C99A2E]/55" />
                </div>

                {/* 2. Centerpiece: The Witnesses Official Competition Emblem */}
                <div className="flex flex-col items-center justify-center text-center px-2">
                  <div className="h-48 sm:h-56 md:h-60 flex items-center justify-center">
                    <img
                      src={LOGO_STACKED}
                      alt={t(
                        'The Witnesses — The 5th Annual Computing Competition Logo',
                        'شعار مسابقة الشهود — المسابقة السنوية الخامسة للحوسبة',
                      )}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="max-h-full w-auto object-contain"
                    />
                  </div>
                </div>

                {/* Hairline Ornamental Divider */}
                <div aria-hidden="true" className="hidden md:flex flex-col items-center justify-center gap-2.5 h-36">
                  <span className="w-px flex-1 bg-gradient-to-b from-transparent via-[#C99A2E]/55 to-[#C99A2E]/55" />
                  <span className="w-2 h-2 rotate-45 border border-[#C99A2E] bg-[#FAF6EC]" />
                  <span className="w-px flex-1 bg-gradient-to-t from-transparent via-[#C99A2E]/55 to-[#C99A2E]/55" />
                </div>
                <div aria-hidden="true" className="flex md:hidden items-center justify-center gap-3 w-40 mx-auto">
                  <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#C99A2E]/55" />
                  <span className="w-1.5 h-1.5 rotate-45 border border-[#C99A2E] bg-[#FAF6EC]" />
                  <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#C99A2E]/55" />
                </div>

                {/* 3. Newton International School West Bay Crest */}
                <div className="flex flex-col items-center text-center gap-3 px-2">
                  <div className="h-24 sm:h-28 flex items-center justify-center">
                    <img
                      src={SCHOOL_LOGO_NIS}
                      alt={t('Newton International School West Bay Crest', 'شعار مدرسة نيوتن الدولية — الخليج الغربي')}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="max-h-full w-auto object-contain mix-blend-multiply"
                    />
                  </div>
                  <p className="font-serif text-sm sm:text-base font-bold text-[#0F1D3A]">
                    {t('Newton International School West Bay', 'مدرسة نيوتن الدولية — الخليج الغربي')}
                  </p>
                </div>
              </div>
            </div>

            {/* Royal Navy Ceremonial Footer Bar */}
            <div className="bg-[#0F1D3A] border-t border-[#C99A2E]/45 px-6 sm:px-10 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-center sm:text-start">
              <p className="font-serif text-sm sm:text-base font-bold text-white">
                {t(
                  'Ten Campuses, One Shared Digital Heritage Celebration',
                  'عشرة فروع تعليمية في احتفالية واحدة بالتراث الرقمي القطري',
                )}
              </p>
              <p className="text-xs font-medium text-[#EAD7A4]">
                {t(
                  'Grand Finale Venue: Newton International Academy Lusail · 29 April 2027',
                  'مقر الحفل الختامي: أكاديمية نيوتن العالمية — لوسيل · 29 أبريل 2027',
                )}
              </p>
            </div>
          </div>

          {/* 10-Campus Momentum & Privacy-Safe Celebration Badge Strip */}
          <div className="mb-8 rounded-2xl bg-[#0F1D3A] text-white border border-[#C99A2E]/50 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1.5 max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#EAD7A4]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {t(
                    '10-Campus Momentum · 10 Schools · 54 Quests · 27 Awards',
                    'زخم الفروع العشرة · 10 مدارس · 54 مهمة · 27 جائزة',
                  )}
                </span>
              </p>
              <h3 className="font-serif text-xl font-bold text-white">
                {t(
                  'Celebrate Your Child’s Journey with an Official Witness Badge',
                  'احتفِ برحلة طفلك بشارة «الشاهد الرسمي» القابلة للمشاركة',
                )}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                {t(
                  'Generate a privacy-safe 1080×1080 celebration badge in English or Arabic featuring your Newton campus, cultural landmark, and track — zero personal emails, phone numbers, or serials included.',
                  'أنشئ شارة احتفال آمنة للخصوصية (1080×1080) بالعربية أو الإنجليزية تحمل اسم فرعك والمعلم الثقافي والمسار — دون أي بريد أو هاتف أو رقم تسلسلي.',
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowBadgeModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] bg-[#EAD7A4] rounded-lg hover:bg-[#f3e3b8] transition-colors cursor-pointer"
              >
                <Award className="w-4 h-4" />
                <span>{t('Create Celebration Badge', 'إنشاء شارة الاحتفال')}</span>
              </button>
              <button
                type="button"
                onClick={() => setPassportLandmark('NMoQ')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white border border-white/25 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#EAD7A4]" />
                <span>{t('Print Field Passport (A4)', 'طباعة الجواز الميداني')}</span>
              </button>
            </div>
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                {t('Campus Computing Coordinators & Help Desk', 'منسقو الحوسبة ومكتب الدعم في جميع الفروع')}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {t(
                  'Contact your campus Computing Coordinator for quest advice, Witness ID support, or submission guidance.',
                  'تواصل مع منسق الحوسبة في فرعك للحصول على الإرشاد حول المهمات أو بطاقة الشاهد أو تسليم المشروع.',
                )}
              </p>
            </div>
            <a
              href={`mailto:${OFFICIAL_MICROSOFT_EMAIL}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F1D3A] hover:text-[#A87B0A]"
            >
              <Mail className="w-3.5 h-3.5 text-[#B8860B]" />
              <span dir="ltr" className="font-mono">{OFFICIAL_MICROSOFT_EMAIL}</span>
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {NEWTON_SCHOOLS.map((school) => {
              const coord = coordinatorsByCampus[school.code];
              const hasCustomCoord = Boolean(coord?.coordinatorName?.trim());
              const isLeadSchool = school.code === 'NISWB';

              const coordinatorName = hasCustomCoord
                ? coord!.coordinatorName
                : isLeadSchool
                  ? t('Mr Mohammed Omar', 'أ. محمد عمر')
                  : t('Campus Computing Department', 'قسم الحوسبة بالفرع');

              const coordinatorRole = coord?.roleTitle?.trim()
                ? coord.roleTitle
                : isLeadSchool
                  ? t('Competition Lead', 'رئيس اللجنة المنظمة')
                  : t('Central Helpdesk Routed', 'محوّل عبر مكتب الدعم المركزي');

              const coordinatorEmail = coord?.email || OFFICIAL_MICROSOFT_EMAIL;
              const officeHours =
                coord?.officeHours || t('Sun–Thu · 07:30–14:30', 'الأحد–الخميس · 07:30–14:30');
              const ctaLabel =
                hasCustomCoord || isLeadSchool
                  ? t('Email Coordinator', 'مراسلة المنسق')
                  : t('Contact Competition Desk', 'التواصل مع مكتب المسابقة');

              return (
                <div
                  key={school.code}
                  className="bg-white border border-slate-200 rounded-xl px-4 py-4 flex flex-col justify-between gap-3 hover:border-[#C99A2E]/60 transition-colors"
                >
                  <div className="space-y-1.5">
                    <p className="text-[15px] font-bold text-[#0F1D3A] leading-snug">
                      {lang === 'ar' ? school.nameAr : school.name}
                    </p>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                      <MapPin className="w-3 h-3 text-[#B8860B] shrink-0" />
                      <span>
                        {school.role === 'lead'
                          ? t('Host School · Doha', 'المدرسة المستضيفة · الدوحة')
                          : school.role === 'gala'
                            ? t('Grand Finale Venue', 'مقر الحفل الختامي')
                            : t('Doha, Qatar', 'الدوحة، قطر')}
                      </span>
                    </span>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 space-y-1">
                    <p className="text-xs font-semibold text-[#0F1D3A] leading-snug break-words" title={coordinatorName}>
                      {coordinatorName}
                    </p>
                    <p className="text-[11px] text-slate-500 leading-snug break-words">{coordinatorRole}</p>
                    <p className="text-[10px] text-slate-400 font-mono">{officeHours}</p>
                    <a
                      href={`mailto:${coordinatorEmail}?subject=${encodeURIComponent(`The Witnesses 5th Annual Enquiry — ${school.name}`)}`}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8C6508] hover:text-[#0F1D3A] pt-1"
                    >
                      <Mail className="w-3 h-3 shrink-0" />
                      <span>{ctaLabel}</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Creative Student & Family Interactive Toolkit Modals */}
      <QuestMatchmakerModal
        open={showMatchmaker}
        onClose={() => setShowMatchmaker(false)}
        onSelectQuest={(q) => handleOpenTrack(q.ks, q.catName)}
        onExploreTrack={(ks, skill) => handleOpenTrack(ks, skill)}
      />
      <RubricSimulatorModal
        open={showRubricModal}
        onClose={() => setShowRubricModal(false)}
      />
      <FieldPassportModal
        open={Boolean(passportLandmark)}
        onClose={() => setPassportLandmark(null)}
        defaultLandmark={passportLandmark ?? 'QNL'}
      />
      <CelebrationBadgeModal
        open={showBadgeModal}
        onClose={() => setShowBadgeModal(false)}
      />
    </div>
  );
}
