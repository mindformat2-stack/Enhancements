import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CameraOff,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Globe,
  IdCard,
  Mail,
  MapPin,
  Navigation,
  Phone,
  Printer,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import {
  CATEGORIES,
  LANDMARKS,
  NEWTON_SCHOOLS,
  type KeyStage,
  type WitnessCode,
} from '../data/competitionData';
import { COMPETITION_VISUALS } from '../lib/brandAssets';
import { buildShareUrl } from '../lib/shareLinks';
import { downloadCompetitionIcs } from '../lib/icsCalendar';
import { db } from '../lib/firebase';
import { useLanguage } from '../i18n/translations';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from './Toast';
import { EditorialImage } from './EditorialImage';
import { WorkspaceProductivityStudio } from './WorkspaceProductivityStudio';
import { FieldPassportModal } from './FieldPassportModal';
import { CelebrationBadgeModal } from './CelebrationBadgeModal';
import type { GalaHubTab, PortalView, ShowcaseConfigDoc } from '../types/portal';

interface VisitGalaHubProps {
  initialTab?: GalaHubTab;
  onTabChange?: (tab: GalaHubTab) => void;
  onNavigate: (view: PortalView) => void;
  onExploreLandmark: (code: WitnessCode) => void;
}

const CHECKLIST_STORAGE_KEY = 'witnesses_family_visit_checklist_v1';

interface WitnessPracticalGuide {
  code: WitnessCode;
  symbolicTitle: string;
  symbolicTitleAr: string;
  location: string;
  locationAr: string;
  hours: string;
  hoursAr: string;
  entryNote: string;
  entryNoteAr: string;
  email: string;
  phone: string;
  websiteUrl: string;
  websiteLabel: string;
  virtualUrl: string;
  virtualLabel: string;
  virtualLabelAr: string;
  tips: string[];
  tipsAr: string[];
}

const WITNESS_GUIDES: WitnessPracticalGuide[] = [
  {
    code: 'QNL',
    symbolicTitle: 'The Guardian of Knowledge',
    symbolicTitleAr: 'حارسة المعرفة',
    location: 'Education City, Doha',
    locationAr: 'المدينة التعليمية، الدوحة',
    hours: 'Sat–Thu: 08:00–20:00 · Fri: 16:00–20:00 (Verify holiday hours on qnl.qa)',
    hoursAr: 'السبت–الخميس: 08:00–20:00 · الجمعة: 16:00–20:00 (تحقق عبر qnl.qa)',
    entryNote: 'Free public entry & free QNL membership with Qatar ID (QID)',
    entryNoteAr: 'دخول مجاني وعضوية مجانية للمكتبة باستخدام البطاقة الشخصية القطرية',
    email: 'qnlinfo@qnl.qa',
    phone: '+974 4454 0100',
    websiteUrl: 'https://www.qnl.qa',
    websiteLabel: 'www.qnl.qa',
    virtualUrl: 'https://www.qdl.qa',
    virtualLabel: 'Open Qatar Digital Library (Virtual Archive)',
    virtualLabelAr: 'فتح مكتبة قطر الرقمية (الأرشيف الافتراضي)',
    tips: [
      'Visit the Heritage Library sunken marble gallery for historic manuscripts and maps.',
      'Observe the automated book-sorting conveyor belt in the lower concourse.',
      'Speak in hushed library tones and keep camera flash strictly OFF.',
    ],
    tipsAr: [
      'زيارة قاعة المكتبة التراثية لمشاهدة المخطوطات والخرائط التاريخية.',
      'مشاهدة نظام فرز الكتب الآلي الحديث في الطابق السفلي.',
      'الالتزام بالهدوء التام وإغلاق فلاش الكاميرا تماماً.',
    ],
  },
  {
    code: 'NMoQ',
    symbolicTitle: 'The Keeper of Ancestry',
    symbolicTitleAr: 'حافظ الأنساب والتراث',
    location: 'Museum Park Street, Corniche, Doha',
    locationAr: 'شارع حديقة المتحف، الكورنيش، الدوحة',
    hours: 'Sat–Thu: 09:00–19:00 · Fri: 13:30–19:00 (Closed Tuesdays — confirm on nmoq.org.qa)',
    hoursAr: 'السبت–الخميس: 09:00–19:00 · الجمعة: 13:30–19:00 (مغلق الثلاثاء — تحقق عبر nmoq.org.qa)',
    entryNote: 'Free admission for Qatar residents (QID) and all children under 16',
    entryNoteAr: 'دخول مجاني للمقيمين في قطر (بالبطاقة الشخصية) ولجميع الأطفال دون 16 عاماً',
    email: 'infonmoq@qm.org.qa',
    phone: '+974 4452 5555',
    websiteUrl: 'https://nmoq.org.qa',
    websiteLabel: 'nmoq.org.qa',
    virtualUrl: 'https://nmoq.org.qa/en/explore/',
    virtualLabel: 'Explore NMoQ Online Collections',
    virtualLabelAr: 'استكشاف مقتنيات المتحف رقمياً',
    tips: [
      'Sketch the interlocking desert rose discs in the central Baraha courtyard.',
      'Explore the Pearling & Life on the Coast galleries for dhow trade artefacts.',
      'Allow 90 minutes and wear comfortable walking shoes for the 1.5 km gallery circuit.',
    ],
    tipsAr: [
      'رسم أقراص وردة الصحراء المتشابكة في ساحة البراحة المركزية.',
      'استكشاف قاعات الغوص على اللؤلؤ والحياة الساحلية لتدوين تفاصيل المحامل.',
      'تخصيص 90 دقيقة وارتداء حذاء مريح لجولة القاعات الممتدة لمسافة 1.5 كم.',
    ],
  },
  {
    code: 'QNT',
    symbolicTitle: 'The Voice of the People',
    symbolicTitleAr: 'صوت الشعب والمسرح',
    location: 'Al Rumaila / Corniche Street, Doha',
    locationAr: 'الرميلة / شارع الكورنيش، الدوحة',
    hours: 'Exterior architectural courtyard & Ministry of Culture events (Confirm schedule on moc.gov.qa)',
    hoursAr: 'الساحة المعمارية الخارجية وفعاليات وزارة الثقافة (تحقق من الجدول عبر moc.gov.qa)',
    entryNote: 'Public exterior colonnade access & free/ticketed cultural performances via Ministry of Culture',
    entryNoteAr: 'إتاحة الساحات والأروقة الخارجية والعروض الثقافية عبر وزارة الثقافة',
    email: 'info@moc.gov.qa',
    phone: '+974 4486 4222',
    websiteUrl: 'https://www.moc.gov.qa',
    websiteLabel: 'www.moc.gov.qa',
    virtualUrl: 'https://www.moc.gov.qa/en/',
    virtualLabel: 'Ministry of Culture Digital Theatre Archive',
    virtualLabelAr: 'أرشيف المسرح الرقمي بوزارة الثقافة',
    tips: [
      'Document the iconic 1982 arched colonnades, acoustic hall design, and foyer murals.',
      'Research classic Qatari playwrights, oral folklore, and traditional stage dress.',
      'Coordinate interior foyer visits around scheduled cultural exhibitions or use the virtual archive.',
    ],
    tipsAr: [
      'توثيق الأروقة المقوسة المعمارية لعام 1982 وتفاصيل التصميم المسرحي.',
      'البحث في تاريخ التأليف المسرحي القطري والحكاية الشفهية والأزياء التراثية.',
      'تنسيق زيارة البهو الداخلي أثناء الفعاليات الثقافية أو الاعتماد على الأرشيف الرقمي.',
    ],
  },
];

const FAMILY_CHECKLIST_ITEMS = [
  {
    id: 'lanyard',
    phase: '72h Before Visit',
    phaseAr: 'قبل الزيارة بـ 72 ساعة',
    title: 'Print & pack your official Witness ID lanyard pass',
    titleAr: 'طباعة وتجهيز بطاقة الشاهد الرسمية مع الشريط',
    detail: 'Confirm your serialised Witness ID is printed, folded, and ready to wear visibly.',
    detailAr: 'التأكد من طباعة بطاقة الشاهد برقمها التسلسلي لارتدائها بوضوح أثناء الزيارة.',
  },
  {
    id: 'hours_tickets',
    phase: '48h Before Visit',
    phaseAr: 'قبل الزيارة بـ 48 ساعة',
    title: 'Confirm opening hours & bring Qatar ID (QID) for free family entry',
    titleAr: 'التحقق من ساعات العمل وإحضار البطاقة الشخصية القطرية للدخول المجاني',
    detail: 'Double-check Friday/Tuesday schedules online; physical visits are optional and 100% parent-supervised.',
    detailAr: 'مراجعة أوقات يومي الجمعة والثلاثاء؛ جميع الزيارات اختيارية وبإشراف ولي الأمر 100%.',
  },
  {
    id: 'field_guide',
    phase: '24h Before Visit',
    phaseAr: 'قبل الزيارة بـ 24 ساعة',
    title: 'Pack the Pupil Field Guide (Doc 04), pencil & notebook',
    titleAr: 'تجهيز الدليل الميداني (الوثيقة 04) وقلم رصاص ودفتر ملاحظات',
    detail: 'Prepare 3 heritage questions linked to your chosen Quest (e.g. C4-NMoQ1) before arriving.',
    detailAr: 'تحضير 3 أسئلة بحثية مرتبطة بمهمتك المختارة قبل الوصول إلى المعلم.',
  },
  {
    id: 'etiquette',
    phase: 'On Arrival',
    phaseAr: 'عند الوصول',
    title: 'Brief children on Zero-Flash, modest dress & public privacy',
    titleAr: 'تذكير الطلاب بقواعد إغلاق الفلاش واللباس المحتشم وخصوصية الزوار',
    detail: 'Keep camera flash strictly OFF, speak in quiet voices, and never photograph strangers.',
    detailAr: 'إغلاق فلاش الكاميرا تماماً، التحدث بصوت هادئ، وعدم تصوير الزوار الآخرين إطلاقاً.',
  },
  {
    id: 'primary_notes',
    phase: 'During Visit / Virtual Research',
    phaseAr: 'أثناء الزيارة أو البحث الافتراضي',
    title: 'Capture 3 primary observations, 1 sketch & artefact labels',
    titleAr: 'تدوين 3 ملاحظات أولية ورسمة واحدة وتوثيق بطاقات المعروضات',
    detail: 'Record exact exhibit titles, dates, and URLs (if using Qatar Digital Library) for your 15-mark Bibliography.',
    detailAr: 'تدوين أسماء المعروضات والتواريخ والروابط بدقة لإدراجها في قائمة المراجع (15 درجة).',
  },
  {
    id: 'post_logbook',
    phase: 'Within 24h After Visit',
    phaseAr: 'خلال 24 ساعة بعد الزيارة',
    title: 'Transfer notes into your Student Hub Reflection Logbook',
    titleAr: 'نقل الملاحظات إلى سجل التأمل في بوابة الطالب',
    detail: 'Tick Milestone 2 ("Field Research & Heritage Notes Captured") inside the Student Hub.',
    detailAr: 'تحديث المرحلة الثانية (البحث الميداني وتدوين الملاحظات) داخل بوابة الطالب.',
  },
];

const NIA_LUSAIL_MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=Newton+International+Academy+Lusail+Qatar';

const GALA_SCHEDULE = [
  {
    time: '08:30 – 08:55',
    startMin: 8 * 60 + 30,
    endMin: 8 * 60 + 55,
    title: 'Finalist & Guest Check-In',
    titleAr: 'استقبال المتأهلين والضيوف وتسجيل الحضور',
    detail: 'Present Digital Gala Pass & Witness ID at Newton International Academy Lusail Auditorium foyer.',
    detailAr: 'إبراز بطاقة الدعوة الرقمية وبطاقة الشاهد عند مكتب الاستقبال في بهو مسرح أكاديمية نيوتن العالمية — لوسيل.',
  },
  {
    time: '09:00 – 09:20',
    startMin: 9 * 60,
    endMin: 9 * 60 + 20,
    title: 'National Anthem, Quran Recitation & Leadership Welcome',
    titleAr: 'النشيد الوطني وتلاوة القرآن الكريم وكلمة الترحيب',
    detail: 'Opening remarks honouring the Founders’ vision and welcoming all 10 Newton Group campuses.',
    detailAr: 'كلمات ترحيبية تستحضر رؤية المؤسسين وترحّب بجميع فروع مدارس نيوتن العشرة.',
  },
  {
    time: '09:20 – 09:50',
    startMin: 9 * 60 + 20,
    endMin: 9 * 60 + 50,
    title: 'Live Finalist Heritage Showcase Reel',
    titleAr: 'عرض نماذج من مشاريع المتأهلين النهائيين',
    detail: 'Curated stage highlights across Graphic Design, Presentation, and Programming (KS1–KS4).',
    detailAr: 'لقطات مختارة من مشاريع التصميم الجرافيكي والعروض التقديمية والبرمجة للمراحل الأربع.',
  },
  {
    time: '09:50 – 10:40',
    startMin: 9 * 60 + 50,
    endMin: 10 * 60 + 40,
    title: 'Official Awards Presentation (Categories 1–9)',
    titleAr: 'حفل توزيع الجوائز الرسمية (الفئات 1–9)',
    detail: 'Presentation of 27 Fnac Qatar gift vouchers (QAR 10,800 purse), engraved crystal shields, and embossed certificates.',
    detailAr: 'تسليم 27 قسيمة فناك قطر (10,800 ر.ق) والدروع الكريستالية المحفورة وشهادات التميز.',
  },
  {
    time: '10:40 – 11:00',
    startMin: 10 * 60 + 40,
    endMin: 11 * 60,
    title: 'Official Group Photography & Closing Reception',
    titleAr: 'الصور التذكارية الجماعية والختام',
    detail: 'Stage photographs with Newton Group leadership, Computing teachers, laureates, and families.',
    detailAr: 'صور تذكارية جماعية على المسرح مع قيادات مدارس نيوتن ومعلمي الحوسبة والطلاب وأولياء الأمور.',
  },
];

function computeGalaSlotStates(now: Date): Array<'completed' | 'now' | 'next' | 'upcoming'> {
  // Compute Doha local date & minute of day (GMT+3)
  const dohaMs = now.getTime() + 3 * 60 * 60 * 1000;
  const doha = new Date(dohaMs);
  const year = doha.getUTCFullYear();
  const month = doha.getUTCMonth() + 1;
  const day = doha.getUTCDate();
  const minuteOfDay = doha.getUTCHours() * 60 + doha.getUTCMinutes();

  const isGalaDay = year === 2027 && month === 4 && day === 29;
  const isAfterGala = year > 2027 || (year === 2027 && (month > 4 || (month === 4 && day > 29)));

  if (isAfterGala) {
    return GALA_SCHEDULE.map(() => 'completed');
  }
  if (!isGalaDay) {
    // Before Gala Day: highlight the opening check-in as "Up Next"
    return GALA_SCHEDULE.map((_, idx) => (idx === 0 ? 'next' : 'upcoming'));
  }

  let foundNext = false;
  return GALA_SCHEDULE.map((slot) => {
    if (minuteOfDay >= slot.endMin) return 'completed';
    if (minuteOfDay >= slot.startMin && minuteOfDay < slot.endMin) return 'now';
    if (!foundNext) {
      foundNext = true;
      return 'next';
    }
    return 'upcoming';
  });
}

export function VisitGalaHub({
  initialTab = 'visit',
  onTabChange,
  onNavigate,
  onExploreLandmark,
}: VisitGalaHubProps) {
  const { lang, t } = useLanguage();
  const { studentProfile } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<GalaHubTab>(initialTab);
  const [checkedIds, setCheckedIds] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  // Live Firestore Hall of Witnesses showcase state
  const [showcase, setShowcase] = useState<ShowcaseConfigDoc | null>(null);
  const [showcaseKsFilter, setShowcaseKsFilter] = useState<KeyStage | 'ALL'>('ALL');
  const [copiedLink, setCopiedLink] = useState(false);
  const [passportLandmark, setPassportLandmark] = useState<WitnessCode | null>(null);
  const [showBadgeModal, setShowBadgeModal] = useState(false);
  const [galaClockNow, setGalaClockNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setGalaClockNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const galaSlotStates = useMemo(() => computeGalaSlotStates(galaClockNow), [galaClockNow]);

  const handleDownloadIcs = () => {
    downloadCompetitionIcs(lang);
    showToast(
      t(
        'Downloaded The_Witnesses_2027_Official_Dates.ics (with 1-day reminders for Apple Calendar & Outlook).',
        'تم تحميل ملف التقويم (.ics) متضمناً المواعيد الثلاثة وتنبيهات قبل يوم واحد لتقويم أبل وأوتلوك.',
      ),
      'success',
    );
  };

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checkedIds));
    } catch {
      // Ignore storage errors
    }
  }, [checkedIds]);

  useEffect(() => {
    let active = true;
    const loadShowcase = async () => {
      try {
        const snap = await getDoc(doc(db, 'config', 'showcase'));
        if (active && snap.exists()) {
          setShowcase(snap.data() as ShowcaseConfigDoc);
        }
      } catch {
        // Non-blocking fallback when offline or unconfigured
      }
    };
    void loadShowcase();
    return () => {
      active = false;
    };
  }, []);

  const handleSelectTab = (next: GalaHubTab) => {
    setActiveTab(next);
    onTabChange?.(next);
  };

  const toggleChecklistItem = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleCopyShareLink = async () => {
    const shareUrl = buildShareUrl({ view: 'gala', tab: activeTab });
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      showToast(
        t('Direct shareable link copied for email or Google Classroom.', 'تم نسخ الرابط المباشر للمشاركة عبر البريد أو جوجل كلاس روم.'),
        'success',
      );
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showToast(t('Unable to copy link automatically.', 'تعذر نسخ الرابط تلقائياً.'), 'info');
    }
  };

  const filteredWinners = useMemo(() => {
    const all = showcase?.winners ?? [];
    if (showcaseKsFilter === 'ALL') return all;
    return all.filter((w) => w.keyStage === showcaseKsFilter);
  }, [showcase, showcaseKsFilter]);

  const checklistProgress = Math.round((checkedIds.length / FAMILY_CHECKLIST_ITEMS.length) * 100);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Page Header & Tab Bar */}
      <div className="no-print border-b border-slate-200 pb-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#A87B0A] mb-2">
              {t('Families, Visits & Awards Celebration', 'الأسر والزيارات الميدانية والحفل الختامي')}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F1D3A] text-balance">
              {activeTab === 'visit'
                ? t('72-Hour Family Visit Planner (QNL, NMoQ & QNT)', 'مخطط الزيارة العائلية (72 ساعة) للمعالم الثلاثة')
                : activeTab === 'programme'
                  ? t('Grand Finale Gala Programme · 29 April 2027', 'برنامج الحفل الختامي الكبير · 29 أبريل 2027')
                  : t('Hall of Witnesses · Winners & Showcase', 'قاعة الشهود · الفائزون ومعرض المشاريع')}
            </h1>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              {activeTab === 'visit'
                ? t(
                    'Practical visiting hours, free family entry details, Zero-Flash safeguarding etiquette, Qatar Digital Library links, and a printable 72-hour checklist.',
                    'ساعات الزيارة، تفاصيل الدخول المجاني للعائلات، قواعد التصوير دون فلاش، روابط مكتبة قطر الرقمية، وقائمة جاهزية قابلة للطباعة.',
                  )
                : activeTab === 'programme'
                  ? t(
                      'Everything finalists and families need for Gala Morning at Newton International Academy Lusail Auditorium (09:00–11:00 AM).',
                      'كل ما يحتاجه المتأهلون وأولياء الأمور لصباح الحفل الختامي في مسرح أكاديمية نيوتن العالمية — لوسيل (09:00–11:00 صباحاً).',
                    )
                  : t(
                      'Honouring Newton Group student laureates from the 4th Annual Competition and showcasing official 5th Annual winners once announced.',
                      'تكريم طلاب مدارس نيوتن الفائزين في النسخة الرابعة وعرض الفائزين الرسميين في النسخة الخامسة فور إعلان النتائج.',
                    )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] bg-[#FAF6EC] border border-[#C99A2E]/60 rounded-lg hover:bg-[#F3E9CE] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#A87B0A]" />
              <span>{t('Download 2027 Dates (.ics)', 'تحميل المواعيد للتقويم (.ics)')}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] bg-white border border-slate-300 rounded-lg hover:bg-[#F4F7FB] transition-colors cursor-pointer"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Share2 className="w-3.5 h-3.5 text-[#A87B0A]" />
              )}
              <span>{copiedLink ? t('Link Copied', 'تم نسخ الرابط') : t('Copy Direct Link', 'نسخ رابط مباشر')}</span>
            </button>

            {activeTab === 'visit' && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#EAD7A4]" />
                <span>{t('Print Family Visit Sheet', 'طباعة خطة الزيارة')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Clean 3-Tab Segmented Switcher */}
        <div className="flex items-center gap-1 p-1 bg-[#F4F7FB] border border-slate-200 rounded-xl w-fit max-w-full overflow-x-auto">
          {(
            [
              {
                id: 'visit' as const,
                icon: Compass,
                label: t('72-Hour Visit Planner', 'مخطط الزيارة (72 ساعة)'),
              },
              {
                id: 'programme' as const,
                icon: Calendar,
                label: t('Grand Finale Programme', 'برنامج الحفل الختامي'),
              },
              {
                id: 'showcase' as const,
                icon: Trophy,
                label: t('Hall of Witnesses', 'قاعة الشهود والفائزون'),
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0F1D3A] text-white'
                    : 'text-slate-600 hover:text-[#0F1D3A] hover:bg-white'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#EAD7A4]' : 'text-[#A87B0A]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ==================== TAB 1: 72-HOUR FAMILY VISIT PLANNER ==================== */}
      {activeTab === 'visit' && (
        <div className="space-y-10">
          {/* Family Visit Toolkit Strip */}
          <div className="no-print bg-[#0F1D3A] text-white rounded-2xl border border-[#C99A2E]/45 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#EAD7A4]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t('Family Visit Toolkit · Ready in 1 Tap', 'حقيبة الزيارة العائلية · جاهزة بنقرة واحدة')}</span>
              </p>
              <h2 className="font-serif text-lg sm:text-xl font-bold">
                {t(
                  'Field Passport, Calendar Reminders & Official Witness Keepsake',
                  'جواز البحث الميداني، تذكيرات التقويم وشارة الشاهد التذكارية',
                )}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setPassportLandmark('QNL')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] bg-[#EAD7A4] rounded-lg hover:bg-[#f3e3b8] transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t('Print Field Passport (A4)', 'طباعة الجواز الميداني (A4)')}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadIcs}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-white/10 border border-white/25 rounded-lg hover:bg-white/20 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#EAD7A4]" />
                <span>{t('Apple / Outlook (.ics)', 'تقويم أبل / أوتلوك (.ics)')}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowBadgeModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-white/10 border border-white/25 rounded-lg hover:bg-white/20 transition-colors cursor-pointer"
              >
                <Award className="w-3.5 h-3.5 text-[#EAD7A4]" />
                <span>{t('Celebration Badge', 'شارة الاحتفال')}</span>
              </button>
            </div>
          </div>
          {/* Safeguarding & Digital Parity Callout with Authentic Family Fieldwork Photo */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-5 min-h-[220px]">
              <EditorialImage
                src={COMPETITION_VISUALS.familyFieldwork}
                alt={t(
                  'Newton Group family wearing maroon Witness ID lanyards sketching notes inside a sunlit Doha museum gallery',
                  'أسرة وطلاب من مدارس نيوتن يرتدون شرائط بطاقة الشاهد أثناء تدوين ملاحظاتهم داخل قاعة متحف بالدوحة',
                )}
                aspectClass="aspect-[16/10] lg:aspect-auto lg:h-full"
                overlayKicker={t('100% Parent-Supervised · Equal Digital Parity', 'بإشراف الأسرة 100% · تكافؤ تام مع البحث الرقمي')}
                overlayTitle={t('Visit Together or Research Virtually', 'زيارة ميدانية عائلية أو بحث رقمي متكافئ')}
              />
            </div>
            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-4">
              <h2 className="font-serif text-2xl font-bold text-[#0F1D3A]">
                {t('Safeguarding & Venue Etiquette (Al-Adab)', 'السلامة وآداب زيارة المعالم الثقافية')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {[
                  {
                    icon: ShieldCheck,
                    title: t('Parent-Supervised Visits Only', 'زيارات بإشراف ولي الأمر فقط'),
                    body: t(
                      'All visits take place outside school hours with family transport. Physical visits are optional—never compulsory.',
                      'تتم جميع الزيارات خارج أوقات الدوام المدرسي وبإشراف ومواصلات الأسرة، وهي اختيارية بالكامل.',
                    ),
                  },
                  {
                    icon: CameraOff,
                    title: t('Strict Zero-Flash & Privacy Rule', 'منع الفلاش وخصوصية الزوار'),
                    body: t(
                      'Keep camera flash strictly OFF to protect fragile manuscripts and never photograph members of the public.',
                      'إغلاق فلاش الكاميرا تماماً لحماية المخطوطات وعدم تصوير الزوار الآخرين بأي حال.',
                    ),
                  },
                  {
                    icon: IdCard,
                    title: t('Wear Your Witness ID Lanyard', 'ارتداء بطاقة الشاهد الرسمية'),
                    body: t(
                      'Wear your printed Witness ID pass visibly, dress modestly, and speak in calm library tones.',
                      'ارتداء بطاقة الشاهد المطبوعة بوضوح والالتزام باللباس المحتشم والهدوء داخل القاعات.',
                    ),
                  },
                  {
                    icon: Globe,
                    title: t('100% Digital Parity Guarantee', 'ضمان التكافؤ للبحث الرقمي'),
                    body: t(
                      'Pupils researching via Qatar Digital Library or the 20-min Virtual Masterclasses are judged on equal footing.',
                      'يُقيّم الطلاب المعتمدون على مكتبة قطر الرقمية والدروس الافتراضية بنفس المعايير والدرجات تماماً.',
                    ),
                  },
                ].map((rule) => {
                  const Icon = rule.icon;
                  return (
                    <div key={rule.title} className="flex items-start gap-2.5">
                      <Icon className="w-4 h-4 text-[#A87B0A] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-[#0F1D3A]">{rule.title}</p>
                        <p className="text-slate-600 mt-0.5 leading-relaxed">{rule.body}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3 Cultural Witness Practical Guide Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {WITNESS_GUIDES.map((guide) => {
              const landmark = LANDMARKS.find((l) => l.code === guide.code)!;
              return (
                <article
                  key={guide.code}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <EditorialImage
                      src={landmark.image}
                      alt={lang === 'ar' ? landmark.nameAr : landmark.name}
                      aspectClass="aspect-[16/10]"
                      overlayKicker={lang === 'ar' ? guide.symbolicTitleAr : guide.symbolicTitle}
                      overlayTitle={lang === 'ar' ? landmark.nameAr : landmark.name}
                    />
                    <div className="p-5 space-y-3.5 text-xs">
                      <div className="space-y-1.5 text-slate-700">
                        <p className="flex items-start gap-2">
                          <MapPin className="w-3.5 h-3.5 text-[#A87B0A] shrink-0 mt-0.5" />
                          <span className="font-semibold text-[#0F1D3A]">
                            {lang === 'ar' ? guide.locationAr : guide.location}
                          </span>
                        </p>
                        <p className="flex items-start gap-2">
                          <Clock className="w-3.5 h-3.5 text-[#A87B0A] shrink-0 mt-0.5" />
                          <span>{lang === 'ar' ? guide.hoursAr : guide.hours}</span>
                        </p>
                        <p className="flex items-start gap-2">
                          <Ticket className="w-3.5 h-3.5 text-[#A87B0A] shrink-0 mt-0.5" />
                          <span>{lang === 'ar' ? guide.entryNoteAr : guide.entryNote}</span>
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 space-y-1.5">
                        <p className="font-semibold text-[#0F1D3A]">
                          {t('What to Look For:', 'ما الذي تستكشفه أثناء الزيارة:')}
                        </p>
                        <ul className="space-y-1 text-slate-600 list-disc ps-4">
                          {(lang === 'ar' ? guide.tipsAr : guide.tips).map((tip) => (
                            <li key={tip}>{tip}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-3 border-t border-slate-100 space-y-1 text-[11px] text-slate-600">
                        <p className="flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-[#A87B0A]" />
                          <a href={`mailto:${guide.email}`} className="hover:text-[#0F1D3A] underline underline-offset-2">
                            {guide.email}
                          </a>
                        </p>
                        <p className="flex items-center gap-1.5" dir="ltr">
                          <Phone className="w-3.5 h-3.5 text-[#A87B0A]" />
                          <span>{guide.phone}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="no-print px-5 pb-5 pt-2 flex flex-col gap-2">
                    <a
                      href={guide.virtualUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] bg-[#FAF6EC] border border-[#C99A2E]/50 rounded-lg hover:bg-[#F3E9CE] transition-colors"
                    >
                      <Globe className="w-3.5 h-3.5 text-[#A87B0A]" />
                      <span>{lang === 'ar' ? guide.virtualLabelAr : guide.virtualLabel}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onExploreLandmark(guide.code)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
                    >
                      <span>{t(`Browse ${guide.code} Quests`, `استعرض مهمات ${guide.code}`)}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Interactive 72-Hour Family Trip Checklist */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-6 bg-[#FAF6EC]/80 border-b border-[#C99A2E]/35 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-wider uppercase text-[#8C6508]">
                  {t('Saved Automatically on This Device', 'تُحفظ تلقائياً على هذا الجهاز')}
                </p>
                <h2 className="font-serif text-2xl font-bold text-[#0F1D3A] mt-0.5">
                  {t('Interactive 72-Hour Family Visit Checklist', 'قائمة التجهيز التفاعلية للزيارة العائلية (72 ساعة)')}
                </h2>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-end">
                  <p className="font-mono text-lg font-bold text-[#0F1D3A] tabular-nums">
                    {checkedIds.length} / {FAMILY_CHECKLIST_ITEMS.length}
                  </p>
                  <p className="text-[11px] text-slate-600">{checklistProgress}% {t('Complete', 'مكتمل')}</p>
                </div>
                {checkedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCheckedIds([])}
                    className="no-print inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg hover:text-[#0F1D3A] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t('Reset', 'إعادة')}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="h-1.5 w-full bg-slate-100">
              <div
                className="h-full bg-[#C99A2E] transition-all duration-300"
                style={{ width: `${checklistProgress}%` }}
              />
            </div>

            <div className="divide-y divide-slate-200">
              {FAMILY_CHECKLIST_ITEMS.map((item) => {
                const done = checkedIds.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className={`p-5 flex items-start gap-4 cursor-pointer transition-colors ${
                      done ? 'bg-emerald-50/40' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => toggleChecklistItem(item.id)}
                      className="mt-1 w-4 h-4 accent-[#0F1D3A] rounded shrink-0 cursor-pointer"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p
                          className={`text-sm font-bold ${
                            done ? 'line-through text-slate-500' : 'text-[#0F1D3A]'
                          }`}
                        >
                          {lang === 'ar' ? item.titleAr : item.title}
                        </p>
                        <span className="font-mono text-[11px] font-semibold text-[#8C6508]">
                          {lang === 'ar' ? item.phaseAr : item.phase}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {lang === 'ar' ? item.detailAr : item.detail}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Google Calendar & Google Tasks Family Visit Sync */}
          <WorkspaceProductivityStudio mode="visit" defaultTab="calendar" />
        </div>
      )}

      {/* ==================== TAB 2: GRAND FINALE GALA PROGRAMME ==================== */}
      {activeTab === 'programme' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
              <EditorialImage
                src={COMPETITION_VISUALS.galaAwards}
                alt={t(
                  'Newton Group Computing teachers and organisers celebrating on the auditorium stage',
                  'معلمو الحوسبة ومنظمو المسابقة في مدارس نيوتن على مسرح الحفل الختامي',
                )}
                aspectClass="aspect-[16/10]"
                imgClassName="object-[50%_4%]"
                overlayKicker={t('Thursday, 29 April 2027 · 09:00–11:00 AM', 'الخميس، 29 أبريل 2027 · 09:00–11:00 صباحاً')}
                overlayTitle={t('Newton International Academy Lusail Auditorium', 'مسرح أكاديمية نيوتن العالمية — لوسيل')}
              />
              <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                    {t('Essential Logistics for Finalists & Families', 'إرشادات الحضور للمتأهلين وأولياء الأمور')}
                  </h2>
                  <div className="space-y-3 text-xs text-slate-700">
                    <p className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-[#A87B0A] shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-[#0F1D3A]">{t('Arrival & Drop-Off:', 'الوصول والمواقف:')}</strong>{' '}
                        {t(
                          'Enter via the main auditorium gate at Newton International Academy Lusail between 08:30 and 08:50 AM. Dedicated parent parking and welcome ushers will guide guests.',
                          'الدخول عبر البوابة الرئيسية لمسرح أكاديمية نيوتن العالمية — لوسيل بين الساعة 08:30 و08:50 صباحاً مع توفر مواقف مخصصة لأولياء الأمور.',
                        )}
                      </span>
                    </p>
                    <p className="flex items-start gap-2.5">
                      <Users className="w-4 h-4 text-[#A87B0A] shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-[#0F1D3A]">{t('Dress Code & Lanyards:', 'الزي الرسمي وبطاقة الشاهد:')}</strong>{' '}
                        {t(
                          'Invited students wear full authentic Newton Group school uniform with their official Witness ID lanyard. Up to 2 family guests are seated per finalist.',
                          'يرتدي الطلاب المتأهلون الزي المدرسي الرسمي الكامل لمدارس نيوتن مع بطاقة الشاهد، ويُخصص مقعدان لأولياء الأمور لكل متأهل.',
                        )}
                      </span>
                    </p>
                    <p className="flex items-start gap-2.5">
                      <Ticket className="w-4 h-4 text-[#A87B0A] shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-[#0F1D3A]">{t('Digital Gala Invitation Pass:', 'بطاقة الدعوة الرقمية للحفل:')}</strong>{' '}
                        {t(
                          'Once the Competition Admin invites shortlisted finalists, their printable Digital Gala Pass and Ceremony Consent Form unlock automatically inside the Student Hub.',
                          'فور إرسال الدعوات للمتأهلين من إدارة المسابقة، تظهر بطاقة الدعوة الرقمية ونموذج موافقة الحفل تلقائياً داخل بوابة الطالب.',
                        )}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                  <a
                    href={NIA_LUSAIL_MAPS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] bg-[#FAF6EC] border border-[#C99A2E]/60 rounded-lg hover:bg-[#F3E9CE] transition-colors"
                  >
                    <Navigation className="w-3.5 h-3.5 text-[#A87B0A]" />
                    <span>{t('Directions to NIA Lusail (Maps)', 'الاتجاهات إلى أكاديمية نيوتن لوسيل')}</span>
                    <ExternalLink className="w-3 h-3 text-slate-500" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onNavigate('student')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
                  >
                    <Ticket className="w-4 h-4 text-[#EAD7A4]" />
                    <span>
                      {studentProfile?.ceremonyInvited
                        ? t('Open My Digital Gala Pass', 'فتح بطاقة دعوتي الرقمية')
                        : t('Check Invitation Status', 'التحقق من الدعوة')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBadgeModal(true)}
                    className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] transition-colors cursor-pointer"
                  >
                    <Award className="w-3.5 h-3.5 text-[#A87B0A]" />
                    <span>{t('Celebration Badge', 'شارة الاحتفال')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Official Run of Show with Live Gala Day "Happening Now / Up Next" Companion */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
              <div className="space-y-5">
                <div className="pb-4 border-b border-slate-200 flex flex-wrap items-baseline justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold tracking-wider uppercase text-[#A87B0A]">
                      {t('Official Run of Show · Live Gala Companion', 'البرنامج الزمني · المرافق المباشر للحفل')}
                    </p>
                    <h2 className="font-serif text-2xl font-bold text-[#0F1D3A] mt-0.5">
                      {t('Gala Morning Schedule', 'فقرات صباح الحفل الختامي')}
                    </h2>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#8C6508] tabular-nums">
                    08:30 – 11:00 (GMT+3)
                  </span>
                </div>

                <ol className="space-y-2.5">
                  {GALA_SCHEDULE.map((slot, idx) => {
                    const state = galaSlotStates[idx];
                    const isNow = state === 'now';
                    const isNext = state === 'next';
                    const isDone = state === 'completed';

                    return (
                      <li
                        key={slot.time}
                        className={`rounded-xl p-3.5 border transition-colors grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 ${
                          isNow
                            ? 'bg-emerald-50/75 border-emerald-400 ring-1 ring-emerald-300'
                            : isNext
                              ? 'bg-[#FAF6EC]/85 border-[#C99A2E]/70'
                              : isDone
                                ? 'bg-slate-50/70 border-slate-200 opacity-75'
                                : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="sm:col-span-4 space-y-1">
                          <p className="font-mono text-xs font-bold text-[#8C6508] tabular-nums">
                            {slot.time}
                          </p>
                          {isNow && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-700 text-white text-[10px] font-bold">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                              {t('Happening Now', 'جاري الآن')}
                            </span>
                          )}
                          {isNext && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0F1D3A] text-[#EAD7A4] text-[10px] font-bold">
                              {t('Up Next', 'الفقرة التالية')}
                            </span>
                          )}
                        </div>
                        <div className="sm:col-span-8 space-y-1">
                          <p className="font-serif text-base font-bold text-[#0F1D3A]">
                            {lang === 'ar' ? slot.titleAr : slot.title}
                          </p>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {lang === 'ar' ? slot.detailAr : slot.detail}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  {t('Total Statutory Prize Purse: QAR 10,800 (27 Fnac Vouchers)', 'إجمالي الجوائز الرسمية: 10,800 ر.ق (27 قسيمة فناك)')}
                </span>
                <button
                  type="button"
                  onClick={handleDownloadIcs}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#A87B0A]" />
                  <span>{t('Save Gala to Calendar (.ics)', 'حفظ موعد الحفل (.ics)')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Categories 1–9 Stage Awards Order Guide */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold tracking-wider uppercase text-[#A87B0A]">
                  {t('09:50 – 10:40 AM · Stage Call Sequence', '09:50 – 10:40 صباحاً · ترتيب الصعود إلى المسرح')}
                </p>
                <h2 className="font-serif text-2xl font-bold text-[#0F1D3A] mt-0.5">
                  {t('Categories 1–9 Stage Awards Order', 'ترتيب تكريم الفئات (1–9) على خشبة المسرح')}
                </h2>
              </div>
              <p className="text-xs text-slate-600">
                {t(
                  '3rd Place (QAR 200) → 2nd Place (QAR 400) → 1st Place (QAR 600) called per category',
                  'يُنادى المركز الثالث (200 ر.ق) ← الثاني (400 ر.ق) ← الأول (600 ر.ق) لكل فئة',
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {CATEGORIES.map((cat) => (
                <div
                  key={cat.num}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC]/80 p-4 flex items-center justify-between gap-3 hover:border-[#C99A2E]/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-[#0F1D3A] text-[#EAD7A4] font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                      0{cat.num}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F1D3A] leading-snug">
                        {lang === 'ar' ? cat.nameAr : cat.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {cat.ks} · {cat.years} · {t(`Category ${cat.num}`, `الفئة ${cat.num}`)}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-[#8C6508] shrink-0">
                    {t('3 Awards', '3 جوائز')}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Add Grand Finale Gala (29 April 2027) & Deadlines to Google Calendar */}
          <WorkspaceProductivityStudio mode="visit" defaultTab="calendar" />
        </div>
      )}

      {/* ==================== TAB 3: HALL OF WITNESSES SHOWCASE ==================== */}
      {activeTab === 'showcase' && (
        <div className="space-y-10">
          {/* 5th Annual Competition Winners Board (Admin-Controlled via Firestore /config/showcase) */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-6 sm:p-8 bg-[#FAF6EC]/80 border-b border-[#C99A2E]/35 flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-wider uppercase text-[#8C6508]">
                  {showcase?.resultsLive
                    ? t('Official Results Published Live', 'تم إعلان النتائج الرسمية مباشرة')
                    : t('5th Annual Competition · 2026–2027 Season', 'المسابقة السنوية الخامسة · موسم 2026–2027')}
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F1D3A] mt-1">
                  {showcase?.headline
                    ? lang === 'ar' && showcase.headlineAr
                      ? showcase.headlineAr
                      : showcase.headline
                    : t('5th Annual Laureates & Winning Projects', 'الفائزون والمشاريع الفائزة في النسخة الخامسة')}
                </h2>
              </div>

              <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                {(['ALL', 'KS1', 'KS2', 'KS3', 'KS4'] as const).map((ks) => (
                  <button
                    key={ks}
                    type="button"
                    onClick={() => setShowcaseKsFilter(ks)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      showcaseKsFilter === ks
                        ? 'bg-[#0F1D3A] text-white'
                        : 'text-slate-600 hover:text-[#0F1D3A]'
                    }`}
                  >
                    {ks === 'ALL' ? t('All', 'الكل') : ks}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-6 sm:p-8">
              {showcase?.resultsLive && filteredWinners.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredWinners.map((winner) => {
                    const school = NEWTON_SCHOOLS.find((s) => s.code === winner.campusCode);
                    const cat = CATEGORIES.find((c) => c.num === winner.categoryNum);
                    return (
                      <article
                        key={winner.id}
                        className="bg-[#FFFEFB] border border-[#C99A2E]/45 rounded-xl p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-serif text-sm font-bold text-[#A87B0A]">
                              <Award className="w-4 h-4" />
                              <span>{winner.rank} {winner.rank !== 'Finalist' ? t('Place', 'المركز') : ''}</span>
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-slate-500">
                              {winner.keyStage} · {winner.questId}
                            </span>
                          </div>
                          <div>
                            <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                              {winner.projectTitle}
                            </h3>
                            <p className="text-xs font-semibold text-slate-700 mt-0.5">
                              {winner.pupilName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {school ? (lang === 'ar' ? school.nameAr : school.name) : winner.campusCode}
                              {cat ? ` · ${lang === 'ar' ? cat.nameAr : cat.name}` : ''}
                            </p>
                          </div>
                          {winner.summary && (
                            <p className="text-xs text-slate-600 leading-relaxed">{winner.summary}</p>
                          )}
                        </div>

                        {winner.projectUrl && (
                          <a
                            href={winner.projectUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F1D3A] hover:text-[#A87B0A] pt-2 border-t border-slate-100"
                          >
                            <span>{t('View Winning Artefact', 'استعراض المشروع الفائز')}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="py-10 text-center max-w-xl mx-auto space-y-3">
                  <Trophy className="w-10 h-10 text-[#C99A2E] mx-auto" />
                  <h3 className="font-serif text-xl font-bold text-[#0F1D3A]">
                    {t(
                      '27 Official Awards Publish Live Following the 29 April 2027 Gala',
                      'تُنشر قائمة الفائزين الـ27 مباشرةً عقب الحفل الختامي في 29 أبريل 2027',
                    )}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {t(
                      'Once cross-campus adjudication concludes and winners take the stage at Newton International Academy Lusail, the Competition Administrator will publish all 1st, 2nd, and 3rd Place laureates right here.',
                      'بعد انتهاء التحكيم المتبادل بين الفروع وتكريم الفائزين على مسرح أكاديمية نيوتن العالمية — لوسيل، ستُعرض جميع المشاريع الفائزة بالمراكز الثلاثة الأولى هنا مباشرة.',
                    )}
                  </p>
                  <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('student')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                    >
                      <span>{t('Register Your Entry Now', 'سجّل مشروعك الآن')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowBadgeModal(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] bg-[#FAF6EC] border border-[#C99A2E]/60 rounded-lg hover:bg-[#F3E9CE] cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5 text-[#A87B0A]" />
                      <span>{t('Create Official Witness Badge', 'إنشاء شارة الشاهد الرسمية')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectTab('programme')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
                    >
                      <span>{t('View Gala Programme', 'عرض برنامج الحفل')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 4th Annual Competition Authentic Ceremony Highlights Gallery */}
          <section className="space-y-5">
            <div>
              <p className="text-xs font-semibold tracking-wider uppercase text-[#A87B0A]">
                {t('4th Annual Computing Competition · Heritage Archive', 'المسابقة السنوية الرابعة للحوسبة · أرشيف التكريم')}
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F1D3A] mt-1">
                {t('Celebrating Previous Newton Group Laureates & Faculty', 'تكريم فائزي ومعلمي مدارس نيوتن في النسخة الرابعة')}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  src: COMPETITION_VISUALS.ceremonySecondaryFinale,
                  objectPos: 'object-[50%_4%]',
                  kicker: t('4th Annual Ceremony', 'حفل النسخة الرابعة'),
                  title: t('Secondary Winners & Leadership', 'فائزو المرحلة الثانوية والقيادة'),
                },
                {
                  src: COMPETITION_VISUALS.ceremonyPrimaryWinners,
                  objectPos: 'object-[50%_4%]',
                  kicker: t('Primary Laureates', 'فائزو المرحلة الابتدائية'),
                  title: t('Certificates of Appreciation', 'شهادات التقدير والدروع'),
                },
                {
                  src: COMPETITION_VISUALS.ceremonyAwardPresentation,
                  objectPos: 'object-top',
                  kicker: t('KS2 Presentation · 3rd Place', 'العروض التقديمية · المركز الثالث'),
                  title: t('Crystal Shield Presentation', 'تسليم الدرع الكريستالي'),
                },
                {
                  src: COMPETITION_VISUALS.ceremonyStudentsStage,
                  objectPos: 'object-[50%_10%]',
                  kicker: t('Cross-Campus Champions', 'أبطال فروع نيوتن'),
                  title: t('Key Stages 1–4 Winners', 'الفائزون من جميع المراحل'),
                },
              ].map((card) => (
                <div
                  key={card.src}
                  className="rounded-xl overflow-hidden border border-slate-200 bg-white group"
                >
                  <EditorialImage
                    src={card.src}
                    alt={card.title}
                    aspectClass="aspect-[4/3]"
                    imgClassName={`${card.objectPos} transition-transform duration-300 group-hover:scale-[1.03]`}
                    overlayKicker={card.kicker}
                    overlayTitle={card.title}
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between flex-wrap gap-3 bg-[#F8FAFC] border border-slate-200 rounded-xl p-5 text-xs text-slate-600">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#A87B0A] shrink-0" />
                <span>
                  {t(
                    'All 27 category awards across KS1–KS4 are audited via cross-campus moderation and presented live at Newton International Academy Lusail.',
                    'تُراجع جميع الجوائز الـ27 عبر التحكيم المتبادل بين الفروع وتُسلّم مباشرة في أكاديمية نيوتن العالمية — لوسيل.',
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyShareLink()}
                className="inline-flex items-center gap-1.5 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{t('Share Showcase Link', 'مشاركة رابط المعرض')}</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Printable Field Passport & Privacy-Safe Celebration Badge Modals */}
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
