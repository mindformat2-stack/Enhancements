import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileCheck2,
  FileSignature,
  FolderKanban,
  GraduationCap,
  IdCard,
  Inbox,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  Pin,
  Plus,
  Printer,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CATEGORIES,
  LANDMARKS,
  NEWTON_SCHOOLS,
  OFFICIAL_RESOURCES,
  QUESTS,
  getPublicTimelineStages,
  getQuestRoadmap,
  type PhaseItem,
} from '../data/competitionData';
import { useLanguage } from '../i18n/translations';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from './Toast';
import { StudentOnboarding } from './StudentOnboarding';
import { CeremonyConsentStudio } from './CeremonyConsentStudio';
import { GalaPassCard } from './GalaPassCard';
import { ParentWitnessStudio } from './ParentWitnessStudio';
import { OfficialCertificateFrame } from './OfficialCertificateFrame';
import { WorkspaceProductivityStudio } from './WorkspaceProductivityStudio';
import { ChangePasswordModal } from './ChangePasswordModal';
import {
  MentionInput,
  MentionText,
  textMentionsAny,
  toMentionHandle,
  type MentionCandidate,
} from './MentionInput';
import { RichTextRenderer } from './RichTextTools';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AnnouncementRecord,
  CeremonyConsentRecord,
  ChatMessageRecord,
  KanbanStatus,
  LogbookRecord,
  PortalView,
  ProjectTeamRecord,
  SubmissionRecord,
  SupplementaryResourceRecord,
  TeacherThreadRecord,
  TeamTaskRecord,
} from '../types/portal';

type HubTab =
  | 'overview'
  | 'submissions'
  | 'workspace'
  | 'chat'
  | 'teacher'
  | 'consent'
  | 'support'
  | 'awards';

interface StudentHubProps {
  phases: PhaseItem[];
  onNavigate: (view: PortalView) => void;
  initialAuthMode?: 'signin' | 'signup';
}

const PROJECT_MILESTONES = [
  {
    idx: 0,
    title: 'Registered & Parent Consent Approved',
    titleAr: 'التسجيل وموافقة ولي الأمر المعتمدة',
    detail: 'Account issued, safeguarding clauses agreed, and Witness ID serial active.',
    detailAr: 'تم إصدار الحساب والموافقة على بنود السلامة وتفعيل رقم بطاقة الشاهد.',
  },
  {
    idx: 1,
    title: 'Field Research & Heritage Notes Captured',
    titleAr: 'البحث الميداني وتدوين الملاحظات التراثية',
    detail: 'Visited QNL, NMoQ, or QNT (or Qatar Digital Library) and documented primary observations.',
    detailAr: 'زيارة المعلم الوطني المختار (أو المكتبة الرقمية) وتوثيق الملاحظات الأولية.',
  },
  {
    idx: 2,
    title: 'Core Digital Prototype Built',
    titleAr: 'بناء المشروع الرقمي الأساسي',
    detail: 'Student-led digital artefact created using approved software-agnostic tools (responsible AI tools permitted when transparently disclosed in Logbook).',
    detailAr: 'تنفيذ مشروع رقمي بقيادتك باستخدام أدواتك المعتمدة (مع السماح بالاستعانة المسؤولة بالذكاء الاصطناعي وتوثيقه بشفافية في سجل التأمل).',
  },
  {
    idx: 3,
    title: 'Reflection Logbook & Bibliography Complete',
    titleAr: 'إكمال سجل التأمل وقائمة المراجع',
    detail: 'All 15-mark integrity reflections, debugging notes, and heritage citations finalised.',
    detailAr: 'استيفاء تأملات النزاهة الأكاديمية (15 درجة) وملاحظات التطوير وتوثيق المصادر.',
  },
  {
    idx: 4,
    title: 'Final Portfolio Submitted Before Freeze',
    titleAr: 'تسليم الملف النهائي قبل الإغلاق',
    detail: 'Standard filename verified and submitted prior to 8 April 2027 · 23:59 GMT+3.',
    detailAr: 'التحقق من اسم الملف القياسي وإتمام التسليم قبل 8 أبريل 2027 الساعة 23:59.',
  },
];

const TEACHER_TOPICS = [
  { en: 'Quest Guidance', ar: 'إرشاد حول المهمة' },
  { en: 'Technical Help', ar: 'مساعدة تقنية' },
  { en: 'Submission & Filename Review', ar: 'مراجعة التسليم واسم الملف' },
  { en: 'Witness ID & Consent', ar: 'بطاقة الشاهد والموافقة' },
  { en: 'Team Collaboration', ar: 'التعاون الجماعي للفريق' },
];

function formatTimestamp(ts?: { seconds?: number; toDate?: () => Date } | null): string {
  if (!ts) return '';
  try {
    const date = typeof ts.toDate === 'function' ? ts.toDate() : ts.seconds ? new Date(ts.seconds * 1000) : null;
    if (!date) return '';
    return date.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getSeconds(ts?: { seconds?: number; toDate?: () => Date } | null): number {
  if (!ts) return 0;
  if (typeof ts.seconds === 'number') return ts.seconds;
  if (typeof ts.toDate === 'function') return Math.floor(ts.toDate().getTime() / 1000);
  return 0;
}

export function StudentHub({ phases, onNavigate, initialAuthMode }: StudentHubProps) {
  const { lang, t } = useLanguage();
  const {
    user,
    authReady,
    profilesLoading,
    homeView,
    isFaculty,
    isFacultyAdmin,
    facultyProfile,
    studentProfile,
    refreshProfiles,
    setStudentProfileLocal,
    logout,
  } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<HubTab>('overview');
  const [changePwOpen, setChangePwOpen] = useState(false);

  // Live Cloud State
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [team, setTeam] = useState<ProjectTeamRecord | null>(null);
  const [tasks, setTasks] = useState<TeamTaskRecord[]>([]);
  const [teamMessages, setTeamMessages] = useState<ChatMessageRecord[]>([]);
  const [threads, setThreads] = useState<TeacherThreadRecord[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [threadMessages, setThreadMessages] = useState<ChatMessageRecord[]>([]);
  const [logbooks, setLogbooks] = useState<LogbookRecord[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [extraResources, setExtraResources] = useState<SupplementaryResourceRecord[]>([]);
  const [ceremonyConsent, setCeremonyConsent] = useState<CeremonyConsentRecord | null>(null);

  // Interactive Forms
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'normal' | 'high'>('normal');
  const [newTaskDue, setNewTaskDue] = useState('This Week');
  const [savingTask, setSavingTask] = useState(false);

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joiningTeam, setJoiningTeam] = useState(false);

  const [chatText, setChatText] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [newThreadTopic, setNewThreadTopic] = useState(TEACHER_TOPICS[0].en);
  const [newThreadText, setNewThreadText] = useState('');
  const [creatingThread, setCreatingThread] = useState(false);
  const [threadReplyText, setThreadReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const [updatingMilestone, setUpdatingMilestone] = useState<number | null>(null);
  const [recentlyUnlockedIds, setRecentlyUnlockedIds] = useState<string[]>([]);
  const [replayingBadgeId, setReplayingBadgeId] = useState<string | null>(null);
  const prevUnlockedSetRef = useRef<Set<string> | null>(null);
  const badgesBaselineReadyRef = useRef(false);

  // Sync default assignee when student profile loads
  useEffect(() => {
    if (studentProfile && !newTaskAssignee) {
      setNewTaskAssignee(studentProfile.pupilName);
    }
  }, [studentProfile, newTaskAssignee]);

  // 1. Live Announcements listener
  useEffect(() => {
    if (!authReady || !user || !studentProfile) return;
    const q = query(collection(db, 'announcements'), limit(25));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: AnnouncementRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AnnouncementRecord, 'id'>),
        }));
        list.sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return getSeconds(b.createdAt) - getSeconds(a.createdAt);
        });
        setAnnouncements(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'announcements');
        } catch {
          // Handled safely without crashing shell
        }
      },
    );
    return () => unsub();
  }, [authReady, user, studentProfile]);

  // 2. Live Team document, Kanban Tasks & Team Chat listeners
  useEffect(() => {
    if (!authReady || !user || !studentProfile?.teamId) {
      setTeam(null);
      setTasks([]);
      setTeamMessages([]);
      return;
    }

    const teamId = studentProfile.teamId;
    const unsubTeam = onSnapshot(
      doc(db, 'teams', teamId),
      (snap) => {
        if (snap.exists()) {
          setTeam({ id: snap.id, ...(snap.data() as Omit<ProjectTeamRecord, 'id'>) });
        } else {
          setTeam(null);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `teams/${teamId}`);
        } catch {
          // Safe fallback
        }
      },
    );

    const unsubTasks = onSnapshot(
      query(collection(db, 'teams', teamId, 'tasks'), limit(60)),
      (snap) => {
        const list: TeamTaskRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TeamTaskRecord, 'id'>),
        }));
        setTasks(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `teams/${teamId}/tasks`);
        } catch {
          // Safe fallback
        }
      },
    );

    const unsubChat = onSnapshot(
      query(collection(db, 'teams', teamId, 'messages'), orderBy('createdAt', 'asc'), limit(80)),
      (snap) => {
        const list: ChatMessageRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessageRecord, 'id'>),
        }));
        setTeamMessages(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `teams/${teamId}/messages`);
        } catch {
          // Safe fallback
        }
      },
    );

    return () => {
      unsubTeam();
      unsubTasks();
      unsubChat();
    };
  }, [authReady, user, studentProfile?.teamId]);

  // Auto-scroll team chat when messages arrive while on chat tab
  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [teamMessages.length, activeTab]);

  // 3. Live Teacher Inbox Threads listener
  useEffect(() => {
    if (!authReady || !user || !studentProfile) return;
    const q = query(
      collection(db, 'teacher_threads'),
      where('studentUid', '==', user.uid),
      limit(20),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: TeacherThreadRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TeacherThreadRecord, 'id'>),
        }));
        list.sort((a, b) => getSeconds(b.updatedAt) - getSeconds(a.updatedAt));
        setThreads(list);
        setActiveThreadId((prev) => (prev && list.some((item) => item.id === prev) ? prev : list[0]?.id ?? null));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'teacher_threads');
        } catch {
          // Safe fallback
        }
      },
    );
    return () => unsub();
  }, [authReady, user, studentProfile]);

  // 4. Live Active Teacher Thread Messages listener
  useEffect(() => {
    if (!authReady || !user || !activeThreadId) {
      setThreadMessages([]);
      return;
    }
    const q = query(
      collection(db, 'teacher_threads', activeThreadId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(60),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setThreadMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ChatMessageRecord, 'id'>),
          })),
        );
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `teacher_threads/${activeThreadId}/messages`);
        } catch {
          // Safe fallback
        }
      },
    );
    return () => unsub();
  }, [authReady, user, activeThreadId]);

  // 5. One-time fetch of Student's Logbooks, Submissions & Public Extra Resources (for Pre-Checker & Badges)
  useEffect(() => {
    if (!authReady || !user || !studentProfile) return;
    const loadPersonalRecords = async () => {
      try {
        const [lbSnap, subSnap, resSnap, consentSnap] = await Promise.all([
          getDocs(query(collection(db, 'logbooks'), where('ownerUid', '==', user.uid), limit(10))),
          getDocs(query(collection(db, 'submissions'), where('ownerUid', '==', user.uid), limit(10))),
          getDocs(query(collection(db, 'resources'), where('restricted', '==', false), limit(25))),
          getDocs(query(collection(db, 'ceremony_consents'), where('ownerUid', '==', user.uid), limit(5))),
        ]);
        setLogbooks(lbSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LogbookRecord, 'id'>) })));
        setSubmissions(subSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubmissionRecord, 'id'>) })));
        setExtraResources(
          resSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupplementaryResourceRecord, 'id'>) })),
        );
        const firstConsent = consentSnap.docs[0];
        setCeremonyConsent(
          firstConsent
            ? { id: firstConsent.id, ...(firstConsent.data() as Omit<CeremonyConsentRecord, 'id'>) }
            : null,
        );
      } catch {
        // Non-blocking enrichment
      }
    };
    void loadPersonalRecords();
  }, [authReady, user, studentProfile]);

  const campusObj = useMemo(
    () => NEWTON_SCHOOLS.find((s) => s.code === studentProfile?.campusCode),
    [studentProfile?.campusCode],
  );
  const questObj = useMemo(
    () => QUESTS.find((q) => q.id === studentProfile?.questId),
    [studentProfile?.questId],
  );
  const categoryObj = useMemo(
    () => CATEGORIES.find((c) => c.num === studentProfile?.categoryNum),
    [studentProfile?.categoryNum],
  );
  const landmarkObj = useMemo(
    () => LANDMARKS.find((l) => l.code === questObj?.witness),
    [questObj?.witness],
  );
  const questRoadmap = useMemo(() => (questObj ? getQuestRoadmap(questObj) : null), [questObj]);

  const milestones = useMemo(() => {
    const raw = studentProfile?.milestones;
    if (Array.isArray(raw) && raw.length === 5) return raw;
    return [true, false, false, false, false];
  }, [studentProfile?.milestones]);

  const completedMilestonesCount = milestones.filter(Boolean).length;
  const doneTasksCount = tasks.filter((item) => item.status === 'done').length;

  const overallProgressPercent = useMemo(() => {
    const milestoneWeight = (completedMilestonesCount / 5) * 70;
    const taskWeight = tasks.length > 0 ? (doneTasksCount / tasks.length) * 30 : 0;
    return Math.min(100, Math.round(milestoneWeight + taskWeight));
  }, [completedMilestonesCount, doneTasksCount, tasks.length]);

  const standardFilename = useMemo(() => {
    if (!studentProfile) return '';
    const cleanName = studentProfile.pupilName.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '') || 'Pupil';
    const catFn = categoryObj?.fnVal ?? `Cat${studentProfile.categoryNum}`;
    return `${studentProfile.campusCode}_${studentProfile.keyStage}_${catFn}_${studentProfile.questId}_${cleanName}`;
  }, [studentProfile, categoryObj]);

  const daysUntilDeadline = useMemo(() => {
    const deadlineMs = Date.parse('2027-04-08T20:59:00Z'); // 23:59 GMT+3
    const diff = Math.ceil((deadlineMs - Date.now()) / (1000 * 60 * 60 * 24));
    return Math.max(0, diff);
  }, []);

  const requiresWalkthrough = Boolean(
    studentProfile && [5, 7, 9].includes(studentProfile.categoryNum),
  );

  // 7-Point Submission Readiness Pre-Checker
  const readinessChecks = useMemo(() => {
    if (!studentProfile) return [];
    const hasLogbook = logbooks.length > 0 || milestones[3];
    const hasSubmission = submissions.length > 0 || milestones[4];
    return [
      {
        id: 'consent',
        done: Boolean(studentProfile.termsAccepted && studentProfile.parentConsentApproved),
        label: t('Terms & Parent Consent Approved', 'الموافقة على الشروط وإقرار ولي الأمر'),
        detail: `${studentProfile.parentName} (${studentProfile.parentEmail})`,
      },
      {
        id: 'witness',
        done: Boolean(studentProfile.witnessSerial),
        label: t('Official Witness ID Serial Issued', 'إصدار الرقم التسلسلي الرسمي لبطاقة الشاهد'),
        detail: studentProfile.witnessSerial,
      },
      {
        id: 'quest',
        done: Boolean(questObj),
        label: t('Quest & Key Stage Locked', 'اعتماد المهمة والمرحلة الدراسية'),
        detail: questObj ? `${questObj.id} · ${questObj.title}` : studentProfile.questId,
      },
      {
        id: 'research',
        done: milestones[1],
        label: t('Field Research & Landmark Notes Logged', 'توثيق البحث الميداني وملاحظات المعلم الوطني'),
        detail: landmarkObj
          ? lang === 'ar'
            ? landmarkObj.nameAr
            : landmarkObj.name
          : t('Mark Stage 2 complete in Overview', 'فعّل المرحلة 2 في نظرة عامة'),
      },
      {
        id: 'prototype',
        done: milestones[2] || doneTasksCount >= 2,
        label: t('Core Digital Artefact Built (Student-Led · Responsible AI)', 'بناء المشروع الرقمي بقيادة الطالب (استخدام مسؤول للذكاء الاصطناعي)'),
        detail: requiresWalkthrough
          ? t('Programming category: prepare 2–3 min screen walkthrough video.', 'فئة البرمجة: جهّز فيديو شرح للشاشة (2–3 دقائق).')
          : t('Ensure high-resolution export or clean presentation deck.', 'تأكد من تصدير الملف بدقة عالية أو عرض تقديمي منظم.'),
      },
      {
        id: 'logbook',
        done: hasLogbook,
        label: t('15-Mark Reflection Logbook, Bibliography & AI Disclosure', 'سجل التأمل (15 درجة) والمراجع والإفصاح عن الذكاء الاصطناعي'),
        detail:
          logbooks.length > 0
            ? t('Saved in Cloud Reflection Logbook', 'محفوظ في سجل التأمل السحابي')
            : t('Complete in Official Packs or tick Stage 4 in your roadmap', 'أكمله في الأدلة الرسمية أو فعّل المرحلة 4 في خارطة مهمتك'),
      },
      {
        id: 'submission',
        done: hasSubmission,
        label: t('Final Project Submitted Before 8 Apr 2027', 'تسليم المشروع النهائي قبل 8 أبريل 2027'),
        detail:
          submissions.length > 0
            ? `${t('Status:', 'الحالة:')} ${submissions[0].moderationStatus.toUpperCase()}`
            : t('Open the Witness ID & Submit tab to upload your project', 'افتح تبويب بطاقة الشاهد والتسليم لرفع مشروعك'),
      },
      ...(studentProfile.ceremonyInvited || Boolean(ceremonyConsent)
        ? [
            {
              id: 'ceremony-consent',
              done: Boolean(ceremonyConsent),
              label: t('5th Annual Ceremony Parental Consent Form (Invited)', 'نموذج موافقة ولي الأمر للحفل الختامي الخامس (للمدعوين)'),
              detail: ceremonyConsent
                ? ceremonyConsent.status === 'teacher_verified'
                  ? t('Verified by Computing Teacher · Seat Confirmed', 'معتمد من معلم الحوسبة · تم تأكيد المقعد')
                  : t('Acknowledged by Parent · Ready to Print', 'تم إقرار ولي الأمر · جاهز للطباعة')
                : t('Open the Ceremony Consent tab for parent acknowledgement & A4 print', 'افتح تبويب موافقة الحفل لإقرار ولي الأمر وطباعة نموذج A4'),
            },
          ]
        : []),
    ];
  }, [studentProfile, logbooks, submissions, ceremonyConsent, milestones, questObj, landmarkObj, doneTasksCount, requiresWalkthrough, lang, t]);

  const isCeremonyInvited = Boolean(studentProfile?.ceremonyInvited || ceremonyConsent);

  const readinessPassed = readinessChecks.filter((c) => c.done).length;

  // Dynamic Achievement Badges
  const badges = useMemo(() => {
    const isTeamReady = Boolean(team && team.memberUids.length >= 2);
    return [
      {
        id: 'registered',
        unlocked: Boolean(studentProfile?.witnessSerial),
        title: t('Registered Witness', 'شاهد مسجّل رسمياً'),
        desc: t('Completed competition signup, parent consent, and Witness ID registration.', 'أكمل التسجيل وموافقة ولي الأمر وحصل على بطاقة الشاهد.'),
        icon: ShieldCheck,
      },
      {
        id: 'researcher',
        unlocked: milestones[1],
        title: t('Heritage Field Researcher', 'باحث تراثي ميداني'),
        desc: t('Documented primary cultural observations from QNL, NMoQ, or QNT.', 'وثّق ملاحظات ميدانية أصيلة من أحد المعالم الوطنية الثلاثة.'),
        icon: BookOpen,
      },
      {
        id: 'collaborator',
        unlocked: isTeamReady || teamMessages.length >= 2,
        title: t('Active Collaborator', 'عضو فريق نشط'),
        desc: t('Collaborated in a project workspace with classmates or shared team updates.', 'تعاون ضمن مساحة الفريق المشتركة أو شارك التحديثات مع زملائه.'),
        icon: Users,
      },
      {
        id: 'kanban',
        unlocked: doneTasksCount >= 3,
        title: t('Kanban Finisher', 'منجز المهام'),
        desc: t('Moved at least 3 project tasks across the Kanban board into Done.', 'أنجز 3 مهام مشروع على الأقل عبر لوحة المهام التفاعلية.'),
        icon: FolderKanban,
      },
      {
        id: 'scholar',
        unlocked: logbooks.length > 0 || milestones[3],
        title: t('Logbook Scholar', 'باحث السجل التأملي'),
        desc: t('Completed the 15-mark Academic Integrity Reflection Logbook & citations.', 'أكمل سجل التأمل الأكاديمي (15 درجة) وتوثيق المصادر.'),
        icon: GraduationCap,
      },
      {
        id: 'ready',
        unlocked: readinessPassed >= 6 || submissions.length > 0,
        title: t('Gala Submission Ready', 'جاهز للتسليم الختامي'),
        desc: t('Cleared submission pre-checks for the 8 April 2027 competition freeze.', 'اجتاز فحص الجاهزية قبل الموعد النهائي للتسليم في 8 أبريل 2027.'),
        icon: Award,
      },
    ];
  }, [studentProfile, milestones, team, teamMessages.length, doneTasksCount, logbooks.length, readinessPassed, submissions.length, t]);

  // Detect newly unlocked achievement badges during the active session and play celebration animations
  useEffect(() => {
    if (!studentProfile) return;
    const currentIds = new Set(badges.filter((b) => b.unlocked).map((b) => b.id));

    if (!badgesBaselineReadyRef.current) {
      // Establish initial baseline once profile loads so existing badges don't falsely re-toast
      prevUnlockedSetRef.current = currentIds;
      badgesBaselineReadyRef.current = true;
      return;
    }

    const prev = prevUnlockedSetRef.current ?? new Set<string>();
    const newlyUnlocked = badges.filter((b) => b.unlocked && !prev.has(b.id));
    prevUnlockedSetRef.current = currentIds;

    if (newlyUnlocked.length > 0) {
      const ids = newlyUnlocked.map((b) => b.id);
      setRecentlyUnlockedIds((existing) => Array.from(new Set([...existing, ...ids])));
      showToast(
        t(
          `Achievement Unlocked: ${newlyUnlocked.map((b) => b.title).join(', ')}!`,
          `وسام إنجاز جديد: ${newlyUnlocked.map((b) => b.title).join('، ')}!`,
        ),
      );
      const timer = window.setTimeout(() => {
        setRecentlyUnlockedIds((existing) => existing.filter((id) => !ids.includes(id)));
      }, 2800);
      return () => window.clearTimeout(timer);
    }
  }, [badges, studentProfile, showToast, t]);

  const triggerReplayBadge = (badgeId: string) => {
    setReplayingBadgeId(null);
    window.requestAnimationFrame(() => {
      setReplayingBadgeId(badgeId);
      window.setTimeout(() => {
        setReplayingBadgeId((cur) => (cur === badgeId ? null : cur));
      }, 950);
    });
  };

  // Handlers
  const handleToggleMilestone = async (index: number) => {
    if (!user || !studentProfile || index === 0) return; // Stage 0 (Registered) stays locked true
    const next = [...milestones];
    next[index] = !next[index];
    setUpdatingMilestone(index);
    try {
      await updateDoc(doc(db, 'student_profiles', user.uid), {
        milestones: next,
        updatedAt: serverTimestamp(),
      });
      setStudentProfileLocal({ ...studentProfile, milestones: next });
      showToast(t('Project milestone updated.', 'تم تحديث مرحلة المشروع بنجاح.'));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Could not update milestone.', 'تعذّر تحديث المرحلة.'),
        'error',
      );
    } finally {
      setUpdatingMilestone(null);
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !studentProfile?.teamId) return;
    const title = newTaskTitle.trim();
    if (title.length < 2) {
      showToast(t('Enter a task title (at least 2 characters).', 'أدخل عنوان المهمة (حرفان على الأقل).'), 'error');
      return;
    }
    setSavingTask(true);
    try {
      await addDoc(collection(db, 'teams', studentProfile.teamId, 'tasks'), {
        title: title.slice(0, 120),
        description: newTaskDesc.trim().slice(0, 500),
        status: 'todo' as KanbanStatus,
        assigneeName: (newTaskAssignee || studentProfile.pupilName).slice(0, 100),
        priority: newTaskPriority,
        dueLabel: (newTaskDue.trim() || 'Upcoming').slice(0, 40),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewTaskTitle('');
      setNewTaskDesc('');
      showToast(t('Task added to your team board.', 'تمت إضافة المهمة إلى لوحة الفريق.'));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Could not create task.', 'تعذّر إضافة المهمة.'),
        'error',
      );
    } finally {
      setSavingTask(false);
    }
  };

  const handleMoveTask = async (task: TeamTaskRecord, nextStatus: KanbanStatus) => {
    if (!studentProfile?.teamId || task.status === nextStatus) return;
    try {
      await updateDoc(doc(db, 'teams', studentProfile.teamId, 'tasks', task.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Could not move task.', 'تعذّر نقل المهمة.'),
        'error',
      );
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!studentProfile?.teamId) return;
    try {
      await deleteDoc(doc(db, 'teams', studentProfile.teamId, 'tasks', taskId));
      showToast(t('Task removed.', 'تم حذف المهمة.'));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Could not delete task.', 'تعذّر حذف المهمة.'),
        'error',
      );
    }
  };

  const handleJoinAnotherTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !studentProfile) return;
    const code = joinCodeInput.trim().toUpperCase();
    if (!/^NWT-[A-Z0-9]+$/.test(code)) {
      showToast(t('Enter a valid invite code like NWT-7K4M.', 'أدخل رمز دعوة صحيحاً مثل NWT-7K4M.'), 'error');
      return;
    }
    if (code === studentProfile.teamId) {
      showToast(t('You are already in this team.', 'أنت بالفعل عضو في هذا الفريق.'), 'error');
      return;
    }
    setJoiningTeam(true);
    try {
      const targetRef = doc(db, 'teams', code);
      const snap = await getDoc(targetRef);
      if (!snap.exists()) {
        showToast(t('No team found with that invite code.', 'لم يتم العثور على فريق بهذا الرمز.'), 'error');
        return;
      }
      const data = snap.data() as Omit<ProjectTeamRecord, 'id'>;
      const existingUids = Array.isArray(data.memberUids) ? data.memberUids : [];
      const existingNames = Array.isArray(data.memberNames) ? data.memberNames : [];
      if (existingUids.includes(user.uid)) {
        await updateDoc(doc(db, 'student_profiles', user.uid), {
          teamId: code,
          updatedAt: serverTimestamp(),
        });
        setStudentProfileLocal({ ...studentProfile, teamId: code });
        setJoinCodeInput('');
        showToast(t('Switched to team workspace.', 'تم الانتقال إلى مساحة الفريق.'));
        return;
      }
      if (existingUids.length >= 3) {
        showToast(t('That team already has the maximum of 3 students.', 'هذا الفريق مكتمل (الحد الأقصى 3 طلاب).'), 'error');
        return;
      }
      await updateDoc(targetRef, {
        memberUids: [...existingUids, user.uid],
        memberNames: [...existingNames, studentProfile.pupilName],
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'student_profiles', user.uid), {
        teamId: code,
        updatedAt: serverTimestamp(),
      });
      setStudentProfileLocal({ ...studentProfile, teamId: code });
      setJoinCodeInput('');
      showToast(t('Joined teammate workspace successfully.', 'تم الانضمام إلى فريق زميلك بنجاح.'));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Could not join team.', 'تعذّر الانضمام إلى الفريق.'),
        'error',
      );
    } finally {
      setJoiningTeam(false);
    }
  };

  const handleSendTeamMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !studentProfile?.teamId) return;
    const text = chatText.trim();
    if (!text) return;
    setSendingChat(true);
    try {
      await addDoc(collection(db, 'teams', studentProfile.teamId, 'messages'), {
        senderUid: user.uid,
        senderName: studentProfile.pupilName,
        senderRole: 'student',
        text: text.slice(0, 1000),
        createdAt: serverTimestamp(),
      });
      setChatText('');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Could not send message.', 'تعذّر إرسال الرسالة.'),
        'error',
      );
    } finally {
      setSendingChat(false);
    }
  };

  const handleCreateTeacherThread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !studentProfile) return;
    const text = newThreadText.trim();
    if (text.length < 3) {
      showToast(t('Please write your question for your teacher.', 'يرجى كتابة سؤالك للمعلم.'), 'error');
      return;
    }
    setCreatingThread(true);
    try {
      const threadRef = await addDoc(collection(db, 'teacher_threads'), {
        studentUid: user.uid,
        studentName: studentProfile.pupilName,
        campusCode: studentProfile.campusCode,
        questId: studentProfile.questId,
        topic: newThreadTopic.slice(0, 80),
        lastMessagePreview: text.slice(0, 180),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'teacher_threads', threadRef.id, 'messages'), {
        senderUid: user.uid,
        senderName: studentProfile.pupilName,
        senderRole: 'student',
        text: text.slice(0, 1500),
        createdAt: serverTimestamp(),
      });
      setNewThreadText('');
      setActiveThreadId(threadRef.id);
      showToast(t('Message sent privately to your campus computing teachers.', 'تم إرسال رسالتك بسرية إلى معلمي الحوسبة في فرعك.'));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Could not send message.', 'تعذّر إرسال الرسالة.'),
        'error',
      );
    } finally {
      setCreatingThread(false);
    }
  };

  const handleReplyTeacherThread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !studentProfile || !activeThreadId) return;
    const text = threadReplyText.trim();
    if (!text) return;
    setSendingReply(true);
    try {
      await addDoc(collection(db, 'teacher_threads', activeThreadId, 'messages'), {
        senderUid: user.uid,
        senderName: studentProfile.pupilName,
        senderRole: 'student',
        text: text.slice(0, 1500),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'teacher_threads', activeThreadId), {
        lastMessagePreview: text.slice(0, 180),
        status: 'open',
        updatedAt: serverTimestamp(),
      });
      setThreadReplyText('');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Could not send reply.', 'تعذّر إرسال الرد.'),
        'error',
      );
    } finally {
      setSendingReply(false);
    }
  };

  const copyToClipboard = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(label);
    } catch {
      showToast(value);
    }
  };

  // Loading & Onboarding / Role-Aware Gate
  if (!authReady || (user && profilesLoading && !studentProfile && !isFaculty)) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
        <p className="text-sm font-medium text-slate-500">
          {t('Loading your Student Hub...', 'جارٍ تحميل بوابة الطالب...')}
        </p>
      </div>
    );
  }

  // If a signed-in Admin, Teacher, or Judge visits the Student Hub tab, never trap them on the login form
  if (user && isFaculty && !studentProfile) {
    const portalLabel = isFacultyAdmin
      ? t('Admin Portal', 'بوابة الإدارة')
      : facultyProfile?.role === 'judge'
        ? t('Judges Panel', 'لجنة التحكيم')
        : t('School Teachers Panel', 'بوابة المعلمين');
    const roleLabel = isFacultyAdmin
      ? t('Competition Admin', 'مدير المسابقة')
      : facultyProfile?.role === 'judge'
        ? t('Competition Judge', 'عضو لجنة التحكيم')
        : t('School Teacher', 'معلم المدرسة');

    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="bg-[#0F1D3A] text-white px-6 py-5 border-b-2 border-[#C99A2E]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#EAD7A4]">
              {t('Active Staff Session Detected', 'جلسة عمل نشطة للهيئة الإدارية')}
            </p>
            <h1 className="font-serif text-2xl font-bold mt-1">
              {t(`Signed in as ${roleLabel}`, `أنت مسجّل الدخول بصفتك ${roleLabel}`)}
            </h1>
          </div>
          <div className="p-6 space-y-5 text-sm text-slate-600">
            <p className="leading-relaxed">
              {t(
                `Your account (${user.email ?? facultyProfile?.email ?? ''}) is registered as ${roleLabel}. Open your dedicated ${portalLabel} below, or sign out first if you wish to sign in with a student account.`,
                `حسابك (${user.email ?? facultyProfile?.email ?? ''}) مسجل بصفة ${roleLabel}. يمكنك الانتقال مباشرة إلى ${portalLabel} أدناه، أو تسجيل الخروج للدخول بحساب طالب.`,
              )}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onNavigate(homeView);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
              >
                <span>{t(`Go to My ${portalLabel}`, `الانتقال إلى ${portalLabel}`)}</span>
                <ArrowRight className="w-4 h-4 text-[#EAD7A4] rtl:rotate-180" />
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 rtl:rotate-180" />
                <span>{t('Sign Out & Log In as Student', 'تسجيل الخروج والدخول كطالب')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!user || !studentProfile) {
    return (
      <StudentOnboarding
        initialMode={user ? 'signup' : initialAuthMode}
        existingUser={user}
        onNavigate={onNavigate}
        onComplete={() => void refreshProfiles()}
      />
    );
  }

  const activeThread = threads.find((item) => item.id === activeThreadId) ?? null;

  // Build @mention candidates for Team Chat & Direct Teacher Inbox
  const myStudentMentionHandles = [
    toMentionHandle(studentProfile.pupilName),
    toMentionHandle(studentProfile.pupilName.split(' ')[0] || studentProfile.pupilName),
    studentProfile.username,
    'Team',
  ];

  const teamMemberCandidates: MentionCandidate[] = (team?.memberNames ?? [studentProfile.pupilName]).map(
    (name, idx) => ({
      id: `member-${idx}-${name}`,
      handle: toMentionHandle(name),
      label: name,
      subtitle: t('Team Member', 'عضو في الفريق'),
      kind: 'student',
    }),
  );

  const teamMentionCandidates: MentionCandidate[] = [
    {
      id: 'mention-team-all',
      handle: 'Team',
      label: t('Whole Project Team', 'جميع أعضاء الفريق'),
      subtitle: team?.memberNames.join(' · ') ?? studentProfile.pupilName,
      kind: 'team',
    },
    ...teamMemberCandidates,
    {
      id: 'mention-teacher',
      handle: 'Teacher',
      label: t('Computing Teacher', 'معلم الحوسبة'),
      subtitle: campusObj?.name || studentProfile.campusCode,
      kind: 'faculty',
    },
    {
      id: 'mention-quest',
      handle: studentProfile.questId,
      label: `${studentProfile.questId} · ${questObj?.title || t('My Quest', 'مهمتي')}`,
      subtitle: t('Quest Reference', 'مرجع المهمة'),
      kind: 'quest',
    },
    {
      id: 'mention-logbook',
      handle: 'Logbook',
      label: t('Reflection Logbook (15 Marks)', 'سجل التأمل (15 درجة)'),
      subtitle: t('Competition Milestone', 'مرحلة المسابقة'),
      kind: 'quest',
    },
    {
      id: 'mention-witnessid',
      handle: 'WitnessID',
      label: `Witness ID (${studentProfile.witnessSerial})`,
      subtitle: t('Official Witness Card', 'بطاقة الشاهد الرسمية'),
      kind: 'quest',
    },
  ];

  const teacherInboxMentionCandidates: MentionCandidate[] = [
    {
      id: 'inbox-teacher',
      handle: 'Teacher',
      label: t('Campus Computing Teacher', 'معلم الحوسبة بالمدرسة'),
      subtitle: campusObj?.name || studentProfile.campusCode,
      kind: 'faculty',
    },
    {
      id: 'inbox-admin',
      handle: 'Admin',
      label: t('Competition Office', 'مكتب المسابقة'),
      subtitle: 'Newton International School West Bay',
      kind: 'faculty',
    },
    {
      id: 'inbox-judge',
      handle: 'Judge',
      label: t('Judging & Moderation Panel', 'لجنة التحكيم'),
      subtitle: t('Rubric & Judging Queries', 'استفسارات التحكيم'),
      kind: 'faculty',
    },
    ...teamMemberCandidates,
    {
      id: 'inbox-quest',
      handle: activeThread?.questId || studentProfile.questId,
      label: `${activeThread?.questId || studentProfile.questId} · ${questObj?.title || t('My Quest', 'مهمتي')}`,
      subtitle: t('Quest Reference', 'مرجع المهمة'),
      kind: 'quest',
    },
    {
      id: 'inbox-logbook',
      handle: 'Logbook',
      label: t('Reflection Logbook', 'سجل التأمل'),
      subtitle: t('15-Mark Workbook', 'دفتر التأمل'),
      kind: 'quest',
    },
    {
      id: 'inbox-witnessid',
      handle: 'WitnessID',
      label: `Witness ID (${studentProfile.witnessSerial})`,
      subtitle: t('Official Witness Card', 'بطاقة الشاهد'),
      kind: 'quest',
    },
  ];

  const studentVisibleResources = [
    ...OFFICIAL_RESOURCES.filter((r) => !r.restricted),
    ...extraResources.map((r) => ({
      id: r.id,
      audience: r.audience,
      title: r.title,
      titleAr: r.titleAr || r.title,
      desc: r.desc,
      descAr: r.descAr || r.desc,
      format: r.format,
      driveUrl: r.driveUrl,
      restricted: r.restricted,
    })),
  ];

  const ceremonyPhase = phases.find((p) => p.num === 9);

  const tabs: { id: HubTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: t('Overview & Roadmap', 'النظرة العامة وخارطة المهمة'), icon: Calendar },
    { id: 'submissions', label: t('Witness ID & Submit', 'بطاقة الشاهد والتسليم'), icon: IdCard },
    { id: 'workspace', label: t('Team & Tasks', 'الفريق والمهام'), icon: FolderKanban },
    { id: 'chat', label: t('Team Chat', 'دردشة الفريق'), icon: MessageSquare },
    { id: 'teacher', label: t('Ask a Teacher', 'مراسلة المعلم'), icon: Inbox },
    ...(isCeremonyInvited
      ? [{ id: 'consent' as const, label: t('Gala Pass & Consent', 'بطاقة الحفل والموافقة'), icon: FileSignature }]
      : []),
    { id: 'support', label: t('Documents & Readiness', 'المستندات والجاهزية'), icon: ClipboardCheck },
    { id: 'awards', label: t('Badges & Certificate', 'الأوسمة والشهادة'), icon: Award },
  ];

  return (
    <div className="bg-[#F8FAFC] min-h-screen pb-16">
      {/* Top Student Identity Banner */}
      <section className="no-print bg-[#0F1D3A] text-white border-b border-[#C99A2E]/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-5">
              <div className="w-16 h-20 sm:w-20 sm:h-24 rounded-xl overflow-hidden border-2 border-[#C99A2E]/60 bg-[#172A52] shrink-0 flex items-center justify-center">
                {studentProfile.photoDataUrl ? (
                  <img
                    src={studentProfile.photoDataUrl}
                    alt={studentProfile.pupilName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <UserCheck className="w-8 h-8 text-[#EAD7A4]" />
                )}
              </div>

              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#EAD7A4]">
                  {t('Personal Student Hub · 5th Annual Newton Computing Competition', 'بوابة الطالب الشخصية · المسابقة السنوية الخامسة للحوسبة')}
                </p>
                <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white mt-1 truncate">
                  {studentProfile.pupilName}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300 tabular-nums">
                  <span className="font-mono text-[#EAD7A4]">@{studentProfile.username}</span>
                  <span>·</span>
                  <span className="font-mono">{studentProfile.witnessSerial}</span>
                  <span>·</span>
                  <span>
                    {campusObj ? (lang === 'ar' ? campusObj.nameAr : campusObj.name) : studentProfile.campusCode} ({studentProfile.yearGroup})
                  </span>
                  <span>·</span>
                  <span>
                    {studentProfile.questId}
                    {questObj ? ` — ${questObj.title}` : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
              <div className="bg-[#172A52] border border-white/10 rounded-xl px-4 py-3 min-w-[230px]">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">{t('Overall Readiness', 'نسبة الجاهزية الكلية')}</span>
                  <span className="font-mono font-bold text-[#EAD7A4] tabular-nums">{overallProgressPercent}%</span>
                </div>
                <div className="mt-2 h-2 w-full bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#C99A2E] rounded-full transition-all duration-300"
                    style={{ width: `${overallProgressPercent}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-300 tabular-nums">
                  <span>
                    {t('Team Code:', 'رمز الفريق:')} <strong className="font-mono text-white">{studentProfile.teamId || '—'}</strong>
                  </span>
                  <span>
                    {daysUntilDeadline} {t('days left', 'يوماً متبقياً')}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setChangePwOpen(true)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#EAD7A4] border border-[#C9A24D]/40 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{t('Change Password', 'تغيير كلمة المرور')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 border border-white/20 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 rtl:rotate-180" />
                  <span>{t('Sign Out', 'تسجيل الخروج')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Workspace Tab Bar */}
          <div className="mt-7 flex items-center gap-2 overflow-x-auto pb-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-[#0F1D3A]'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-[#B8860B]' : 'text-[#EAD7A4]'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Tab Body */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        {/* TAB 1: OVERVIEW, NEWS & DUAL TIMELINES */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Column: Project Milestone Timeline + Competition 9-Phase Timeline */}
            <div className="lg:col-span-7 space-y-8">
              {/* Private 5-Step Quest Roadmap & Personal Milestone Tracker */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A87B0A]">
                      {t('Private Student Progress · Synced to Your Account', 'تقدم الطالب الخاص · محفوظ تلقائياً في حسابك')}
                    </p>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A] mt-0.5">
                      {t('My 5-Step Quest Roadmap', 'خارطة الطريق الخاصة بمهمتي (5 خطوات)')}
                      {questObj ? ` — ${questObj.title}` : ''}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {t('Tick each stage as you progress toward the 8 April 2027 deadline to unlock Heritage Achievement Badges.', 'حدّد كل خطوة تنجزها نحو الموعد النهائي في 8 أبريل 2027 لفتح أوسمة الإنجاز التراثية.')}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#0F1D3A] tabular-nums">
                    {completedMilestonesCount} / 5 {t('Completed', 'مكتمل')}
                  </span>
                </div>

                <div className="mt-5 space-y-3">
                  {PROJECT_MILESTONES.map((stage) => {
                    const checked = Boolean(milestones[stage.idx]);
                    const locked = stage.idx === 0;
                    const questStep = questRoadmap?.steps[stage.idx];
                    return (
                      <button
                        key={stage.idx}
                        type="button"
                        disabled={locked || updatingMilestone === stage.idx}
                        onClick={() => void handleToggleMilestone(stage.idx)}
                        className={`w-full text-start flex items-start gap-4 p-4 rounded-xl border transition-all duration-200 ${
                          checked
                            ? 'bg-[#F4F7FB] border-[#0F1D3A]/25'
                            : 'bg-white border-slate-200 hover:border-[#C99A2E]/70 hover:bg-[#FDFBF7]'
                        } ${locked ? 'cursor-default' : 'cursor-pointer'}`}
                      >
                        <div
                          className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                            checked
                              ? 'bg-[#0F1D3A] border-[#0F1D3A] text-[#EAD7A4]'
                              : 'border-slate-300 bg-white text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-[#0F1D3A]">
                              <span className="font-mono text-xs text-[#B8860B] me-2">0{stage.idx + 1}</span>
                              {lang === 'ar'
                                ? (questStep?.titleAr ?? stage.titleAr)
                                : (questStep?.title ?? stage.title)}
                            </p>
                            {locked && (
                              <span className="text-[11px] font-medium text-emerald-700 shrink-0">
                                {t('Verified', 'معتمد')}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                            {lang === 'ar'
                              ? (questStep?.detailAr ?? stage.detailAr)
                              : (questStep?.detail ?? stage.detail)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Competition Timeline: 4 Key Stages for Students & Parents */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider uppercase text-[#A87B0A]">
                      {t('Competition Timeline', 'الجدول الزمني للمسابقة')}
                    </p>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A] mt-0.5">
                      {t('Key Dates for Students & Parents', 'المواعيد الرئيسية للطلاب وأولياء الأمور')}
                    </h2>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#B8860B] tabular-nums">
                    {t('2027 Schedule · Jan – Apr 2027', 'جدول 2027 · يناير – أبريل 2027')}
                  </span>
                </div>

                <div className="mt-5 divide-y divide-slate-100">
                  {getPublicTimelineStages(phases).map((stage) => (
                    <div key={stage.step} className="py-3.5 flex items-start gap-4">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold shrink-0 tabular-nums ${
                          stage.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : stage.status === 'in-progress'
                              ? 'bg-[#0F1D3A] text-[#EAD7A4]'
                              : 'bg-slate-100 text-[#0F1D3A]'
                        }`}
                      >
                        0{stage.step}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#0F1D3A]">
                            {t(`Step ${stage.step} · `, `المرحلة ${stage.step} · `)}
                            {lang === 'ar' ? stage.nameAr : stage.name}
                          </p>
                          <span className="font-mono text-[11px] font-semibold text-[#A87B0A] tabular-nums">
                            {lang === 'ar' ? stage.dateAr : stage.date}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {lang === 'ar' ? stage.descAr : stage.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Live Competition News Feed + Quick Actions */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <Megaphone className="w-5 h-5 text-[#B8860B]" />
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      {t('Competition News & Updates', 'أخبار وتحديثات المسابقة')}
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {announcements.length}
                  </span>
                </div>

                <div className="mt-4 space-y-4">
                  {announcements.length === 0 ? (
                    <div className="p-5 rounded-xl bg-[#F8FAFC] border border-slate-200">
                      <p className="text-sm font-semibold text-[#0F1D3A]">
                        {t('Welcome to the 5th Annual Newton Computing Competition', 'أهلاً بك في المسابقة السنوية الخامسة للحوسبة في نيوتن')}
                      </p>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                        {t(
                          'Official bulletins, workshop alerts, and deadline reminders published by Newton Group faculty will appear here in real time.',
                          'ستظهر هنا النشرات الرسمية ومواعيد ورش العمل وتنبيهات التسليم فور نشرها من قبل الهيئة التدريسية في مجموعة نيوتن.',
                        )}
                      </p>
                    </div>
                  ) : (
                    announcements.map((item) => (
                      <article
                        key={item.id}
                        className={`p-4 rounded-xl border ${
                          item.pinned
                            ? 'bg-[#FAF6EC] border-[#C99A2E]/40'
                            : 'bg-[#F8FAFC] border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide">
                          <span className="inline-flex items-center gap-1 text-[#B8860B]">
                            {item.pinned && <Pin className="w-3 h-3" />}
                            {item.category}
                          </span>
                          <span className="font-mono text-slate-500 font-normal tabular-nums">
                            {formatTimestamp(item.createdAt)}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[#0F1D3A] mt-1.5">
                          {lang === 'ar' && item.titleAr ? item.titleAr : item.title}
                        </h3>
                        <div className="mt-1.5">
                          <RichTextRenderer
                            content={lang === 'ar' && item.bodyAr ? item.bodyAr : item.body}
                            dir={lang === 'ar' && item.bodyAr ? 'rtl' : 'ltr'}
                            className="text-xs text-slate-700"
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 mt-2.5">
                          {t('Published by', 'نُشر بواسطة')} {item.authorName}
                        </p>
                      </article>
                    ))
                  )}
                </div>
              </div>

              {/* Quick Workspace Shortcuts */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
                <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                  {t('Quick Actions', 'إجراءات سريعة')}
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('workspace')}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 hover:border-[#0F1D3A] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-[#0F1D3A]">
                    {t('Open Team Kanban Board', 'فتح لوحة مهام الفريق')} ({tasks.length})
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#B8860B] rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('teacher')}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 hover:border-[#0F1D3A] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-[#0F1D3A]">
                    {t('Send a Private Message to a Teacher', 'إرسال رسالة خاصة إلى المعلم')}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#B8860B] rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('submissions')}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#0F1D3A] text-white hover:bg-[#172A52] transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold">
                    {t('Open Witness ID & Final Project Submission', 'فتح بطاقة الشاهد وتسليم المشروع النهائي')}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#EAD7A4] rtl:rotate-180" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 1B: EMBEDDED WITNESS ID STUDIO & PROJECT SUBMISSIONS */}
        {activeTab === 'submissions' && (
          <ParentWitnessStudio
            embeddedInHub
            initialTab="track"
            onNavigate={onNavigate}
          />
        )}

        {/* TAB 2: TEAM COLLABORATION & KANBAN BOARD */}
        {activeTab === 'workspace' && (
          <div className="space-y-6">
            {/* Team Summary & Invite Code Bar */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#B8860B]">
                  {t('Collaborative Project Workspace (Max 3 Pupils)', 'مساحة العمل الجماعي للمشروع (بحد أقصى 3 طلاب)')}
                </p>
                <h2 className="font-serif text-2xl font-bold text-[#0F1D3A] mt-1">
                  {team?.name ?? `${studentProfile.pupilName}'s Workspace`}
                </h2>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-700">
                  <span className="font-semibold text-[#0F1D3A]">
                    {t('Team Members', 'أعضاء الفريق')} ({team?.memberNames.length ?? 1}/3):
                  </span>
                  {(team?.memberNames ?? [studentProfile.pupilName]).map((name, idx) => (
                    <span
                      key={`${name}-${idx}`}
                      className="px-2.5 py-1 rounded-md bg-[#F4F7FB] border border-slate-200 text-[#0F1D3A] font-medium"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {studentProfile.teamId && (
                  <button
                    type="button"
                    onClick={() =>
                      void copyToClipboard(
                        studentProfile.teamId,
                        t('Invite code copied! Share it with up to 2 classmates.', 'تم نسخ رمز الدعوة! شاركه مع زميلين كحد أقصى.'),
                      )
                    }
                    className="inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#0F1D3A] text-white text-xs font-semibold hover:bg-[#172A52] transition-colors cursor-pointer"
                  >
                    <span className="text-slate-300">{t('Invite Code:', 'رمز الدعوة:')}</span>
                    <span className="font-mono text-[#EAD7A4] tracking-wider">{studentProfile.teamId}</span>
                    <Copy className="w-3.5 h-3.5 text-[#EAD7A4]" />
                  </button>
                )}

                {(!team || team.memberUids.length === 1) && (
                  <form onSubmit={handleJoinAnotherTeam} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder={t('Join code (NWT-XXXX)', 'رمز فريق (NWT-XXXX)')}
                      className="px-3 py-2.5 text-xs font-mono border border-slate-300 rounded-xl bg-white text-[#0F1D3A] w-44 focus:outline-none focus:border-[#0F1D3A]"
                    />
                    <button
                      type="submit"
                      disabled={joiningTeam}
                      className="px-3.5 py-2.5 rounded-xl border border-[#0F1D3A] text-[#0F1D3A] text-xs font-semibold hover:bg-[#F4F7FB] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {joiningTeam ? t('Joining...', 'جارٍ الانضمام...') : t('Join Team', 'انضمام')}
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Add Task Composer */}
            <form
              onSubmit={handleAddTask}
              className="bg-white border border-slate-200 rounded-2xl p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
            >
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                  {t('New Project Task', 'مهمة مشروع جديدة')}
                </label>
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder={t('e.g., Export desert rose SVG assets', 'مثال: تصميم عناصر وردة الصحراء')}
                  maxLength={120}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0F1D3A]"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                  {t('Notes (Optional)', 'ملاحظات (اختياري)')}
                </label>
                <input
                  type="text"
                  value={newTaskDesc}
                  onChange={(e) => setNewTaskDesc(e.target.value)}
                  placeholder={t('Details or deliverable target', 'التفاصيل أو المخرج المطلوب')}
                  maxLength={500}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0F1D3A]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                  {t('Assignee', 'المسؤول')}
                </label>
                <select
                  value={newTaskAssignee}
                  onChange={(e) => setNewTaskAssignee(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:border-[#0F1D3A]"
                >
                  {(team?.memberNames ?? [studentProfile.pupilName]).map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                  {t('Priority', 'الأولوية')}
                </label>
                <select
                  value={newTaskPriority}
                  onChange={(e) => setNewTaskPriority(e.target.value as 'normal' | 'high')}
                  className="w-full px-2.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:border-[#0F1D3A]"
                >
                  <option value="normal">{t('Normal', 'عادي')}</option>
                  <option value="high">{t('High', 'عاجل')}</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={savingTask}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F1D3A] text-white text-sm font-semibold hover:bg-[#172A52] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#EAD7A4]" />
                  <span>{savingTask ? t('Adding...', 'جارٍ الحفظ...') : t('Add Task', 'إضافة مهمة')}</span>
                </button>
              </div>
            </form>

            {/* 3-Column Live Kanban Board */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {(
                [
                  { id: 'todo', label: t('To Do', 'قيد الانتظار'), accent: 'text-slate-700' },
                  { id: 'in_progress', label: t('In Progress', 'قيد التنفيذ'), accent: 'text-[#B8860B]' },
                  { id: 'done', label: t('Done', 'مكتمل'), accent: 'text-emerald-700' },
                ] as { id: KanbanStatus; label: string; accent: string }[]
              ).map((col) => {
                const colTasks = tasks.filter((item) => item.status === col.id);
                return (
                  <div
                    key={col.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col min-h-[340px]"
                  >
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <h3 className={`text-sm font-bold uppercase tracking-wider ${col.accent}`}>
                        {col.label}
                      </h3>
                      <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                        {colTasks.length}
                      </span>
                    </div>

                    <div className="mt-4 space-y-3 flex-1">
                      {colTasks.length === 0 ? (
                        <p className="text-xs text-slate-400 py-8 text-center">
                          {t('No tasks in this column yet.', 'لا توجد مهام في هذا العمود بعد.')}
                        </p>
                      ) : (
                        colTasks.map((task) => (
                          <div
                            key={task.id}
                            className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-semibold text-[#0F1D3A] leading-snug">
                                {task.title}
                              </p>
                              <button
                                type="button"
                                onClick={() => void handleDeleteTask(task.id)}
                                aria-label={t('Delete task', 'حذف المهمة')}
                                className="text-slate-400 hover:text-red-600 transition-colors cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {task.description && (
                              <p className="text-xs text-slate-600 leading-relaxed">{task.description}</p>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                              <span>{task.assigneeName || studentProfile.pupilName}</span>
                              <span className={task.priority === 'high' ? 'text-amber-700 font-semibold' : ''}>
                                {task.priority === 'high' ? t('High Priority', 'أولوية عالية') : task.dueLabel}
                              </span>
                            </div>

                            <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2">
                              {col.id !== 'todo' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleMoveTask(task, col.id === 'done' ? 'in_progress' : 'todo')
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
                                >
                                  <ArrowLeft className="w-3 h-3 rtl:rotate-180" />
                                  <span>{t('Move Back', 'رجوع')}</span>
                                </button>
                              ) : (
                                <span />
                              )}

                              {col.id !== 'done' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleMoveTask(task, col.id === 'todo' ? 'in_progress' : 'done')
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F1D3A] hover:text-[#B8860B] cursor-pointer"
                                >
                                  <span>
                                    {col.id === 'todo'
                                      ? t('Start Task', 'بدء التنفيذ')
                                      : t('Mark Done', 'تم الإنجاز')}
                                  </span>
                                  <ArrowRight className="w-3 h-3 rtl:rotate-180" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: LIVE TEAM CHAT */}
        {activeTab === 'chat' && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col h-[620px]">
            <div className="px-6 py-4 border-b border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">
                  {team?.name ?? t('Project Team Chat', 'دردشة فريق المشروع')}
                </h2>
                <p className="text-xs text-slate-600">
                  {t(
                    'Private real-time chat restricted strictly to your team members and Newton faculty moderators.',
                    'محادثة فورية خاصة ومقصورة على أعضاء فريقك ومعلمي مجموعة نيوتن المشرفين فقط.',
                  )}
                </p>
              </div>
              <span className="font-mono text-xs text-slate-600">
                {team?.memberNames.join(' · ') ?? studentProfile.pupilName}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-white">
              {teamMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
                  <MessageSquare className="w-10 h-10 text-slate-300" />
                  <p className="mt-3 text-sm font-semibold text-[#0F1D3A]">
                    {t('Start coordinating with your team', 'ابدأ التنسيق مع فريقك')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {t(
                      'Share research findings, split design slides, or paste links to your scratchpad notes.',
                      'شارك ملاحظات البحث الميداني، وزّع الشرائح والمهام، وتابع تقدم مشروعكم معاً.',
                    )}
                  </p>
                </div>
              ) : (
                teamMessages.map((msg) => {
                  const isMine = msg.senderUid === user.uid;
                  const mentionedMe = !isMine && textMentionsAny(msg.text, myStudentMentionHandles);
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-1">
                        <span className="font-semibold text-[#0F1D3A]">{msg.senderName}</span>
                        {msg.senderRole === 'faculty' && (
                          <span className="text-[#B8860B] font-semibold">
                            {t('Teacher', 'معلم')}
                          </span>
                        )}
                        {mentionedMe && (
                          <span className="px-1.5 py-0.5 rounded bg-[#FAF6EC] border border-[#C99A2E]/50 text-[10px] font-semibold text-[#8C6508]">
                            {t('Mentioned you', 'ذكرك في الرسالة')}
                          </span>
                        )}
                        <span className="font-mono tabular-nums">{formatTimestamp(msg.createdAt)}</span>
                      </div>
                      <div
                        className={`max-w-[80%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-line ${
                          isMine
                            ? 'bg-[#0F1D3A] text-white'
                            : mentionedMe
                              ? 'bg-[#FAF6EC] text-[#0F1D3A] border border-[#C99A2E]/60'
                              : 'bg-[#F4F7FB] text-[#0F172A] border border-slate-200'
                        }`}
                      >
                        <MentionText text={msg.text} isDarkBubble={isMine} />
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleSendTeamMessage}
              className="p-4 border-t border-slate-200 bg-[#F8FAFC] flex items-center gap-3"
            >
              <MentionInput
                value={chatText}
                onChange={setChatText}
                candidates={teamMentionCandidates}
                placeholder={t(
                  'Write a message... Type @ to mention teammates or @Teacher',
                  'اكتب رسالة... اكتب @ للإشارة إلى زملائك أو @Teacher',
                )}
                menuTitle={t('Mention teammate, teacher, or quest', 'إشارة إلى زميل أو معلم أو مهمة')}
                maxLength={1000}
                className="w-full px-4 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#0F1D3A]"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatText.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F1D3A] text-white text-sm font-semibold hover:bg-[#172A52] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4 text-[#EAD7A4]" />
                <span>{t('Send', 'إرسال')}</span>
              </button>
            </form>
          </div>
        )}

        {/* TAB 4: DIRECT STUDENT-TO-TEACHER INBOX */}
        {activeTab === 'teacher' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Sidebar: New Message + Thread List */}
            <div className="lg:col-span-5 space-y-5">
              <form
                onSubmit={handleCreateTeacherThread}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
              >
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">
                    {t('Send a Message to Your Teacher', 'أرسل رسالة إلى معلمك')}
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {t(
                      'Delivered directly to verified Newton Group Computing Faculty for safeguarding-compliant guidance.',
                      'تُرسل مباشرة إلى معلمي الحوسبة المعتمدين في مجموعة نيوتن لضمان إشراف تربوي آمن.',
                    )}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                    {t('Topic', 'الموضوع')}
                  </label>
                  <select
                    value={newThreadTopic}
                    onChange={(e) => setNewThreadTopic(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:border-[#0F1D3A]"
                  >
                    {TEACHER_TOPICS.map((topic) => (
                      <option key={topic.en} value={topic.en}>
                        {lang === 'ar' ? topic.ar : topic.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                    {t('Your Question or Update', 'سؤالك أو استفسارك')}
                  </label>
                  <MentionInput
                    multiline
                    rows={3}
                    value={newThreadText}
                    onChange={setNewThreadText}
                    candidates={teacherInboxMentionCandidates}
                    placeholder={t(
                      'Ask about quest expectations, rubric marks... Type @ to mention @Teacher, @Admin, or your quest',
                      'اسأل عن متطلبات المهمة... اكتب @ للإشارة إلى @Teacher أو @Admin أو مهمتك',
                    )}
                    menuTitle={t('Mention teacher, office, or quest', 'إشارة إلى معلم أو الإدارة أو المهمة')}
                    maxLength={1500}
                    wrapperClassName="w-full"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0F1D3A]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={creatingThread}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F1D3A] text-white text-sm font-semibold hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-4 h-4 text-[#EAD7A4]" />
                  <span>{creatingThread ? t('Sending...', 'جارٍ الإرسال...') : t('Start Teacher Thread', 'إرسال إلى المعلم')}</span>
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  {t('My Teacher Conversations', 'محادثاتي مع المعلمين')} ({threads.length})
                </h3>
                {threads.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    {t('You have not messaged a teacher yet.', 'لم ترسل أي رسالة إلى المعلم بعد.')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {threads.map((th) => {
                      const selected = th.id === activeThreadId;
                      return (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() => setActiveThreadId(th.id)}
                          className={`w-full text-start p-3.5 rounded-xl border transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#F4F7FB] border-[#0F1D3A]'
                              : 'bg-white border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#0F1D3A]">{th.topic}</span>
                            <span
                              className={`text-[11px] font-semibold ${
                                th.status === 'resolved' ? 'text-emerald-700' : 'text-[#B8860B]'
                              }`}
                            >
                              {th.status === 'resolved' ? t('Resolved', 'مغلق') : t('Open', 'مفتوح')}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                            {th.lastMessagePreview}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Pane: Active Teacher Thread */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl flex flex-col min-h-[540px] overflow-hidden">
              {activeThread ? (
                <>
                  <div className="px-6 py-4 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                        {activeThread.topic}
                      </h3>
                      <p className="text-xs text-slate-500 font-mono">
                        {activeThread.campusCode} · {activeThread.questId}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        activeThread.status === 'resolved' ? 'text-emerald-700' : 'text-[#B8860B]'
                      }`}
                    >
                      {activeThread.status === 'resolved' ? t('Resolved by Teacher', 'تمت الإجابة') : t('Active Thread', 'محادثة نشطة')}
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto p-6 space-y-4">
                    {threadMessages.map((msg) => {
                      const isFacultyMsg = msg.senderRole === 'faculty';
                      const mentionedMe =
                        isFacultyMsg && textMentionsAny(msg.text, myStudentMentionHandles);
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isFacultyMsg ? 'items-start' : 'items-end'}`}
                        >
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-1">
                            <span className="font-semibold text-[#0F1D3A]">{msg.senderName}</span>
                            {isFacultyMsg && (
                              <span className="text-[#B8860B] font-semibold">
                                {t('Newton Faculty', 'هيئة التدريس')}
                              </span>
                            )}
                            {mentionedMe && (
                              <span className="px-1.5 py-0.5 rounded bg-[#FAF6EC] border border-[#C99A2E]/50 text-[10px] font-semibold text-[#8C6508]">
                                {t('Mentioned you', 'ذكرك في الرسالة')}
                              </span>
                            )}
                            <span className="font-mono tabular-nums">{formatTimestamp(msg.createdAt)}</span>
                          </div>
                          <div
                            className={`max-w-[85%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-line ${
                              isFacultyMsg
                                ? 'bg-[#FAF6EC] border border-[#C99A2E]/40 text-[#0F1D3A]'
                                : 'bg-[#0F1D3A] text-white'
                            }`}
                          >
                            <MentionText text={msg.text} isDarkBubble={!isFacultyMsg} />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <form
                    onSubmit={handleReplyTeacherThread}
                    className="p-4 border-t border-slate-200 bg-[#F8FAFC] flex items-center gap-3"
                  >
                    <MentionInput
                      value={threadReplyText}
                      onChange={setThreadReplyText}
                      candidates={teacherInboxMentionCandidates}
                      placeholder={t(
                        'Write a reply... Type @ to mention @Teacher, @Logbook, or your quest',
                        'اكتب رداً... اكتب @ للإشارة إلى @Teacher أو @Logbook أو مهمتك',
                      )}
                      menuTitle={t('Mention in conversation', 'إشارة في المحادثة')}
                      maxLength={1500}
                      className="w-full px-4 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#0F1D3A]"
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !threadReplyText.trim()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F1D3A] text-white text-sm font-semibold hover:bg-[#172A52] disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Send className="w-4 h-4 text-[#EAD7A4]" />
                      <span>{t('Reply', 'رد')}</span>
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
                  <Inbox className="w-10 h-10 text-slate-300" />
                  <p className="mt-3 text-sm font-semibold text-[#0F1D3A]">
                    {t('Select a conversation or start a new one', 'اختر محادثة أو ابدأ رسالة جديدة')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 max-w-sm">
                    {t(
                      'Replies from your campus computing teachers appear here immediately.',
                      'ستظهر ردود معلمي الحوسبة في فرعك هنا فور إرسالها.',
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: ADMIN-ASSIGNED GALA INVITATION PASS & CEREMONY PARENTAL CONSENT FORM */}
        {activeTab === 'consent' && isCeremonyInvited && (
          <div className="space-y-6">
            <GalaPassCard
              profile={studentProfile}
              ceremonyDate={ceremonyPhase?.date}
            />
            <CeremonyConsentStudio
              studentProfile={studentProfile}
              ceremonyDate={ceremonyPhase?.date}
              mode="student"
              onConsentChange={setCeremonyConsent}
            />
          </div>
        )}

        {/* TAB 6: SUPPORT FILES, GOOGLE WORKSPACE TOOLKIT & READINESS PRE-CHECKER */}
        {activeTab === 'support' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Interactive 7-Point Submission Readiness Pre-Checker */}
            <div className="lg:col-span-6 space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      {t('Submission Readiness Pre-Checker', 'فحص الجاهزية قبل التسليم')}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {t('Automated compliance check against official 5th Annual rules.', 'فحص تلقائي للالتزام بضوابط المسابقة السنوية الخامسة.')}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#0F1D3A] tabular-nums">
                    {readinessPassed} / {readinessChecks.length}
                  </span>
                </div>

                <div className="mt-5 space-y-3">
                  {readinessChecks.map((check) => (
                    <div
                      key={check.id}
                      className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                        check.done
                          ? 'bg-emerald-50/60 border-emerald-200'
                          : 'bg-[#F8FAFC] border-slate-200'
                      }`}
                    >
                      <CheckCircle2
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          check.done ? 'text-emerald-700' : 'text-slate-300'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#0F1D3A]">{check.label}</p>
                        <p className="text-xs text-slate-600 mt-0.5">{check.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Standard Filename Generator Strip */}
                <div className="mt-6 p-4 rounded-xl bg-[#0F1D3A] text-white">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EAD7A4]">
                    {t('Your Required Official Filename', 'اسم الملف القياسي المطلوب لتسليمك')}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <code className="font-mono text-xs sm:text-sm text-white break-all">
                      {standardFilename}
                    </code>
                    <button
                      type="button"
                      onClick={() =>
                        void copyToClipboard(
                          standardFilename,
                          t('Official filename copied to clipboard.', 'تم نسخ اسم الملف الرسمي.'),
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#EAD7A4] shrink-0 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{t('Copy', 'نسخ')}</span>
                    </button>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('resources')}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#0F1D3A] text-[#0F1D3A] text-xs font-semibold hover:bg-[#F4F7FB] cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>{t('Open Reflection Logbook', 'فتح سجل التأمل')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('submissions')}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F1D3A] text-white text-xs font-semibold hover:bg-[#172A52] cursor-pointer"
                  >
                    <FileCheck2 className="w-4 h-4 text-[#EAD7A4]" />
                    <span>{t('Witness ID & Submit Project', 'بطاقة الشاهد وتسليم المشروع')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Official Support Files + Personal Quest Roadmap */}
            <div className="lg:col-span-6 space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      {t('Official Documents & Packs', 'المستندات والأدلة الرسمية')}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {t('All official competition guides, field workbooks, and parent packs under your account.', 'جميع أدلة المسابقة الرسمية وسجلات البحث الميداني وحزم أولياء الأمور ضمن حسابك.')}
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  {isCeremonyInvited && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('consent')}
                      className="w-full text-start p-4 rounded-xl border border-[#C99A2E]/50 bg-[#FAF6EC] hover:border-[#0F1D3A] transition-colors cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F1D3A]">
                            {t(
                              '5th Annual Ceremony Parental Consent Form (Invited Finalist / Winner)',
                              'نموذج موافقة ولي الأمر للحفل الختامي الخامس (للمتأهلين والفائزين)',
                            )}
                          </p>
                          <p className="text-xs text-slate-600 mt-1">
                            {t(
                              'Unlocked by Competition Admin: complete attendance permission, media release, medical declaration, and print A4 copy.',
                              'مُتاح لك من إدارة المسابقة: أكمل إذن الحضور والتصوير والإقرار الطبي واطبع نسخة A4.',
                            )}
                          </p>
                        </div>
                        <FileSignature className="w-4 h-4 text-[#B8860B] shrink-0 mt-0.5" />
                      </div>
                    </button>
                  )}

                  {studentVisibleResources.map((res) => (
                    <a
                      key={res.id}
                      href={res.driveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block p-4 rounded-xl border border-slate-200 hover:border-[#0F1D3A] hover:bg-[#F8FAFC] transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F1D3A]">
                            {lang === 'ar' ? res.titleAr : res.title}
                          </p>
                          <p className="text-xs text-slate-600 mt-1">
                            {lang === 'ar' ? res.descAr : res.desc}
                          </p>
                        </div>
                        <ExternalLink className="w-4 h-4 text-[#B8860B] shrink-0 mt-0.5" />
                      </div>
                    </a>
                  ))}
                </div>
              </div>

              {questObj && questRoadmap && (
                <div className="bg-white border border-slate-200 rounded-2xl p-6">
                  <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                    {t('My Quest 5-Step Blueprint:', 'خارطة خطوات مهمتي:')} {questObj.title}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">{questObj.brief}</p>
                  <ol className="mt-4 space-y-3">
                    {questRoadmap.steps.map((st) => (
                      <li key={st.num} className="flex items-start gap-3 text-xs">
                        <span className="font-mono font-bold text-[#B8860B] shrink-0">0{st.num}</span>
                        <div>
                          <p className="font-semibold text-[#0F1D3A]">
                            {lang === 'ar' ? st.titleAr : st.title}
                          </p>
                          <p className="text-slate-600 mt-0.5">
                            {lang === 'ar' ? st.detailAr : st.detail}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
            </div>

            {/* Google Slides Starter Deck, Calendar Deadlines & Google Tasks Roadmap Sync */}
            <WorkspaceProductivityStudio mode="student" studentProfile={studentProfile} />
          </div>
        )}

        {/* TAB 6: ACHIEVEMENT BADGES & PRINT-READY DIGITAL CERTIFICATE */}
        {activeTab === 'awards' && (
          <div className="space-y-8">
            {/* Dynamic Achievement Badges Grid */}
            <div className="no-print bg-white border border-slate-200 rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                    {t('Competition Achievement Badges', 'أوسمة الإنجاز في المسابقة')}
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {t('Unlocked automatically from your verified progress, team collaboration, and logbook.', 'تُفتح تلقائياً بناءً على تقدمك الموثق وتعاون فريقك وسجل التأمل.')}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#B8860B] tabular-nums">
                  {badges.filter((b) => b.unlocked).length} / {badges.length} {t('Unlocked', 'مكتسب')}
                </span>
              </div>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {badges.map((badge) => {
                  const Icon = badge.icon;
                  const isCelebrating =
                    recentlyUnlockedIds.includes(badge.id) || replayingBadgeId === badge.id;

                  return (
                    <div
                      key={badge.id}
                      role={badge.unlocked ? 'button' : undefined}
                      tabIndex={badge.unlocked ? 0 : undefined}
                      onClick={() => {
                        if (badge.unlocked) triggerReplayBadge(badge.id);
                      }}
                      onKeyDown={(e) => {
                        if (badge.unlocked && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          triggerReplayBadge(badge.id);
                        }
                      }}
                      title={
                        badge.unlocked
                          ? t('Click to replay unlock shimmer', 'انقر لإعادة تأثير فتح الوسام')
                          : t('Complete this heritage milestone to unlock', 'أكمل هذه المرحلة التراثية لفتح الوسام')
                      }
                      className={`group relative overflow-hidden p-5 rounded-xl border transition-all duration-300 will-change-transform ${
                        badge.unlocked
                          ? 'bg-gradient-to-br from-[#FDFBF4] via-[#FAF6EC] to-[#F5EBD0]/75 border-[#C99A2E]/65 hover:-translate-y-1.5 hover:border-[#B8860B] hover:shadow-lg hover:shadow-[#B8860B]/15 cursor-pointer'
                          : 'bg-[#F8FAFC] border-slate-200/90 opacity-75 hover:opacity-95 hover:-translate-y-0.5 hover:border-slate-300'
                      } ${isCelebrating ? 'badge-unlock-animate ring-2 ring-[#C99A2E]/60' : ''}`}
                    >
                      {/* Golden diagonal shimmer sweep on hover & unlock */}
                      {badge.unlocked && (
                        <span
                          aria-hidden="true"
                          className="badge-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                        />
                      )}

                      <div className="relative flex items-center justify-between gap-3">
                        <div className="relative">
                          {isCelebrating && (
                            <span
                              aria-hidden="true"
                              className="badge-halo-ring pointer-events-none absolute inset-0 rounded-xl border-2 border-[#C99A2E]"
                            />
                          )}
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-transform duration-300 ${
                              badge.unlocked
                                ? 'bg-[#0F1D3A] text-[#EAD7A4] shadow-xs group-hover:scale-110 group-hover:-rotate-3'
                                : 'bg-slate-200/90 text-slate-500 group-hover:scale-105'
                            } ${isCelebrating ? 'badge-icon-celebrate' : ''}`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold transition-colors ${
                            badge.unlocked ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {badge.unlocked ? (
                            <>
                              <Sparkles className="w-3.5 h-3.5 text-[#B8860B] transition-transform duration-300 group-hover:scale-125 group-hover:rotate-12" />
                              <span>{t('Earned', 'مُكتسب')}</span>
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3 text-slate-400" />
                              <span>{t('Locked', 'مغلق')}</span>
                            </>
                          )}
                        </span>
                      </div>

                      <h3 className="relative text-sm font-bold text-[#0F1D3A] mt-3.5 group-hover:text-[#172A52]">
                        {badge.title}
                      </h3>
                      <p className="relative text-xs text-slate-600 mt-1 leading-relaxed">
                        {badge.desc}
                      </p>

                      {badge.unlocked && (
                        <p className="relative mt-3 pt-2.5 border-t border-[#C99A2E]/25 text-[10.5px] font-medium text-[#8C6508] opacity-80 group-hover:opacity-100 transition-opacity">
                          {isCelebrating
                            ? t('Heritage Badge Unlocked!', 'تم فتح وسام التراث!')
                            : t('Heritage Milestone Verified', 'تم توثيق إنجازك التراثي')}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Print-Ready Official Digital Participation Certificate */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
              <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-5 mb-6 border-b border-slate-100">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                    {t('Digital Participation Certificate Preview', 'معاينة شهادة المشاركة الرقمية')}
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {t('Print or save as PDF for your personal learning portfolio.', 'يمكنك طباعتها أو حفظها بصيغة PDF لملف إنجازك التعليمي.')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F1D3A] text-white text-xs font-semibold hover:bg-[#172A52] cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-[#EAD7A4]" />
                  <span>{t('Print / Save PDF', 'طباعة / حفظ PDF')}</span>
                </button>
              </div>

              <OfficialCertificateFrame
                superHeader={t(
                  'THE NEWTON GROUP OF SCHOOLS · DOHA, STATE OF QATAR',
                  'مجموعة مدارس نيوتن · الدوحة، دولة قطر',
                )}
                subtitle={t(
                  'THE 5TH ANNUAL COMPUTING COMPETITION · THE WITNESSES (2027)',
                  'المسابقة السنوية الخامسة للحوسبة · الشهود (2027)',
                )}
                title={t(
                  'Certificate of Official Witness Registration',
                  'شهادة مشاركة رسمية في مسابقة الشهود',
                )}
                footerItems={[
                  {
                    label: t('Witness ID Serial', 'الرقم التسلسلي للشاهد'),
                    value: studentProfile.witnessSerial,
                    mono: true,
                  },
                  {
                    label: t('Host School', 'المدرسة المستضيفة'),
                    value: t(
                      'Newton International School West Bay · Mr Mohammed Omar',
                      'مدرسة نيوتن الدولية — الخليج الغربي · أ. محمد عمر',
                    ),
                  },
                  {
                    label: t('Grand Finale Host', 'مستضيف الحفل الختامي'),
                    value: t(
                      'Newton International Academy Lusail · 29 April 2027',
                      'أكاديمية نيوتن العالمية — لوسيل · 29 أبريل 2027',
                    ),
                  },
                ]}
              >
                <p className="text-sm text-slate-600">
                  {t('This certifies that', 'تشهد اللجنة المنظمة بأن الطالب / الطالبة')}
                </p>

                <p className="font-serif text-3xl sm:text-4xl font-bold text-[#0F1D3A] mt-2 border-b-2 border-[#C99A2E]/60 inline-block pb-2 px-10">
                  {studentProfile.pupilName}
                </p>

                <p className="text-sm text-slate-700 mt-5 max-w-2xl mx-auto leading-relaxed">
                  {t(
                    `of ${campusObj?.name ?? studentProfile.campusCode} (${studentProfile.yearGroup} · ${studentProfile.keyStage}) is an officially registered Young Witness exploring "${questObj?.title ?? studentProfile.questId}" (${studentProfile.questId}) under The 5th Annual Computing Competition — The Witnesses (2027).`,
                    `من ${campusObj?.nameAr ?? studentProfile.campusCode} (${studentProfile.yearGroup} · ${studentProfile.keyStage}) مسجّل رسمياً كشاهد شاب في مهمة "${questObj?.title ?? studentProfile.questId}" (${studentProfile.questId}) ضمن المسابقة السنوية الخامسة للحوسبة — الشهود (2027).`,
                  )}
                </p>
              </OfficialCertificateFrame>
            </div>
          </div>
        )}
      </div>

      <ChangePasswordModal
        open={changePwOpen}
        onClose={() => setChangePwOpen(false)}
        accountLabel={studentProfile ? `@${studentProfile.username}` : user?.email || 'Student Account'}
      />
    </div>
  );
}
