import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  ExternalLink,
  FileCheck2,
  FileSignature,
  IdCard,
  Inbox,
  Lock,
  LogIn,
  Megaphone,
  Pin,
  Printer,
  Save,
  Search,
  Send,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  CATEGORIES,
  DEFAULT_HOST_TASKS,
  NEWTON_SCHOOLS,
  PUBLIC_STAGE_PHASE_NUMS,
  computeMasteryTier,
  getPublicTimelineStages,
  type PhaseItem,
} from '../data/competitionData';
import { useLanguage } from '../i18n/translations';
import { useAuth, type FacultyProfile } from '../contexts/AuthContext';
import { useToast } from './Toast';
import { WitnessIdCard } from './WitnessIdCard';
import { PrintableConsentDocument } from './PrintableConsentDocument';
import {
  MentionInput,
  MentionText,
  textMentionsAny,
  toMentionHandle,
  type MentionCandidate,
} from './MentionInput';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AnnouncementCategory,
  AnnouncementRecord,
  CeremonyConsentRecord,
  ChatMessageRecord,
  ModerationStatus,
  RubricScoreRecord,
  SubmissionRecord,
  TeacherThreadRecord,
  WitnessIdRecord,
  WitnessStatus,
} from '../types/portal';

type FacultyModule =
  | 'queue'
  | 'consents'
  | 'campuses'
  | 'submissions'
  | 'rubric'
  | 'tasks'
  | 'schedule'
  | 'comms'
  | 'export';

interface FacultyConsoleProps {
  phases: PhaseItem[];
  onPhasesUpdated: (nextPhases: PhaseItem[]) => void;
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function toCsv(headers: string[], rows: (string | number)[][]): string {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}

export function FacultyConsole({ phases, onPhasesUpdated }: FacultyConsoleProps) {
  const { lang, t } = useLanguage();
  const { user, authReady, isFaculty, isFacultyAdmin, facultyProfile, signingIn, signInWithGoogle } =
    useAuth();
  const { showToast } = useToast();

  const [activeMod, setActiveMod] = useState<FacultyModule>('queue');
  const [loadingData, setLoadingData] = useState(false);

  // Operational data
  const [witnessIds, setWitnessIds] = useState<WitnessIdRecord[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [scores, setScores] = useState<RubricScoreRecord[]>([]);
  const [hostTasksDone, setHostTasksDone] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(DEFAULT_HOST_TASKS.map((tItem) => [tItem.code, tItem.done])),
  );
  const [facultyRoster, setFacultyRoster] = useState<FacultyProfile[]>([]);

  // Module 1: Witness ID Approval Desk & A4 Print Studio
  const [queueCampus, setQueueCampus] = useState('ALL');
  const [queueStatus, setQueueStatus] = useState<'ALL' | WitnessStatus>('ALL');
  const [queueSearch, setQueueSearch] = useState('');
  const [selectedPrintIds, setSelectedPrintIds] = useState<Record<string, boolean>>({});
  const [inspectedWitnessId, setInspectedWitnessId] = useState<string | null>(null);
  const [reviewNoteDraft, setReviewNoteDraft] = useState('');
  const [printLayout, setPrintLayout] = useState<'duplex' | '8up'>('duplex');
  const [batchRunLabel, setBatchRunLabel] = useState('NISWB-BATCH-01');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Module 3: Moderation notes draft
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  // Module 4: 100-Mark Rubric Scorer
  const [selectedSubmissionId, setSelectedSubmissionId] = useState('');
  const [heritage, setHeritage] = useState(20);
  const [technical, setTechnical] = useState(28);
  const [designUx, setDesignUx] = useState(20);
  const [integrity, setIntegrity] = useState(12);
  const [remarks, setRemarks] = useState('');
  const [savingScore, setSavingScore] = useState(false);
  const [boardCategory, setBoardCategory] = useState<number | 'ALL'>('ALL');

  // Module 6: Editable schedule
  const [draftPhases, setDraftPhases] = useState<PhaseItem[]>(phases);
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Module 7: Faculty Roster add form & demo seeder
  const [newFacUid, setNewFacUid] = useState('');
  const [newFacEmail, setNewFacEmail] = useState('');
  const [newFacName, setNewFacName] = useState('');
  const [newFacCampus, setNewFacCampus] = useState('NISWB');
  const [newFacRole, setNewFacRole] = useState<'teacher' | 'judge' | 'admin'>('judge');
  const [seedingDemo, setSeedingDemo] = useState(false);

  // Module 8: Live News Broadcaster & Direct Student Inbox
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annTitleAr, setAnnTitleAr] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annBodyAr, setAnnBodyAr] = useState('');
  const [annCategory, setAnnCategory] = useState<AnnouncementCategory>('update');
  const [annPinned, setAnnPinned] = useState(false);
  const [publishingAnn, setPublishingAnn] = useState(false);

  const [inboxThreads, setInboxThreads] = useState<TeacherThreadRecord[]>([]);
  const [inboxFilterCampus, setInboxFilterCampus] = useState('ALL');
  const [inboxFilterStatus, setInboxFilterStatus] = useState<'ALL' | 'open' | 'resolved'>('ALL');
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [selectedThreadMessages, setSelectedThreadMessages] = useState<ChatMessageRecord[]>([]);
  const [facultyReplyText, setFacultyReplyText] = useState('');
  const [sendingFacultyReply, setSendingFacultyReply] = useState(false);

  // Module: 5th Annual Ceremony Parental Consents & Master Print Desk
  const [ceremonyConsents, setCeremonyConsents] = useState<CeremonyConsentRecord[]>([]);
  const [consentCampusFilter, setConsentCampusFilter] = useState('ALL');
  const [consentMedicalOnly, setConsentMedicalOnly] = useState(false);
  const [consentSearch, setConsentSearch] = useState('');
  const [selectedConsentId, setSelectedConsentId] = useState<string | null>(null);
  const [consentTeacherNote, setConsentTeacherNote] = useState('');
  const [consentPrintMode, setConsentPrintMode] = useState<'blank' | 'filled'>('blank');
  const [updatingConsent, setUpdatingConsent] = useState(false);

  useEffect(() => {
    setDraftPhases(phases);
  }, [phases]);

  // Live Announcements & Student Inbox listeners for Faculty
  useEffect(() => {
    if (!authReady || !user || !isFaculty) return;
    const unsubAnn = onSnapshot(
      query(collection(db, 'announcements'), limit(40)),
      (snap) => {
        const list: AnnouncementRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AnnouncementRecord, 'id'>),
        }));
        list.sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          const aSec = a.createdAt?.seconds ?? 0;
          const bSec = b.createdAt?.seconds ?? 0;
          return bSec - aSec;
        });
        setAnnouncements(list);
      },
      () => {
        // Non-fatal fallback
      },
    );

    const unsubThreads = onSnapshot(
      query(collection(db, 'teacher_threads'), limit(60)),
      (snap) => {
        const list: TeacherThreadRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TeacherThreadRecord, 'id'>),
        }));
        list.sort((a, b) => (b.updatedAt?.seconds ?? 0) - (a.updatedAt?.seconds ?? 0));
        setInboxThreads(list);
        setSelectedThreadId((prev) =>
          prev && list.some((item) => item.id === prev) ? prev : list[0]?.id ?? null,
        );
      },
      () => {
        // Non-fatal fallback
      },
    );

    const unsubConsents = onSnapshot(
      query(collection(db, 'ceremony_consents'), limit(120)),
      (snap) => {
        const list: CeremonyConsentRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CeremonyConsentRecord, 'id'>),
        }));
        setCeremonyConsents(list);
        setSelectedConsentId((prev) =>
          prev && list.some((item) => item.id === prev) ? prev : list[0]?.id ?? null,
        );
      },
      () => {
        // Non-fatal fallback
      },
    );

    return () => {
      unsubAnn();
      unsubThreads();
      unsubConsents();
    };
  }, [authReady, user, isFaculty]);

  useEffect(() => {
    if (!authReady || !user || !isFaculty || !selectedThreadId) {
      setSelectedThreadMessages([]);
      return;
    }
    const unsub = onSnapshot(
      query(
        collection(db, 'teacher_threads', selectedThreadId, 'messages'),
        orderBy('createdAt', 'asc'),
        limit(80),
      ),
      (snap) => {
        setSelectedThreadMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ChatMessageRecord, 'id'>),
          })),
        );
      },
      () => {
        // Non-fatal fallback
      },
    );
    return () => unsub();
  }, [authReady, user, isFaculty, selectedThreadId]);

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isFaculty) return;
    if (annTitle.trim().length < 3 || annBody.trim().length < 5) {
      showToast(t('Enter a headline and message body.', 'يرجى إدخال عنوان ونص الإعلان.'), 'error');
      return;
    }
    setPublishingAnn(true);
    try {
      await addDoc(collection(db, 'announcements'), {
        title: annTitle.trim().slice(0, 140),
        titleAr: annTitleAr.trim().slice(0, 140),
        body: annBody.trim().slice(0, 1200),
        bodyAr: annBodyAr.trim().slice(0, 1200),
        category: annCategory,
        pinned: annPinned,
        authorName: (facultyProfile?.displayName || user.displayName || 'Newton Faculty').slice(0, 100),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setAnnTitle('');
      setAnnTitleAr('');
      setAnnBody('');
      setAnnBodyAr('');
      setAnnPinned(false);
      showToast(t('Announcement broadcasted live to all Student Hubs.', 'تم نشر الإعلان مباشرة في جميع بوابات الطلاب.'));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Could not publish announcement.', 'تعذّر نشر الإعلان.'),
        'error',
      );
    } finally {
      setPublishingAnn(false);
    }
  };

  const handleTogglePinAnnouncement = async (item: AnnouncementRecord) => {
    try {
      await updateDoc(doc(db, 'announcements', item.id), {
        pinned: !item.pinned,
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Could not update pin state.', 'تعذّر تحديث التثبيت.'),
        'error',
      );
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'announcements', id));
      showToast(t('Announcement deleted.', 'تم حذف الإعلان.'));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Could not delete announcement.', 'تعذّر حذف الإعلان.'),
        'error',
      );
    }
  };

  const handleSendFacultyReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isFaculty || !selectedThreadId) return;
    const text = facultyReplyText.trim();
    if (!text) return;
    setSendingFacultyReply(true);
    try {
      const senderName = (facultyProfile?.displayName || user.displayName || 'Newton Faculty').slice(0, 100);
      await addDoc(collection(db, 'teacher_threads', selectedThreadId, 'messages'), {
        senderUid: user.uid,
        senderName,
        senderRole: 'faculty',
        text: text.slice(0, 1500),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'teacher_threads', selectedThreadId), {
        lastMessagePreview: text.slice(0, 180),
        status: 'open',
        updatedAt: serverTimestamp(),
      });
      setFacultyReplyText('');
      showToast(t('Reply delivered to student inbox.', 'تم إرسال الرد إلى صندوق الطالب.'));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Could not send reply.', 'تعذّر إرسال الرد.'),
        'error',
      );
    } finally {
      setSendingFacultyReply(false);
    }
  };

  const handleToggleThreadStatus = async (thread: TeacherThreadRecord) => {
    const nextStatus = thread.status === 'resolved' ? 'open' : 'resolved';
    try {
      await updateDoc(doc(db, 'teacher_threads', thread.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showToast(
        nextStatus === 'resolved'
          ? t('Thread marked as resolved.', 'تم إغلاق المحادثة.')
          : t('Thread reopened.', 'تمت إعادة فتح المحادثة.'),
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Could not update thread status.', 'تعذّر تحديث حالة المحادثة.'),
        'error',
      );
    }
  };

  const loadFacultyWorkspace = async () => {
    if (!authReady || !user || !isFaculty) return;
    setLoadingData(true);
    try {
      const [wSnap, sSnap, scSnap, tSnap, fSnap] = await Promise.all([
        getDocs(query(collection(db, 'witness_ids'), limit(150))),
        getDocs(query(collection(db, 'submissions'), limit(150))),
        getDocs(query(collection(db, 'scores'), limit(150))),
        getDocs(query(collection(db, 'host_tasks'), limit(40))),
        getDocs(query(collection(db, 'faculty'), limit(60))),
      ]);

      const wRows = wSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<WitnessIdRecord, 'id'>),
      }));
      const sRows = sSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SubmissionRecord, 'id'>),
      }));
      const scRows = scSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<RubricScoreRecord, 'id'>),
      }));

      setWitnessIds(wRows);
      setSubmissions(sRows);
      setScores(scRows);

      if (sRows.length > 0 && !selectedSubmissionId) {
        setSelectedSubmissionId(sRows[0].id);
      }

      const taskMap: Record<string, boolean> = Object.fromEntries(
        DEFAULT_HOST_TASKS.map((tItem) => [tItem.code, tItem.done]),
      );
      tSnap.docs.forEach((d) => {
        const data = d.data();
        if (typeof data.code === 'string' && typeof data.done === 'boolean') {
          taskMap[data.code] = data.done;
        }
      });
      setHostTasksDone(taskMap);

      setFacultyRoster(
        fSnap.docs.map((d) => {
          const data = d.data();
          return {
            uid: d.id,
            email: String(data.email ?? ''),
            displayName: String(data.displayName ?? ''),
            campusCode: String(data.campusCode ?? 'NISWB'),
            role: (data.role as 'admin' | 'judge' | 'teacher') ?? 'teacher',
          };
        }),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'faculty_console');
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    void loadFacultyWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid, isFaculty]);

  // Derived analytics across all 9 campuses
  const campusMetrics = useMemo(() => {
    return NEWTON_SCHOOLS.map((school) => {
      const cWitness = witnessIds.filter((w) => w.campusCode === school.code);
      const cDispatched = cWitness.filter(
        (w) => w.status === 'printed' || w.status === 'dispatched',
      ).length;
      const cSubs = submissions.filter((s) => s.campusCode === school.code);
      const cApproved = cSubs.filter((s) => s.moderationStatus === 'approved').length;
      const cScores = scores.filter((sc) => sc.campusCode === school.code);
      const avg =
        cScores.length > 0
          ? Math.round(cScores.reduce((acc, s) => acc + s.total, 0) / cScores.length)
          : null;
      return {
        school,
        witnessCount: cWitness.length,
        dispatchedCount: cDispatched,
        submissionCount: cSubs.length,
        approvedCount: cApproved,
        scoredCount: cScores.length,
        avgScore: avg,
      };
    });
  }, [witnessIds, submissions, scores]);

  const filteredQueue = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return witnessIds.filter((w) => {
      if (queueCampus !== 'ALL' && w.campusCode !== queueCampus) return false;
      if (queueStatus !== 'ALL' && w.status !== queueStatus) return false;
      if (
        q &&
        !w.pupilName.toLowerCase().includes(q) &&
        !w.serial.toLowerCase().includes(q) &&
        !w.parentName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [witnessIds, queueCampus, queueStatus, queueSearch]);

  const inspectedWitness = useMemo(() => {
    if (inspectedWitnessId) {
      const found = filteredQueue.find((w) => w.id === inspectedWitnessId) ??
        witnessIds.find((w) => w.id === inspectedWitnessId);
      if (found) return found;
    }
    return filteredQueue[0] ?? witnessIds[0] ?? null;
  }, [inspectedWitnessId, filteredQueue, witnessIds]);

  useEffect(() => {
    if (inspectedWitness) {
      setReviewNoteDraft(inspectedWitness.reviewNote ?? '');
    }
  }, [inspectedWitness?.id]);

  const selectedQueueRecords = useMemo(
    () => filteredQueue.filter((w) => selectedPrintIds[w.id]),
    [filteredQueue, selectedPrintIds],
  );

  const cardsToBatchPrint = useMemo(() => {
    if (selectedQueueRecords.length > 0) return selectedQueueRecords;
    const approvedOrPrinted = filteredQueue.filter(
      (w) => w.status === 'verified' || w.status === 'printed' || w.status === 'dispatched',
    );
    const pool = approvedOrPrinted.length > 0 ? approvedOrPrinted : filteredQueue;
    return pool.slice(0, printLayout === 'duplex' ? 4 : 8);
  }, [selectedQueueRecords, filteredQueue, printLayout]);

  const filteredLeaderboard = useMemo(() => {
    const list =
      boardCategory === 'ALL'
        ? scores
        : scores.filter((s) => s.categoryNum === boardCategory);
    return [...list].sort((a, b) => b.total - a.total);
  }, [scores, boardCategory]);

  const rubricTotal = heritage + technical + designUx + integrity;
  const rubricTier = computeMasteryTier(rubricTotal);

  const handleUpdateWitnessStatus = async (
    w: WitnessIdRecord,
    nextStatus: WitnessStatus,
    customNote?: string,
    customBatch?: string,
  ) => {
    const reviewerName = (facultyProfile?.displayName || user?.displayName || 'Newton Faculty').slice(0, 100);
    const noteClean = (customNote ?? w.reviewNote ?? '').trim().slice(0, 400);
    const batchClean = (customBatch ?? w.batchLabel ?? '').trim().slice(0, 60);

    if (nextStatus === 'revision_requested' && noteClean.length < 4) {
      showToast(
        t(
          'Enter a clear revision note explaining what the family should fix (e.g., clearer portrait photo).',
          'أدخل ملاحظة واضحة توضح لولي الأمر التعديل المطلوب (مثل رفع صورة أوضح).',
        ),
        'error',
      );
      return;
    }

    const prevRecord = w;
    setWitnessIds((prev) =>
      prev.map((item) =>
        item.id === w.id
          ? {
              ...item,
              status: nextStatus,
              reviewNote: noteClean,
              reviewedBy: reviewerName,
              batchLabel: batchClean || item.batchLabel,
            }
          : item,
      ),
    );

    try {
      const payload: Record<string, unknown> = {
        status: nextStatus,
        reviewNote: noteClean,
        reviewedBy: reviewerName,
        updatedAt: serverTimestamp(),
      };
      if (batchClean) {
        payload.batchLabel = batchClean;
      }
      await updateDoc(doc(db, 'witness_ids', w.id), payload);
      showToast(
        t(`${w.serial} updated to ${nextStatus.replace('_', ' ')}.`, `تم تحديث حالة ${w.serial} بنجاح.`),
        'success',
      );
    } catch (err) {
      setWitnessIds((prev) =>
        prev.map((item) => (item.id === w.id ? prevRecord : item)),
      );
      handleFirestoreError(err, OperationType.UPDATE, `witness_ids/${w.id}`);
    }
  };

  const handleBulkUpdateWitnessStatus = async (
    targets: WitnessIdRecord[],
    nextStatus: WitnessStatus,
    assignBatch = false,
  ) => {
    if (targets.length === 0) return;
    const reviewerName = (facultyProfile?.displayName || user?.displayName || 'Newton Faculty').slice(0, 100);
    const batchClean = assignBatch ? batchRunLabel.trim().slice(0, 60) : '';
    setBulkBusy(true);
    try {
      await Promise.all(
        targets.map((w) => {
          const payload: Record<string, unknown> = {
            status: nextStatus,
            reviewedBy: reviewerName,
            updatedAt: serverTimestamp(),
          };
          if (batchClean) payload.batchLabel = batchClean;
          return updateDoc(doc(db, 'witness_ids', w.id), payload);
        }),
      );
      const idSet = new Set(targets.map((w) => w.id));
      setWitnessIds((prev) =>
        prev.map((item) =>
          idSet.has(item.id)
            ? {
                ...item,
                status: nextStatus,
                reviewedBy: reviewerName,
                batchLabel: batchClean || item.batchLabel,
              }
            : item,
        ),
      );
      setSelectedPrintIds({});
      showToast(
        t(
          `${targets.length} Witness ID(s) marked as ${nextStatus.replace('_', ' ')}.`,
          `تم تحديث ${targets.length} بطاقة شاهد بنجاح.`,
        ),
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'witness_ids/bulk');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleModerateSubmission = async (
    sub: SubmissionRecord,
    nextStatus: ModerationStatus,
  ) => {
    const notes = (noteDrafts[sub.id] ?? sub.moderatorNotes ?? '').trim().slice(0, 600);
    setSubmissions((prev) =>
      prev.map((item) =>
        item.id === sub.id
          ? { ...item, moderationStatus: nextStatus, moderatorNotes: notes }
          : item,
      ),
    );
    try {
      await updateDoc(doc(db, 'submissions', sub.id), {
        moderationStatus: nextStatus,
        moderatorNotes: notes,
        updatedAt: serverTimestamp(),
      });
      showToast(
        t(`Submission marked as ${nextStatus.replace('_', ' ')}.`, 'تم تحديث حالة المراجعة الأولية.'),
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `submissions/${sub.id}`);
    }
  };

  const handleRecordScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isFaculty) return;
    const sub = submissions.find((s) => s.id === selectedSubmissionId);
    if (!sub) {
      showToast(t('Select a submitted project to score.', 'اختر مشروعاً لتقييمه.'), 'error');
      return;
    }

    setSavingScore(true);
    try {
      const payload = {
        submissionId: sub.id,
        witnessSerial: sub.witnessSerial,
        pupilName: sub.pupilName,
        campusCode: sub.campusCode,
        categoryNum: sub.categoryNum,
        questId: sub.questId,
        heritage,
        technical,
        designUx,
        integrity,
        total: rubricTotal,
        tier: rubricTier.label,
        remarks: remarks.trim().slice(0, 800),
        judgeUid: user.uid,
        judgeName: (facultyProfile?.displayName || user.displayName || 'Newton Judge').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'scores'), payload);
      setScores((prev) => [{ id: ref.id, ...payload }, ...prev]);
      setRemarks('');
      showToast(
        t(
          `Score recorded: ${rubricTotal}/100 (${rubricTier.label}) for ${sub.pupilName}.`,
          `تم تسجيل الدرجة ${rubricTotal}/100 للطالب ${sub.pupilName}.`,
        ),
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'scores');
    } finally {
      setSavingScore(false);
    }
  };

  const handleToggleHostTask = async (code: string, campusCode: 'NISWB' | 'NIAL', text: string) => {
    if (!user || !isFaculty) return;
    const nextDone = !hostTasksDone[code];
    setHostTasksDone((prev) => ({ ...prev, [code]: nextDone }));
    try {
      await setDoc(doc(db, 'host_tasks', code), {
        campusCode,
        code,
        text: text.slice(0, 300),
        done: nextDone,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setHostTasksDone((prev) => ({ ...prev, [code]: !nextDone }));
      handleFirestoreError(err, OperationType.WRITE, `host_tasks/${code}`);
    }
  };

  const handleSaveSchedule = async () => {
    if (!user || !isFaculty) return;
    setSavingSchedule(true);
    try {
      await setDoc(doc(db, 'config', 'schedule'), {
        phases: draftPhases.slice(0, 12),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      onPhasesUpdated(draftPhases);
      showToast(
        t('Competition timeline published to the live Home Hub and Student Hub.', 'تم حفظ الجدول الزمني وتحديث الصفحة الرئيسية وبوابة الطلاب.'),
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'config/schedule');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleAddFacultyMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isFacultyAdmin) return;
    const uid = newFacUid.trim();
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(uid) || !newFacEmail.includes('@') || newFacName.trim().length < 2) {
      showToast(
        t('Enter a valid Firebase UID, email, and display name.', 'أدخل معرف UID صحيحاً وبريداً إلكترونياً واسماً.'),
        'error',
      );
      return;
    }
    try {
      await setDoc(doc(db, 'faculty', uid), {
        uid,
        email: newFacEmail.trim().slice(0, 160),
        displayName: newFacName.trim().slice(0, 100),
        campusCode: newFacCampus,
        role: newFacRole,
        addedBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setFacultyRoster((prev) => [
        ...prev.filter((f) => f.uid !== uid),
        {
          uid,
          email: newFacEmail.trim(),
          displayName: newFacName.trim(),
          campusCode: newFacCampus,
          role: newFacRole,
        },
      ]);
      setNewFacUid('');
      setNewFacEmail('');
      setNewFacName('');
      showToast(t('Faculty colleague added to RBAC allowlist.', 'تمت إضافة عضو هيئة التدريس بنجاح.'), 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `faculty/${uid}`);
    }
  };

  const handleRemoveFaculty = async (uid: string) => {
    if (!isFacultyAdmin) return;
    try {
      await deleteDoc(doc(db, 'faculty', uid));
      setFacultyRoster((prev) => prev.filter((f) => f.uid !== uid));
      showToast(t('Faculty access revoked.', 'تم إلغاء صلاحية عضو هيئة التدريس.'), 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `faculty/${uid}`);
    }
  };

  const handleSeedSampleEntries = async () => {
    if (!user || !isFaculty) return;
    setSeedingDemo(true);
    try {
      const samples = [
        {
          serial: 'WIT-2027-NIS1042',
          pupilName: 'Al-Anoud Al-Mansoori',
          yearGroup: 'Year 5',
          keyStage: 'KS2' as const,
          campusCode: 'NISWB',
          categoryNum: 5,
          questId: 'C5-NMoQ1',
          parentName: 'Khalid Al-Mansoori',
          parentEmail: 'khalid.mansoori@example.qa',
          parentPhone: '+974 5512 4401',
          projectUrl: 'https://scratch.mit.edu/projects/demo-dhow-voyage',
          logbookSummary:
            'Observed traditional pearl diving dhows at NMoQ Gallery 4 and built an interactive wind-and-compass Scratch navigation simulator.',
        },
        {
          serial: 'WIT-2027-NIA2089',
          pupilName: 'Yousef Al-Kuwari',
          yearGroup: 'Year 8',
          keyStage: 'KS3' as const,
          campusCode: 'NIAL',
          categoryNum: 7,
          questId: 'C7-QNL1',
          parentName: 'Noora Al-Kuwari',
          parentEmail: 'noora.kuwari@example.qa',
          parentPhone: '+974 5589 1120',
          projectUrl: 'https://github.com/demo/qnl-book-finder',
          logbookSummary:
            'Researched Qatar Digital Library bilingual metadata taxonomy and implemented a fast keyword and historical-era book search prototype.',
        },
        {
          serial: 'WIT-2027-NBS3015',
          pupilName: 'Hessa Al-Sulaiti',
          yearGroup: 'Year 10',
          keyStage: 'KS4' as const,
          campusCode: 'NBSAB',
          categoryNum: 9,
          questId: 'C9-QNT2',
          parentName: 'Abdulla Al-Sulaiti',
          parentEmail: 'abdulla.sulaiti@example.qa',
          parentPhone: '+974 6621 9034',
          projectUrl: 'https://github.com/demo/qnt-cue-console',
          logbookSummary:
            'Interviewed stage lighting technicians and built a time-coded lighting and sound cue console tailored for Qatar National Theatre.',
        },
        {
          serial: 'WIT-2027-LAG4077',
          pupilName: 'Adam Hassan',
          yearGroup: 'Year 2',
          keyStage: 'KS1' as const,
          campusCode: 'NISL',
          categoryNum: 1,
          questId: 'C1-NMoQ2',
          parentName: 'Salma Hassan',
          parentEmail: 'salma.hassan@example.qa',
          parentPhone: '+974 5033 7781',
          projectUrl: 'https://drive.google.com/file/d/demo-desert-rose-badge',
          logbookSummary:
            'Sketched desert rose crystal discs with my parents at NMoQ and designed a symmetrical explorer badge in Canva.',
        },
      ];

      for (const s of samples) {
        await addDoc(collection(db, 'witness_ids'), {
          serial: s.serial,
          ownerUid: user.uid,
          pupilName: s.pupilName,
          yearGroup: s.yearGroup,
          keyStage: s.keyStage,
          campusCode: s.campusCode,
          categoryNum: s.categoryNum,
          questId: s.questId,
          parentName: s.parentName,
          parentEmail: s.parentEmail,
          parentPhone: s.parentPhone,
          photoDataUrl: '',
          consentAccepted: true,
          status: 'submitted',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await addDoc(collection(db, 'submissions'), {
          ownerUid: user.uid,
          witnessSerial: s.serial,
          pupilName: s.pupilName,
          campusCode: s.campusCode,
          keyStage: s.keyStage,
          categoryNum: s.categoryNum,
          questId: s.questId,
          standardFilename: `${s.campusCode}_${s.keyStage}_Cat${s.categoryNum}_${s.questId}_${s.pupilName.replace(/\s+/g, '_')}.pdf`,
          projectUrl: s.projectUrl,
          walkthroughUrl: '',
          logbookSummary: s.logbookSummary,
          moderationStatus: 'pending',
          moderatorNotes: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await loadFacultyWorkspace();
      showToast(
        t('Loaded 4 sample multi-campus records for evaluation.', 'تم تحميل 4 سجلات تجريبية من فروع متعددة.'),
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'witness_ids');
    } finally {
      setSeedingDemo(false);
    }
  };

  // Auth Gate for Non-Faculty Visitors
  if (!authReady) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center text-sm text-slate-500">
        {t('Checking faculty credentials...', 'جارٍ التحقق من صلاحيات الهيئة التدريسية...')}
      </div>
    );
  }

  if (!user || !isFaculty) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="w-11 h-11 rounded-lg bg-[#0F1D3A] text-[#EAD7A4] flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold tracking-wider text-[#A87B0A]">
              {t('Newton Computing Faculty & Judges', 'معلمو ومحكمو الحوسبة في مدارس نيوتن')}
            </p>
            <h1 className="font-serif text-2xl font-bold text-[#0F1D3A]">
              {t('Teacher & Judge Operations Console', 'لوحة عمليات المعلمين والمحكمين')}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {user
                ? t(
                    `Signed in as ${user.email}, which is not yet on the authorized Newton Faculty allowlist. Ask the Lead Competition Administrator (NIS-WESTBAY) to add your UID below.`,
                    `تم تسجيل الدخول بحساب ${user.email}، وهو غير مدرج حالياً في قائمة الهيئة التدريسية المعتمدة. يرجى تزويد مسؤول المسابقة برمز UID أدناه.`,
                  )
                : t(
                    'Sign in with your verified Google account to access Witness ID batch printing, 10-campus analytics, submission pre-moderation, and the 100-mark standardized rubric scorer.',
                    'سجل الدخول بحساب جوجل المعتمد للوصول إلى طباعة بطاقات الشاهد، تحليلات الفروع العشرة، المراجعة الأولية، ونظام التحكيم من 100 درجة.',
                  )}
            </p>
          </div>

          {user && (
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5 text-xs">
              <p className="text-slate-500 font-medium mb-1">
                {t('Your Account UID (share with Lead Admin):', 'معرف الحساب (لمشاركته مع مسؤول المسابقة):')}
              </p>
              <p dir="ltr" className="font-mono font-semibold text-[#0F1D3A] break-all">
                {user.uid}
              </p>
            </div>
          )}

          {!user && (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-60 cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-[#EAD7A4]" />
              <span>{t('Sign In with Google', 'تسجيل الدخول عبر جوجل')}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const pendingWitnessCount = witnessIds.filter((w) => w.status === 'submitted').length;
  const openThreadsCount = inboxThreads.filter((th) => th.status === 'open').length;
  const unverifiedConsentCount = ceremonyConsents.filter((c) => c.status !== 'teacher_verified').length;

  const filteredConsents = useMemo(() => {
    const q = consentSearch.trim().toLowerCase();
    return ceremonyConsents.filter((c) => {
      if (consentCampusFilter !== 'ALL' && c.campusCode !== consentCampusFilter) return false;
      if (consentMedicalOnly && c.medicalStatus !== 'specified') return false;
      if (
        q &&
        !c.studentName.toLowerCase().includes(q) &&
        !c.parentName.toLowerCase().includes(q) &&
        !(c.witnessSerial || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [ceremonyConsents, consentCampusFilter, consentMedicalOnly, consentSearch]);

  const activeConsent =
    filteredConsents.find((c) => c.id === selectedConsentId) ?? filteredConsents[0] ?? null;

  const handleVerifyConsent = async (record: CeremonyConsentRecord, nextStatus: 'acknowledged' | 'teacher_verified') => {
    if (!user || !isFaculty) return;
    setUpdatingConsent(true);
    try {
      const verifier = (facultyProfile?.displayName || user.displayName || 'Newton Faculty').slice(0, 100);
      await updateDoc(doc(db, 'ceremony_consents', record.id), {
        status: nextStatus,
        verifiedBy: nextStatus === 'teacher_verified' ? verifier : '',
        teacherNote: consentTeacherNote.trim().slice(0, 400),
        updatedAt: serverTimestamp(),
      });
      showToast(
        nextStatus === 'teacher_verified'
          ? t('Consent verified and ceremony seat confirmed.', 'تم التحقق من الموافقة وتأكيد مقعد الحفل.')
          : t('Consent reopened for parent updates.', 'تم إعادة فتح النموذج لتحديثات ولي الأمر.'),
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `ceremony_consents/${record.id}`);
    } finally {
      setUpdatingConsent(false);
    }
  };

  const handleTriggerConsentPrint = (printBlank: boolean) => {
    setConsentPrintMode(printBlank ? 'blank' : 'filled');
    window.setTimeout(() => {
      window.print();
    }, 90);
  };

  const handleExportConsentsCsv = () => {
    const csv = toCsv(
      [
        'Student Name',
        'Campus',
        'Year Group',
        'Witness Serial',
        'Attendance Permission',
        'Media Release',
        'Medical Status',
        'Medical Details',
        'Transport Ack',
        'Parent Name',
        'Signed Date',
        'Verification Status',
        'Verified By',
      ],
      filteredConsents.map((c) => [
        c.studentName,
        c.campusCode,
        c.yearGroup,
        c.witnessSerial || '',
        c.attendancePermission ? 'Yes' : 'No',
        c.mediaRelease ? 'Yes' : 'No',
        c.medicalStatus === 'specified' ? 'CONDITION SPECIFIED' : 'Clear',
        c.medicalDetails || '',
        c.transportationAck ? 'Yes' : 'No',
        c.parentName,
        c.signedDate,
        c.status,
        c.verifiedBy || '',
      ]),
    );
    downloadFile('Newton_5th_Annual_Ceremony_Consents_Medical_Roster.csv', csv, 'text/csv;charset=utf-8;');
    showToast(t('Ceremony consent & medical roster exported.', 'تم تصدير كشف الموافقات والملاحظات الطبية.'), 'success');
  };

  const navModules: { id: FacultyModule; label: string; icon: React.ReactNode }[] = [
    {
      id: 'queue',
      label: pendingWitnessCount > 0
        ? `${t('Witness ID Approval & Print', 'اعتماد وطباعة بطاقات الشاهد')} (${pendingWitnessCount})`
        : t('Witness ID Approval & Print', 'اعتماد وطباعة بطاقات الشاهد'),
      icon: <IdCard className="w-4 h-4" />,
    },
    {
      id: 'consents',
      label: unverifiedConsentCount > 0
        ? `${t('Ceremony Consents & Print', 'موافقات الحفل والطباعة')} (${unverifiedConsentCount})`
        : t('Ceremony Consents & Print', 'موافقات الحفل والطباعة'),
      icon: <FileSignature className="w-4 h-4" />,
    },
    { id: 'campuses', label: t('10-Campus Analytics', 'تحليلات الفروع العشرة'), icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'submissions', label: t('Submissions & Moderation', 'المشاريع والمراجعة'), icon: <FileCheck2 className="w-4 h-4" /> },
    { id: 'rubric', label: t('100-Mark Rubric Scorer', 'التحكيم (100 درجة)'), icon: <Award className="w-4 h-4" /> },
    {
      id: 'comms',
      label: openThreadsCount > 0
        ? `${t('News & Student Inbox', 'الأخبار ورسائل الطلاب')} (${openThreadsCount})`
        : t('News & Student Inbox', 'الأخبار ورسائل الطلاب'),
      icon: <Megaphone className="w-4 h-4" />,
    },
    { id: 'tasks', label: t('Host School Tasks', 'مهام المدارس المستضيفة'), icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'schedule', label: t('Competition Timeline Editor', 'محرر الجدول الزمني'), icon: <Calendar className="w-4 h-4" /> },
    { id: 'export', label: t('Export & Faculty Roster', 'التصدير وقائمة المعلمين'), icon: <Database className="w-4 h-4" /> },
  ];

  const ceremonyPhaseDate = phases.find((p) => p.num === 9)?.date;

  return (
    <div className="w-full">
      {/* Dedicated Print Sheet: Ceremony Parental Consent A4 Form (when on consents module) */}
      {activeMod === 'consents' && (
        <div className="hidden print-only">
          <PrintableConsentDocument
            blank={consentPrintMode === 'blank' || !activeConsent}
            data={
              activeConsent && consentPrintMode === 'filled'
                ? {
                    studentName: activeConsent.studentName,
                    campusCode: activeConsent.campusCode,
                    yearGroup: activeConsent.yearGroup,
                    witnessSerial: activeConsent.witnessSerial,
                    eventDate: ceremonyPhaseDate,
                    attendancePermission: activeConsent.attendancePermission,
                    mediaRelease: activeConsent.mediaRelease,
                    medicalStatus: activeConsent.medicalStatus,
                    medicalDetails: activeConsent.medicalDetails,
                    transportationAck: activeConsent.transportationAck,
                    parentName: activeConsent.parentName,
                    signatureName: activeConsent.signatureName,
                    signedDate: activeConsent.signedDate,
                    status: activeConsent.status,
                    verifiedBy: activeConsent.verifiedBy,
                    referenceId: activeConsent.id,
                  }
                : {
                    studentName: '',
                    campusCode: facultyProfile?.campusCode || 'NISWB',
                    yearGroup: '',
                    eventDate: ceremonyPhaseDate,
                    attendancePermission: false,
                    mediaRelease: false,
                    medicalStatus: null,
                    medicalDetails: '',
                    transportationAck: false,
                    parentName: '',
                    signatureName: '',
                    signedDate: '',
                  }
            }
          />
        </div>
      )}

      {/* Dedicated A4 Production Batch Print Sheet (visible ONLY when printing Witness IDs) */}
      {activeMod !== 'consents' && (
      <div className="hidden print-only p-4">
        <div className="border-b-2 border-[#0F1D3A] pb-3 mb-5 flex items-center justify-between">
          <div>
            <h1 className="font-serif text-lg font-bold text-[#0F1D3A]">
              The Newton Group — Official Witness ID Production Sheet ({printLayout === 'duplex' ? '4-Up Duplex Fold-Over' : '8-Up Front Sheet'})
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              5th Annual Computing Competition · {printLayout === 'duplex'
                ? 'Cut outer crop marks, fold along center dashed line, punch lanyard slot & laminate'
                : 'Cut along crop marks, punch lanyard slot & laminate for campus dispatch'}
            </p>
          </div>
          <div className="text-right font-mono text-xs text-[#0F1D3A] tabular-nums">
            <p className="font-bold">{batchRunLabel || 'NISWB-BATCH'}</p>
            <p className="text-slate-600">{cardsToBatchPrint.length} Card(s) · {queueCampus === 'ALL' ? 'All Campuses' : queueCampus}</p>
          </div>
        </div>

        {printLayout === 'duplex' ? (
          <div className="space-y-5">
            {cardsToBatchPrint.map((w) => (
              <div key={w.id} className="break-inside-avoid">
                <WitnessIdCard
                  serial={w.serial}
                  pupilName={w.pupilName}
                  yearGroup={w.yearGroup}
                  keyStage={w.keyStage}
                  campusCode={w.campusCode}
                  categoryNum={w.categoryNum}
                  questId={w.questId}
                  photoDataUrl={w.photoDataUrl}
                  parentName={w.parentName}
                  parentPhone={w.parentPhone}
                  status={w.status}
                  reviewedBy={w.reviewedBy || facultyProfile?.displayName || user?.displayName || 'Newton Faculty'}
                  batchLabel={batchRunLabel || w.batchLabel}
                  side="duplex"
                  showCropMarks
                  showLanyardSlot
                  compact
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-6">
            {cardsToBatchPrint.map((w) => (
              <div key={w.id} className="break-inside-avoid">
                <WitnessIdCard
                  serial={w.serial}
                  pupilName={w.pupilName}
                  yearGroup={w.yearGroup}
                  keyStage={w.keyStage}
                  campusCode={w.campusCode}
                  categoryNum={w.categoryNum}
                  questId={w.questId}
                  photoDataUrl={w.photoDataUrl}
                  parentName={w.parentName}
                  parentPhone={w.parentPhone}
                  status={w.status}
                  reviewedBy={w.reviewedBy}
                  batchLabel={batchRunLabel || w.batchLabel}
                  side="front"
                  showCropMarks
                  showLanyardSlot
                  compact
                />
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Main Interactive Operations Console */}
      <div className="no-print max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          {/* 256px Faculty Sidebar */}
          <aside className="w-full lg:w-64 shrink-0 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0F1D3A] text-white px-5 py-4 border-b border-[#C99A2E]/40">
              <p className="text-[11px] text-[#EAD7A4] font-semibold">
                {t('Authenticated Faculty', 'عضو هيئة تدريس معتمد')}
              </p>
              <p className="font-serif text-base font-bold mt-0.5 truncate">
                {facultyProfile?.displayName || user.displayName || 'Newton Faculty'}
              </p>
              <p className="text-xs text-slate-300 mt-0.5 font-mono">
                {facultyProfile?.campusCode ?? 'NISWB'} · {(facultyProfile?.role ?? 'admin').toUpperCase()}
              </p>
            </div>

            <nav className="p-2 flex flex-row lg:flex-col gap-1 overflow-x-auto">
              {navModules.map((mod) => {
                const isActive = activeMod === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => setActiveMod(mod.id)}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap text-start cursor-pointer ${
                      isActive
                        ? 'bg-[#0F1D3A] text-white'
                        : 'text-slate-600 hover:bg-[#F4F7FB] hover:text-[#0F1D3A]'
                    }`}
                  >
                    <span className={isActive ? 'text-[#EAD7A4]' : 'text-slate-400'}>
                      {mod.icon}
                    </span>
                    <span>{mod.label}</span>
                  </button>
                );
              })}
            </nav>

            {witnessIds.length === 0 && !loadingData && (
              <div className="p-3 border-t border-slate-200 bg-[#FBF6E8]">
                <button
                  type="button"
                  disabled={seedingDemo}
                  onClick={() => void handleSeedSampleEntries()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F1D3A] bg-white border border-[#C99A2E] rounded-lg hover:bg-[#F4F7FB] disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#B8860B]" />
                  <span>
                    {seedingDemo
                      ? t('Loading...', 'جارٍ التحميل...')
                      : t('Load 4 Sample Entries', 'تحميل 4 عينات تجريبية')}
                  </span>
                </button>
              </div>
            )}
          </aside>

          {/* Active Workspace Viewport */}
          <div className="flex-1 min-w-0 w-full space-y-6">
            {/* KPI Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: t('Witness IDs', 'بطاقات الشاهد'), val: witnessIds.length },
                {
                  label: t('Printed / Dispatched', 'مطبوعة / مرسلة'),
                  val: witnessIds.filter((w) => w.status === 'printed' || w.status === 'dispatched').length,
                },
                { label: t('Project Submissions', 'المشاريع المسلمة'), val: submissions.length },
                { label: t('Scored Entries', 'المشاريع المحكمة'), val: scores.length },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="bg-white border border-slate-200 rounded-xl px-4 py-3.5"
                >
                  <p className="text-xs text-slate-500">{kpi.label}</p>
                  <p className="font-mono text-2xl font-semibold text-[#0F1D3A] mt-1 tabular-nums">
                    {kpi.val}
                  </p>
                </div>
              ))}
            </div>

            {/* MODULE 1: WITNESS ID APPROVAL DESK & A4 PRODUCTION PRINT STUDIO */}
            {activeMod === 'queue' && (
              <div className="space-y-5">
                {/* Production Print Studio Bar */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      {t('Witness ID Approval Desk & Print Studio', 'مكتب اعتماد وطباعة بطاقات الشاهد')}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t(
                        'Inspect portraits and parent consent, approve or request revisions, and print A4 cut-and-laminate lanyard batches.',
                        'افحص صور الطلاب وموافقة أولياء الأمور واعتمد البطاقات أو اطلب تعديلاً، ثم اطبع دفعات A4 للتغليف والتوزيع.',
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="inline-flex items-center p-0.5 bg-[#F4F7FB] border border-slate-200 rounded-lg text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setPrintLayout('duplex')}
                        className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors ${
                          printLayout === 'duplex'
                            ? 'bg-[#0F1D3A] text-white'
                            : 'text-slate-600 hover:text-[#0F1D3A]'
                        }`}
                      >
                        {t('4-Up Fold-Over', '4 بطاقات (وجهين)')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintLayout('8up')}
                        className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors ${
                          printLayout === '8up'
                            ? 'bg-[#0F1D3A] text-white'
                            : 'text-slate-600 hover:text-[#0F1D3A]'
                        }`}
                      >
                        {t('8-Up Front', '8 بطاقات (وجه)')}
                      </button>
                    </div>

                    <input
                      type="text"
                      dir="ltr"
                      value={batchRunLabel}
                      onChange={(e) => setBatchRunLabel(e.target.value.toUpperCase())}
                      placeholder="NISWB-BATCH-01"
                      maxLength={40}
                      className="w-36 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white text-[#0F1D3A]"
                    />

                    <button
                      type="button"
                      disabled={cardsToBatchPrint.length === 0}
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                    >
                      <Printer className="w-4 h-4 text-[#EAD7A4]" />
                      <span>
                        {t(
                          `Print A4 Batch (${cardsToBatchPrint.length})`,
                          `طباعة دفعة A4 (${cardsToBatchPrint.length})`,
                        )}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={cardsToBatchPrint.length === 0 || bulkBusy}
                      onClick={() =>
                        void handleBulkUpdateWitnessStatus(cardsToBatchPrint, 'printed', true)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F1D3A] bg-[#FBF6E8] border border-[#C99A2E]/60 rounded-lg hover:bg-[#f5ecd3] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#8C6508]" />
                      <span>{t('Mark Batch Printed', 'تأكيد طباعة الدفعة')}</span>
                    </button>
                  </div>
                </div>

                {/* Status Filter Bar + Search + Bulk Actions */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F4F7FB] border border-slate-200 rounded-lg text-xs font-semibold">
                      {(
                        [
                          { id: 'ALL', label: t('All', 'الكل'), count: witnessIds.length },
                          {
                            id: 'submitted',
                            label: t('Pending', 'قيد المراجعة'),
                            count: witnessIds.filter((w) => w.status === 'submitted').length,
                          },
                          {
                            id: 'revision_requested',
                            label: t('Revision', 'تعديل'),
                            count: witnessIds.filter((w) => w.status === 'revision_requested').length,
                          },
                          {
                            id: 'verified',
                            label: t('Approved', 'معتمد'),
                            count: witnessIds.filter((w) => w.status === 'verified').length,
                          },
                          {
                            id: 'printed',
                            label: t('Printed', 'مطبوع'),
                            count: witnessIds.filter((w) => w.status === 'printed').length,
                          },
                          {
                            id: 'dispatched',
                            label: t('Dispatched', 'مرسل'),
                            count: witnessIds.filter((w) => w.status === 'dispatched').length,
                          },
                        ] as { id: 'ALL' | WitnessStatus; label: string; count: number }[]
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setQueueStatus(tab.id)}
                          className={`px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            queueStatus === tab.id
                              ? 'bg-[#0F1D3A] text-white'
                              : 'text-slate-600 hover:text-[#0F1D3A]'
                          }`}
                        >
                          {tab.label}{' '}
                          <span className="font-mono text-[11px] opacity-80 tabular-nums">
                            ({tab.count})
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={queueSearch}
                          onChange={(e) => setQueueSearch(e.target.value)}
                          placeholder={t('Search serial or pupil...', 'بحث بالرقم أو الطالب...')}
                          className="ps-8 pe-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white w-48"
                        />
                      </div>
                      <select
                        value={queueCampus}
                        onChange={(e) => setQueueCampus(e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="ALL">{t('All 10 Campuses', 'جميع الفروع العشرة')}</option>
                        {NEWTON_SCHOOLS.map((s) => (
                          <option key={s.code} value={s.code}>
                            {s.code} — {lang === 'ar' ? s.nameAr : s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {selectedQueueRecords.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <span className="font-semibold text-[#0F1D3A] tabular-nums">
                        {selectedQueueRecords.length} {t('selected for bulk action', 'بطاقة محددة')}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={bulkBusy}
                          onClick={() =>
                            void handleBulkUpdateWitnessStatus(selectedQueueRecords, 'verified')
                          }
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                        >
                          {t('Approve Selected', 'اعتماد المحدد')}
                        </button>
                        <button
                          type="button"
                          disabled={bulkBusy}
                          onClick={() =>
                            void handleBulkUpdateWitnessStatus(selectedQueueRecords, 'printed', true)
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-white font-semibold hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                        >
                          {t('Mark Printed', 'تحديد كمطبوع')}
                        </button>
                        <button
                          type="button"
                          disabled={bulkBusy}
                          onClick={() =>
                            void handleBulkUpdateWitnessStatus(selectedQueueRecords, 'dispatched')
                          }
                          className="px-3 py-1.5 rounded-lg border border-slate-300 text-[#0F1D3A] font-semibold hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                        >
                          {t('Mark Dispatched', 'تحديد كمرسل للفرع')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 2-Column Split: Queue Table (Left) + Live Card Approval Inspector (Right) */}
                {filteredQueue.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                    {t(
                      'No Witness ID applications match the selected filter.',
                      'لا توجد طلبات بطاقات شاهد مطابقة للتصفية الحالية.',
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    {/* Queue Table */}
                    <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-start border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500 bg-[#F8FAFC]">
                              <th className="py-3 px-3 text-start w-9">
                                <input
                                  type="checkbox"
                                  aria-label={t('Select all visible', 'تحديد الكل')}
                                  checked={
                                    filteredQueue.length > 0 &&
                                    filteredQueue.every((w) => selectedPrintIds[w.id])
                                  }
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setSelectedPrintIds((prev) => {
                                      const next = { ...prev };
                                      filteredQueue.forEach((w) => {
                                        next[w.id] = checked;
                                      });
                                      return next;
                                    });
                                  }}
                                  className="w-4 h-4 accent-[#0F1D3A] cursor-pointer"
                                />
                              </th>
                              <th className="py-3 px-3 font-semibold text-start">{t('Serial & Pupil', 'الرقم والطالب')}</th>
                              <th className="py-3 px-3 font-semibold text-start">{t('Campus / Quest', 'الفرع / المهمة')}</th>
                              <th className="py-3 px-3 font-semibold text-start">{t('Status', 'الحالة')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {filteredQueue.map((w) => {
                              const isSelectedRow = inspectedWitness?.id === w.id;
                              return (
                                <tr
                                  key={w.id}
                                  onClick={() => setInspectedWitnessId(w.id)}
                                  className={`cursor-pointer transition-colors ${
                                    isSelectedRow ? 'bg-[#F4F7FB]' : 'hover:bg-[#F8FAFC]'
                                  }`}
                                >
                                  <td
                                    className="py-3 px-3"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={Boolean(selectedPrintIds[w.id])}
                                      onChange={(e) =>
                                        setSelectedPrintIds((prev) => ({
                                          ...prev,
                                          [w.id]: e.target.checked,
                                        }))
                                      }
                                      className="w-4 h-4 accent-[#0F1D3A] cursor-pointer"
                                    />
                                  </td>
                                  <td className="py-3 px-3">
                                    <p className="font-semibold text-[#0F1D3A]">{w.pupilName}</p>
                                    <p className="font-mono text-[11px] text-[#8C6508] tabular-nums">
                                      {w.serial}
                                      {!w.photoDataUrl && (
                                        <span className="text-rose-600 ms-2 font-sans font-medium">
                                          · {t('No photo', 'بدون صورة')}
                                        </span>
                                      )}
                                    </p>
                                  </td>
                                  <td className="py-3 px-3">
                                    <p className="font-medium text-slate-800">
                                      {w.campusCode} · {w.keyStage} ({w.yearGroup})
                                    </p>
                                    <p className="font-mono text-[11px] text-slate-500">{w.questId}</p>
                                  </td>
                                  <td className="py-3 px-3 whitespace-nowrap">
                                    <span
                                      className={`font-semibold text-[11px] ${
                                        w.status === 'verified' || w.status === 'dispatched'
                                          ? 'text-emerald-700'
                                          : w.status === 'revision_requested'
                                            ? 'text-rose-700'
                                            : w.status === 'printed'
                                              ? 'text-[#0F1D3A]'
                                              : 'text-amber-700'
                                      }`}
                                    >
                                      {w.status === 'submitted'
                                        ? t('Pending Review', 'قيد المراجعة')
                                        : w.status === 'revision_requested'
                                          ? t('Revision Needed', 'تعديل مطلوب')
                                          : w.status === 'verified'
                                            ? t('Approved', 'معتمد')
                                            : w.status === 'printed'
                                              ? t('Printed', 'مطبوع')
                                              : t('Dispatched', 'مرسل للفرع')}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Right Live Card Approval Inspector */}
                    {inspectedWitness && (
                      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B8860B]">
                              {t('Approval Inspector', 'معاينة واعتماد البطاقة')}
                            </p>
                            <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                              {inspectedWitness.pupilName}
                            </h3>
                          </div>
                          <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                            {inspectedWitness.serial}
                          </span>
                        </div>

                        <WitnessIdCard
                          serial={inspectedWitness.serial}
                          pupilName={inspectedWitness.pupilName}
                          yearGroup={inspectedWitness.yearGroup}
                          keyStage={inspectedWitness.keyStage}
                          campusCode={inspectedWitness.campusCode}
                          categoryNum={inspectedWitness.categoryNum}
                          questId={inspectedWitness.questId}
                          photoDataUrl={inspectedWitness.photoDataUrl}
                          parentName={inspectedWitness.parentName}
                          parentPhone={inspectedWitness.parentPhone}
                          status={inspectedWitness.status}
                          reviewedBy={inspectedWitness.reviewedBy}
                          batchLabel={inspectedWitness.batchLabel}
                          interactiveFlip
                          showLanyardSlot
                          compact
                        />

                        {/* Pre-Print Verification Audit Checklist */}
                        <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5 space-y-1.5 text-xs">
                          <p className="font-semibold text-[#0F1D3A] mb-1">
                            {t('Pre-Print Verification Checklist', 'قائمة التحقق قبل الاعتماد والطباعة')}
                          </p>
                          <div className="flex items-center justify-between text-slate-700">
                            <span>{t('Portrait Photo Uploaded', 'صورة شخصية واضحة')}</span>
                            <span className={inspectedWitness.photoDataUrl ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                              {inspectedWitness.photoDataUrl ? t('Present', 'متوفرة') : t('Missing', 'غير مرفقة')}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-slate-700">
                            <span>{t('5 Safeguarding Clauses Accepted', 'موافقة بنود السلامة الخمسة')}</span>
                            <span className="text-emerald-700 font-semibold">
                              {inspectedWitness.consentAccepted ? t('Signed', 'موقّعة') : t('No', 'لا')}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-slate-700">
                            <span>{t('Emergency Guardian', 'ولي الأمر')}</span>
                            <span className="font-mono text-[11px] text-[#0F1D3A]">
                              {inspectedWitness.parentName} · {inspectedWitness.parentPhone}
                            </span>
                          </div>
                        </div>

                        {/* Review / Revision Note Input */}
                        <div>
                          <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                            {t('Faculty Approval / Revision Note', 'ملاحظة المعلم (تظهر لولي الأمر عند طلب التعديل)')}
                          </label>
                          <textarea
                            rows={2}
                            value={reviewNoteDraft}
                            onChange={(e) => setReviewNoteDraft(e.target.value)}
                            maxLength={400}
                            placeholder={t(
                              'Optional approval note, or explain required photo/detail correction...',
                              'ملاحظة اختيارية، أو وضّح لولي الأمر سبب طلب تعديل الصورة أو البيانات...',
                            )}
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                          />
                        </div>

                        {/* Explicit Approval & Print Lifecycle Buttons */}
                        <div className="grid grid-cols-2 gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateWitnessStatus(
                                inspectedWitness,
                                'verified',
                                reviewNoteDraft,
                              )
                            }
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t('Approve & Verify', 'اعتماد البطاقة')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateWitnessStatus(
                                inspectedWitness,
                                'revision_requested',
                                reviewNoteDraft,
                              )
                            }
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-300 rounded-lg hover:bg-rose-100 cursor-pointer"
                          >
                            <AlertCircle className="w-3.5 h-3.5" />
                            <span>{t('Request Revision', 'طلب تعديل')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateWitnessStatus(
                                inspectedWitness,
                                'printed',
                                reviewNoteDraft,
                                batchRunLabel,
                              )
                            }
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#EAD7A4]" />
                            <span>{t('Mark Printed', 'تمت الطباعة')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateWitnessStatus(
                                inspectedWitness,
                                'dispatched',
                                reviewNoteDraft,
                                batchRunLabel,
                              )
                            }
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F1D3A] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5 text-[#B8860B]" />
                            <span>{t('Mark Dispatched', 'أُرسلت للفرع')}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* MODULE 2: 9-CAMPUS ANALYTICS COMPARISON */}
            {activeMod === 'campuses' && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200">
                  <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                    {t('All 10 Newton Campuses — Side-by-Side Comparison', 'مقارنة أداء فروع نيوتن العشرة')}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t(
                      'Live participation, lamination dispatch, pre-moderation approval, and average rubric scores across Qatar.',
                      'متابعة فورية لعدد البطاقات والمشاريع المعتمدة ومتوسط درجات التحكيم في كل فرع.',
                    )}
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-start border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-[#F8FAFC] text-slate-500">
                        <th className="py-3 px-4 text-start font-semibold">{t('Campus', 'الفرع')}</th>
                        <th className="py-3 px-4 text-end font-semibold">{t('Witness IDs', 'بطاقات الشاهد')}</th>
                        <th className="py-3 px-4 text-end font-semibold">{t('Printed/Sent', 'مطبوعة/مرسلة')}</th>
                        <th className="py-3 px-4 text-end font-semibold">{t('Submissions', 'المشاريع')}</th>
                        <th className="py-3 px-4 text-end font-semibold">{t('Approved', 'المعتمدة')}</th>
                        <th className="py-3 px-4 text-end font-semibold">{t('Avg Score', 'متوسط الدرجة')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 tabular-nums">
                      {campusMetrics.map((row) => (
                        <tr key={row.school.code} className="hover:bg-[#F8FAFC]">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#0F1D3A]">
                              {lang === 'ar' ? row.school.nameAr : row.school.name}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">{row.school.code}</p>
                          </td>
                          <td className="py-3 px-4 text-end font-mono font-semibold text-slate-800">
                            {row.witnessCount}
                          </td>
                          <td className="py-3 px-4 text-end font-mono text-slate-700">
                            {row.dispatchedCount}
                          </td>
                          <td className="py-3 px-4 text-end font-mono font-semibold text-[#0F1D3A]">
                            {row.submissionCount}
                          </td>
                          <td className="py-3 px-4 text-end font-mono text-emerald-700">
                            {row.approvedCount}
                          </td>
                          <td className="py-3 px-4 text-end font-mono font-semibold text-[#A87B0A]">
                            {row.avgScore !== null ? `${row.avgScore}/100` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* MODULE 3: PROJECT SUBMISSIONS & PRE-MODERATION */}
            {activeMod === 'submissions' && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200">
                  <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                    {t('Student Project Submissions & Pre-Moderation', 'مشاريع الطلاب والمراجعة الأولية')}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t(
                      'Verify standard filenames, links, and 15-mark Reflection Logbook summaries prior to adjudication.',
                      'تحقق من تسمية الملفات والروابط وملخص سجل التأمل قبل إحالة المشروع للتحكيم.',
                    )}
                  </p>
                </div>

                {submissions.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    {t('No student projects submitted yet.', 'لا توجد مشاريع مسلمة حتى الآن.')}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {submissions.map((sub) => (
                      <div key={sub.id} className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-mono text-[#A87B0A] font-semibold">
                              {sub.witnessSerial} · {sub.campusCode} · Cat {sub.categoryNum} ({sub.questId})
                            </p>
                            <h3 className="text-sm font-bold text-[#0F1D3A] mt-0.5">
                              {sub.pupilName}
                            </h3>
                            <p dir="ltr" className="font-mono text-[11px] text-slate-500 break-all">
                              {sub.standardFilename}
                            </p>
                          </div>

                          <div className="flex items-center gap-3 text-xs">
                            <a
                              href={sub.projectUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-[#0F1D3A] hover:text-[#A87B0A]"
                            >
                              <span>{t('Open Deliverable', 'فتح المشروع')}</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            {sub.walkthroughUrl && (
                              <a
                                href={sub.walkthroughUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-slate-600 hover:text-[#0F1D3A]"
                              >
                                <span>{t('Walkthrough', 'فيديو الشرح')}</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-slate-600 bg-[#F8FAFC] border border-slate-200 rounded-lg p-3 leading-relaxed">
                          {sub.logbookSummary}
                        </p>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                          <input
                            type="text"
                            value={noteDrafts[sub.id] ?? sub.moderatorNotes}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({ ...prev, [sub.id]: e.target.value }))
                            }
                            placeholder={t('Moderator feedback note...', 'ملاحظة المراجع للمشروع...')}
                            className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                          />
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleModerateSubmission(sub, 'approved')}
                              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                                sub.moderationStatus === 'approved'
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'text-emerald-800 border-emerald-300 hover:bg-emerald-50'
                              }`}
                            >
                              {t('Approve', 'اعتماد')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleModerateSubmission(sub, 'revision_requested')
                              }
                              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                                sub.moderationStatus === 'revision_requested'
                                  ? 'bg-rose-700 text-white border-rose-700'
                                  : 'text-rose-800 border-rose-300 hover:bg-rose-50'
                              }`}
                            >
                              {t('Request Revision', 'طلب تعديل')}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* MODULE 4: 100-MARK STANDARDISED RUBRIC SCORER & LEADERBOARD */}
            {activeMod === 'rubric' && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Rubric Deck */}
                <form
                  onSubmit={(e) => void handleRecordScore(e)}
                  className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
                >
                  <div className="border-b border-slate-200 pb-4 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                        {t('100-Mark Rubric Scorer', 'بطاقة التحكيم القياسية (100 درجة)')}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {t('25 Heritage · 35 Technical · 25 Design/UX · 15 Integrity', '25 التراث · 35 التقنية · 25 التصميم · 15 التأمل والنزاهة')}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="font-mono text-2xl font-bold text-[#0F1D3A] tabular-nums">
                        {rubricTotal}/100
                      </p>
                      <p className="text-[11px] font-semibold text-[#A87B0A]">
                        {lang === 'ar' ? rubricTier.labelAr : rubricTier.label}
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                      {t('Select Submitted Entry to Adjudicate', 'اختر المشروع المطلوب تحكيمه')}
                    </label>
                    <select
                      value={selectedSubmissionId}
                      onChange={(e) => setSelectedSubmissionId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">{t('-- Choose a submission --', '-- اختر مشروعاً --')}</option>
                      {submissions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.pupilName} ({s.campusCode} · Cat {s.categoryNum} · {s.questId})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 4 Weighted Sliders */}
                  <div className="space-y-4">
                    {[
                      {
                        label: t('Heritage Authenticity & Field Research', 'الأصالة التراثية والبحث الميداني'),
                        val: heritage,
                        max: 25,
                        set: setHeritage,
                      },
                      {
                        label: t('Technical Craft & Execution', 'الإتقان التقني وجودة التنفيذ'),
                        val: technical,
                        max: 35,
                        set: setTechnical,
                      },
                      {
                        label: t('Design, Storytelling & User Experience', 'التصميم والسرد وتجربة المستخدم'),
                        val: designUx,
                        max: 25,
                        set: setDesignUx,
                      },
                      {
                        label: t('Reflection Logbook & Academic Integrity', 'سجل التأمل والمراجع والنزاهة الأكاديمية'),
                        val: integrity,
                        max: 15,
                        set: setIntegrity,
                      },
                    ].map((dim) => (
                      <div key={dim.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#0F1D3A]">{dim.label}</span>
                          <span className="font-mono font-semibold text-[#A87B0A] tabular-nums">
                            {dim.val} / {dim.max}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={dim.max}
                          value={dim.val}
                          onChange={(e) => dim.set(Number(e.target.value))}
                          className="w-full accent-[#0F1D3A] cursor-pointer"
                        />
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                      {t('Adjudicator Commendation & Notes', 'ملاحظات وتوصيات المحكّم')}
                    </label>
                    <textarea
                      rows={2}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder={t('Strengths, technical highlights, or cross-moderation comments...', 'نقاط القوة والتميز التقني وملاحظات المراجعة المتبادلة...')}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingScore || !selectedSubmissionId}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-40 cursor-pointer"
                  >
                    <Award className="w-4 h-4 text-[#EAD7A4]" />
                    <span>
                      {savingScore
                        ? t('Recording Score...', 'جارٍ حفظ الدرجة...')
                        : t('Record Official 100-Mark Score', 'اعتماد وحفظ درجة التحكيم')}
                    </span>
                  </button>
                </form>

                {/* Live Category Leaderboard */}
                <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                      {t('Category Leaderboard', 'لوحة الصدارة حسب الفئة')}
                    </h3>
                    <select
                      value={boardCategory}
                      onChange={(e) =>
                        setBoardCategory(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                      }
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="ALL">{t('All 9 Categories', 'جميع الفئات التسع')}</option>
                      {CATEGORIES.map((c) => (
                        <option key={c.num} value={c.num}>
                          Cat {c.num} · {c.ks} {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {filteredLeaderboard.length === 0 ? (
                    <div className="p-10 text-center text-xs text-slate-500">
                      {t(
                        'No scores recorded for this category yet.',
                        'لم تُسجل درجات تحكيم لهذه الفئة بعد.',
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {filteredLeaderboard.map((sc, idx) => (
                        <div
                          key={sc.id}
                          className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F8FAFC]"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono text-xs font-bold text-[#A87B0A] w-6 tabular-nums">
                              #{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#0F1D3A] truncate">
                                {sc.pupilName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {sc.campusCode} · Cat {sc.categoryNum} · {sc.questId}
                              </p>
                            </div>
                          </div>
                          <div className="text-end shrink-0 tabular-nums">
                            <p className="font-mono text-base font-bold text-[#0F1D3A]">
                              {sc.total}/100
                            </p>
                            <p className="font-mono text-[10px] text-slate-500">
                              {sc.heritage}/{sc.technical}/{sc.designUx}/{sc.integrity}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* MODULE 5: HOST SCHOOL OPERATIONAL CHECKLISTS */}
            {activeMod === 'tasks' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {(
                  [
                    {
                      code: 'NISWB' as const,
                      title: t('NIS-WESTBAY — Lead Curriculum & Print', 'نيوتن الخليج الغربي — القيادة والطباعة'),
                    },
                    {
                      code: 'NIAL' as const,
                      title: t('NIA-LUSAIL — Grand Finale Gala Host', 'نيوتن لوسيل — استضافة الحفل الختامي'),
                    },
                  ] as const
                ).map((host) => {
                  const list = DEFAULT_HOST_TASKS.filter((item) => item.campusCode === host.code);
                  const doneCount = list.filter((item) => hostTasksDone[item.code]).length;
                  return (
                    <div
                      key={host.code}
                      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                    >
                      <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-3">
                        <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">
                          {host.title}
                        </h2>
                        <span className="font-mono text-xs font-semibold text-[#A87B0A] tabular-nums">
                          {doneCount}/{list.length}
                        </span>
                      </div>
                      <div className="divide-y divide-slate-200">
                        {list.map((task) => {
                          const checked = Boolean(hostTasksDone[task.code]);
                          return (
                            <label
                              key={task.code}
                              className="flex items-start gap-3 p-4 hover:bg-[#F8FAFC] cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  void handleToggleHostTask(task.code, task.campusCode, task.text)
                                }
                                className="mt-1 w-4 h-4 accent-[#0F1D3A] cursor-pointer shrink-0"
                              />
                              <div className="space-y-0.5">
                                <span className="font-mono text-[11px] font-semibold text-[#A87B0A]">
                                  {task.code}
                                </span>
                                <p
                                  className={`text-xs leading-relaxed ${
                                    checked ? 'line-through text-slate-400' : 'text-slate-800'
                                  }`}
                                >
                                  {lang === 'ar' ? task.textAr : task.text}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* MODULE 6: 4-STAGE COMPETITION TIMELINE EDITOR */}
            {activeMod === 'schedule' && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider uppercase text-[#A87B0A]">
                      {t('Competition Timeline · 2027 Schedule (Jan – Apr 2027)', 'الجدول الزمني للمسابقة · 2027 (يناير – أبريل 2027)')}
                    </p>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A] mt-0.5">
                      {t('Key Dates for Students, Parents & Teachers', 'المواعيد الرئيسية للطلاب وأولياء الأمور والمعلمين')}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t(
                        'Changes publish immediately to the Home Hub, Student Hub, and Ceremony Consent Form.',
                        'تُحدّث التعديلات فوراً في الصفحة الرئيسية وبوابة الطلاب ونموذج موافقة الحفل.',
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingSchedule}
                    onClick={() => void handleSaveSchedule()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-4 h-4 text-[#EAD7A4]" />
                    <span>
                      {savingSchedule
                        ? t('Publishing...', 'جارٍ الحفظ...')
                        : t('Publish Schedule', 'حفظ ونشر الجدول')}
                    </span>
                  </button>
                </div>

                <div className="divide-y divide-slate-200">
                  {getPublicTimelineStages(draftPhases).map((stage) => {
                    const phaseIndex = draftPhases.findIndex((p) => p.num === stage.phaseNum);
                    if (phaseIndex === -1 || !PUBLIC_STAGE_PHASE_NUMS.includes(stage.phaseNum)) {
                      return null;
                    }
                    const phase = draftPhases[phaseIndex];

                    return (
                      <div
                        key={stage.step}
                        className="p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-center"
                      >
                        <div className="md:col-span-5">
                          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#A87B0A] tabular-nums">
                            {t(`Step ${stage.step}`, `المرحلة ${stage.step}`)}
                          </p>
                          <p className="text-sm font-semibold text-[#0F1D3A] mt-0.5">
                            {lang === 'ar' ? stage.nameAr : stage.name}
                          </p>
                          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                            {lang === 'ar' ? stage.descAr : stage.desc}
                          </p>
                        </div>
                        <div className="md:col-span-4">
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            {t('Displayed Date', 'التاريخ المعروض')}
                          </label>
                          <input
                            type="text"
                            value={phase.date}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftPhases((prev) =>
                                prev.map((p, i) => (i === phaseIndex ? { ...p, date: val } : p)),
                              );
                            }}
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg tabular-nums"
                          />
                        </div>
                        <div className="md:col-span-3">
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            {t('Stage Status', 'حالة المرحلة')}
                          </label>
                          <select
                            value={phase.status}
                            onChange={(e) => {
                              const status = e.target.value as PhaseItem['status'];
                              setDraftPhases((prev) =>
                                prev.map((p, i) => (i === phaseIndex ? { ...p, status } : p)),
                              );
                            }}
                            className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="completed">{t('Completed', 'مكتملة')}</option>
                            <option value="in-progress">{t('In Progress', 'جارية حالياً')}</option>
                            <option value="upcoming">{t('Upcoming', 'قادمة')}</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* MODULE 7: DATA EXPORT & FACULTY ROSTER */}
            {activeMod === 'export' && (
              <div className="space-y-6">
                {/* Export & Backup Card */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      {t('Competition Data Exports & Backups', 'تصدير ونسخ بيانات المسابقة')}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t(
                        'Download clean CSV spreadsheets or a full JSON snapshot for Newton Group archival records.',
                        'حمّل جداول CSV أو نسخة JSON احتياطية كاملة للأرشيف الإداري.',
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const csv = toCsv(
                          ['Serial', 'Pupil', 'Campus', 'KS', 'Year', 'Cat', 'Quest', 'Parent', 'Phone', 'Status'],
                          witnessIds.map((w) => [
                            w.serial,
                            w.pupilName,
                            w.campusCode,
                            w.keyStage,
                            w.yearGroup,
                            w.categoryNum,
                            w.questId,
                            w.parentName,
                            w.parentPhone,
                            w.status,
                          ]),
                        );
                        downloadFile('witness_ids_2027.csv', csv, 'text/csv;charset=utf-8');
                        showToast(t('Witness ID CSV downloaded.', 'تم تنزيل ملف بطاقات الشاهد.'), 'success');
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-[#B8860B]" />
                      <span>{t('Export Witness IDs (CSV)', 'تصدير بطاقات الشاهد (CSV)')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const csv = toCsv(
                          ['Serial', 'Pupil', 'Campus', 'Cat', 'Quest', 'Heritage/25', 'Tech/35', 'UX/25', 'Integrity/15', 'Total/100', 'Tier', 'Judge'],
                          scores.map((s) => [
                            s.witnessSerial,
                            s.pupilName,
                            s.campusCode,
                            s.categoryNum,
                            s.questId,
                            s.heritage,
                            s.technical,
                            s.designUx,
                            s.integrity,
                            s.total,
                            s.tier,
                            s.judgeName,
                          ]),
                        );
                        downloadFile('adjudication_scores_2027.csv', csv, 'text/csv;charset=utf-8');
                        showToast(t('Scores CSV downloaded.', 'تم تنزيل جدول الدرجات.'), 'success');
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-[#B8860B]" />
                      <span>{t('Export Rubric Scores (CSV)', 'تصدير درجات التحكيم (CSV)')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const snapshot = JSON.stringify(
                          {
                            exportedAt: new Date().toISOString(),
                            witnessIds: witnessIds.map(({ photoDataUrl: _p, ...rest }) => rest),
                            submissions,
                            scores,
                            phases,
                          },
                          null,
                          2,
                        );
                        downloadFile('newton_witnesses_backup.json', snapshot, 'application/json');
                        showToast(t('Full JSON backup downloaded.', 'تم تنزيل النسخة الاحتياطية الكاملة.'), 'success');
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                    >
                      <Database className="w-4 h-4 text-[#EAD7A4]" />
                      <span>{t('Full JSON Snapshot', 'نسخة JSON شاملة')}</span>
                    </button>
                  </div>
                </div>

                {/* Faculty RBAC Roster Management */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div className="flex items-center gap-2">
                    <Shield className="w-5 h-5 text-[#B8860B]" />
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                        {t('Authorized Newton Faculty & Judges Roster', 'قائمة المعلمين والمحكمين المعتمدين')}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {t(
                          'Grant or revoke access to the Faculty Console by Firebase User UID.',
                          'إضافة أو إلغاء صلاحيات الدخول للوحة المعلمين والمحكمين عبر معرف الحساب.',
                        )}
                      </p>
                    </div>
                  </div>

                  {isFacultyAdmin && (
                    <form
                      onSubmit={(e) => void handleAddFacultyMember(e)}
                      className="grid grid-cols-1 sm:grid-cols-5 gap-3 bg-[#F8FAFC] border border-slate-200 rounded-xl p-4"
                    >
                      <input
                        type="text"
                        dir="ltr"
                        value={newFacUid}
                        onChange={(e) => setNewFacUid(e.target.value)}
                        placeholder="Firebase UID"
                        className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                      />
                      <input
                        type="text"
                        value={newFacName}
                        onChange={(e) => setNewFacName(e.target.value)}
                        placeholder={t('Full Name', 'الاسم الكامل')}
                        className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                      <input
                        type="email"
                        dir="ltr"
                        value={newFacEmail}
                        onChange={(e) => setNewFacEmail(e.target.value)}
                        placeholder="teacher@newton.edu.qa"
                        className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                      <div className="flex gap-2">
                        <select
                          value={newFacCampus}
                          onChange={(e) => setNewFacCampus(e.target.value)}
                          className="w-1/2 px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          {NEWTON_SCHOOLS.map((s) => (
                            <option key={s.code} value={s.code}>
                              {s.code}
                            </option>
                          ))}
                        </select>
                        <select
                          value={newFacRole}
                          onChange={(e) =>
                            setNewFacRole(e.target.value as 'teacher' | 'judge' | 'admin')
                          }
                          className="w-1/2 px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="judge">Judge</option>
                          <option value="teacher">Teacher</option>
                          <option value="admin">Admin</option>
                        </select>
                      </div>
                      <button
                        type="submit"
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5 text-[#EAD7A4]" />
                        <span>{t('Authorize', 'اعتماد')}</span>
                      </button>
                    </form>
                  )}

                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
                    <div className="px-4 py-3 flex items-center justify-between text-xs bg-[#F8FAFC]">
                      <div>
                        <p className="font-semibold text-[#0F1D3A]">
                          Lead Competition Administrator (Bootstrapped)
                        </p>
                        <p className="text-slate-500 font-mono">mind.format2@gmail.com · NISWB · ADMIN</p>
                      </div>
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    </div>
                    {facultyRoster.map((member) => (
                      <div
                        key={member.uid}
                        className="px-4 py-3 flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#0F1D3A]">{member.displayName}</p>
                          <p className="text-slate-500 font-mono">
                            {member.email} · {member.campusCode} · {member.role.toUpperCase()}
                          </p>
                        </div>
                        {isFacultyAdmin && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveFaculty(member.uid)}
                            className="text-rose-700 hover:text-rose-900 p-1.5 cursor-pointer"
                            aria-label="Revoke faculty access"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* MODULE 8: LIVE NEWS BROADCASTER & DIRECT STUDENT MESSAGES INBOX */}
            {activeMod === 'comms' && (
              <div className="space-y-6">
                {/* Live News Broadcaster */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
                    <Megaphone className="w-5 h-5 text-[#B8860B]" />
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                        {t('Live Competition News Broadcaster', 'بث الأخبار والتحديثات المباشرة للطلاب')}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {t(
                          'Publish bilingual bulletins, workshop reminders, or deadline notices directly to every Student Hub.',
                          'انشر النشرات الثنائية اللغة ومواعيد الورش والتنبيهات لتظهر فوراً في بوابات جميع الطلاب.',
                        )}
                      </p>
                    </div>
                  </div>

                  <form onSubmit={(e) => void handlePublishAnnouncement(e)} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                          {t('English Headline *', 'العنوان بالإنجليزية *')}
                        </label>
                        <input
                          type="text"
                          value={annTitle}
                          onChange={(e) => setAnnTitle(e.target.value)}
                          maxLength={140}
                          placeholder="e.g., Phase 3 Curatorial Research Window Now Open"
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                          {t('Arabic Headline (Optional)', 'العنوان بالعربية (اختياري)')}
                        </label>
                        <input
                          type="text"
                          dir="rtl"
                          value={annTitleAr}
                          onChange={(e) => setAnnTitleAr(e.target.value)}
                          maxLength={140}
                          placeholder="مثال: انطلاق فترة البحث الميداني للمرحلة الثالثة"
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                          {t('English Message *', 'نص الإعلان بالإنجليزية *')}
                        </label>
                        <textarea
                          rows={3}
                          value={annBody}
                          onChange={(e) => setAnnBody(e.target.value)}
                          maxLength={1200}
                          placeholder="Share guidance, venue timings, or submission tips..."
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                          {t('Arabic Message (Optional)', 'نص الإعلان بالعربية (اختياري)')}
                        </label>
                        <textarea
                          rows={3}
                          dir="rtl"
                          value={annBodyAr}
                          onChange={(e) => setAnnBodyAr(e.target.value)}
                          maxLength={1200}
                          placeholder="شارك التوجيهات ومواعيد المعالم ونصائح التسليم..."
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-4">
                        <select
                          value={annCategory}
                          onChange={(e) => setAnnCategory(e.target.value as AnnouncementCategory)}
                          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="update">{t('General Update', 'تحديث عام')}</option>
                          <option value="deadline">{t('Deadline Alert', 'تنبيه موعد نهائي')}</option>
                          <option value="workshop">{t('Workshop / CPD', 'ورشة عمل')}</option>
                          <option value="gala">{t('Grand Finale Gala', 'الحفل الختامي')}</option>
                        </select>

                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={annPinned}
                            onChange={(e) => setAnnPinned(e.target.checked)}
                            className="w-4 h-4 accent-[#0F1D3A]"
                          />
                          <span>{t('Pin to top of Student News Feed', 'تثبيت في أعلى أخبار الطلاب')}</span>
                        </label>
                      </div>

                      <button
                        type="submit"
                        disabled={publishingAnn}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5 text-[#EAD7A4]" />
                        <span>
                          {publishingAnn
                            ? t('Broadcasting...', 'جارٍ النشر...')
                            : t('Publish Announcement', 'نشر الإعلان الآن')}
                        </span>
                      </button>
                    </div>
                  </form>

                  {/* Published Announcements List */}
                  {announcements.length > 0 && (
                    <div className="pt-4 border-t border-slate-200 space-y-2.5">
                      <p className="text-xs font-semibold text-slate-500">
                        {t('Published Bulletins', 'الإعلانات المنشورة')} ({announcements.length})
                      </p>
                      {announcements.map((item) => (
                        <div
                          key={item.id}
                          className="p-3.5 rounded-lg border border-slate-200 bg-[#F8FAFC] flex items-start justify-between gap-4 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0F1D3A]">
                              {item.pinned && (
                                <span className="text-[#B8860B] me-2">[PINNED]</span>
                              )}
                              {item.title}
                            </p>
                            <p className="text-slate-600 mt-0.5 line-clamp-2">{item.body}</p>
                            <p className="text-[11px] text-slate-400 mt-1">
                              {item.category.toUpperCase()} · {item.authorName}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleTogglePinAnnouncement(item)}
                              title={t('Toggle Pin', 'تبديل التثبيت')}
                              className={`p-1.5 rounded border cursor-pointer ${
                                item.pinned
                                  ? 'bg-[#0F1D3A] text-[#EAD7A4] border-[#0F1D3A]'
                                  : 'bg-white text-slate-500 border-slate-300 hover:text-[#0F1D3A]'
                              }`}
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteAnnouncement(item.id)}
                              title={t('Delete Announcement', 'حذف الإعلان')}
                              className="p-1.5 rounded border border-slate-300 bg-white text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Direct Student Messages Inbox */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Inbox className="w-5 h-5 text-[#B8860B]" />
                      <div>
                        <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                          {t('Direct Student-to-Teacher Inbox', 'صندوق رسائل الطلاب المباشرة')}
                        </h2>
                        <p className="text-xs text-slate-500">
                          {t('Respond privately to student questions and resolve completed inquiries.', 'أجب عن استفسارات الطلاب بسرية وأغلق المحادثات المكتملة.')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={inboxFilterCampus}
                        onChange={(e) => setInboxFilterCampus(e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="ALL">{t('All Campuses', 'جميع الفروع')}</option>
                        {NEWTON_SCHOOLS.map((s) => (
                          <option key={s.code} value={s.code}>
                            {s.code}
                          </option>
                        ))}
                      </select>
                      <select
                        value={inboxFilterStatus}
                        onChange={(e) =>
                          setInboxFilterStatus(e.target.value as 'ALL' | 'open' | 'resolved')
                        }
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="ALL">{t('All', 'الكل')}</option>
                        <option value="open">{t('Open', 'مفتوح')}</option>
                        <option value="resolved">{t('Resolved', 'مغلق')}</option>
                      </select>
                    </div>
                  </div>

                  {(() => {
                    const visibleThreads = inboxThreads.filter((th) => {
                      if (inboxFilterCampus !== 'ALL' && th.campusCode !== inboxFilterCampus) return false;
                      if (inboxFilterStatus !== 'ALL' && th.status !== inboxFilterStatus) return false;
                      return true;
                    });
                    const activeTh = visibleThreads.find((th) => th.id === selectedThreadId) ?? visibleThreads[0] ?? null;

                    if (visibleThreads.length === 0) {
                      return (
                        <div className="p-10 text-center text-xs text-slate-500">
                          {t('No student messages match the selected filter.', 'لا توجد رسائل طلاب مطابقة للتصفية الحالية.')}
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
                        <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-e border-slate-200 divide-y divide-slate-200 max-h-[460px] overflow-y-auto">
                          {visibleThreads.map((th) => {
                            const selected = activeTh?.id === th.id;
                            return (
                              <button
                                key={th.id}
                                type="button"
                                onClick={() => setSelectedThreadId(th.id)}
                                className={`w-full text-start p-4 transition-colors cursor-pointer ${
                                  selected ? 'bg-[#F4F7FB]' : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-bold text-[#0F1D3A] truncate">
                                    {th.studentName}
                                  </p>
                                  <span
                                    className={`text-[11px] font-semibold ${
                                      th.status === 'resolved' ? 'text-emerald-700' : 'text-[#B8860B]'
                                    }`}
                                  >
                                    {th.status === 'resolved' ? t('Resolved', 'مغلق') : t('Open', 'مفتوح')}
                                  </span>
                                </div>
                                <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                                  {th.campusCode} · {th.questId} · {th.topic}
                                </p>
                                <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                                  {th.lastMessagePreview}
                                </p>
                              </button>
                            );
                          })}
                        </div>

                        <div className="lg:col-span-7 flex flex-col max-h-[460px]">
                          {activeTh && (
                            <>
                              <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-3">
                                <div>
                                  <p className="text-sm font-bold text-[#0F1D3A]">
                                    {activeTh.studentName} — {activeTh.topic}
                                  </p>
                                  <p className="text-[11px] font-mono text-slate-500">
                                    {activeTh.campusCode} · {activeTh.questId}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleThreadStatus(activeTh)}
                                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#0F1D3A] hover:bg-slate-50 cursor-pointer"
                                >
                                  {activeTh.status === 'resolved'
                                    ? t('Reopen Thread', 'إعادة الفتح')
                                    : t('Mark Resolved', 'إغلاق المحادثة')}
                                </button>
                              </div>

                              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                                {selectedThreadMessages.map((msg) => {
                                  const isFac = msg.senderRole === 'faculty';
                                  const facultyHandles = [
                                    'Teacher',
                                    'Admin',
                                    'Judge',
                                    ...(facultyProfile?.displayName
                                      ? [
                                          toMentionHandle(facultyProfile.displayName),
                                          toMentionHandle(
                                            facultyProfile.displayName.split(' ')[0] || '',
                                          ),
                                        ]
                                      : []),
                                  ];
                                  const mentionedMe = !isFac && textMentionsAny(msg.text, facultyHandles);
                                  return (
                                    <div
                                      key={msg.id}
                                      className={`flex flex-col ${isFac ? 'items-end' : 'items-start'}`}
                                    >
                                      <p className="text-[11px] text-slate-500 mb-1 flex items-center gap-2">
                                        <span className="font-semibold text-[#0F1D3A]">
                                          {msg.senderName}
                                        </span>
                                        {mentionedMe && (
                                          <span className="px-1.5 py-0.5 rounded bg-[#FAF6EC] border border-[#C99A2E]/50 text-[10px] font-semibold text-[#8C6508]">
                                            {t('Mentioned you', 'ذكرك في الرسالة')}
                                          </span>
                                        )}
                                      </p>
                                      <div
                                        className={`max-w-[85%] px-3.5 py-2.5 rounded-xl text-xs leading-relaxed whitespace-pre-line ${
                                          isFac
                                            ? 'bg-[#0F1D3A] text-white'
                                            : mentionedMe
                                              ? 'bg-[#FAF6EC] border border-[#C99A2E]/60 text-[#0F1D3A]'
                                              : 'bg-[#F4F7FB] border border-slate-200 text-[#0F172A]'
                                        }`}
                                      >
                                        <MentionText text={msg.text} isDarkBubble={isFac} />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              <form
                                onSubmit={(e) => void handleSendFacultyReply(e)}
                                className="p-3.5 border-t border-slate-200 bg-[#F8FAFC] flex items-center gap-2.5"
                              >
                                <MentionInput
                                  value={facultyReplyText}
                                  onChange={setFacultyReplyText}
                                  candidates={((): MentionCandidate[] => [
                                    {
                                      id: `fc-stu-${activeTh.studentUid}`,
                                      handle: toMentionHandle(activeTh.studentName),
                                      label: activeTh.studentName,
                                      subtitle: `${activeTh.campusCode} · Student`,
                                      kind: 'student',
                                    },
                                    {
                                      id: `fc-quest-${activeTh.questId}`,
                                      handle: activeTh.questId,
                                      label: `Quest ${activeTh.questId}`,
                                      subtitle: activeTh.topic,
                                      kind: 'quest',
                                    },
                                    {
                                      id: 'fc-logbook',
                                      handle: 'Logbook',
                                      label: t('Reflection Logbook', 'سجل التأمل'),
                                      subtitle: '15-Mark Deliverable',
                                      kind: 'quest',
                                    },
                                    {
                                      id: 'fc-witnessid',
                                      handle: 'WitnessID',
                                      label: t('Witness ID Card', 'بطاقة الشاهد'),
                                      subtitle: 'Registration & Verification',
                                      kind: 'quest',
                                    },
                                    {
                                      id: 'fc-submission',
                                      handle: 'Submission',
                                      label: t('Project Submission', 'تسليم المشروع'),
                                      subtitle: 'Drive Upload & Moderation',
                                      kind: 'quest',
                                    },
                                    {
                                      id: 'fc-admin',
                                      handle: 'Admin',
                                      label: t('Competition Office', 'مكتب المسابقة'),
                                      subtitle: 'Newton International School West Bay',
                                      kind: 'faculty',
                                    },
                                  ])()}
                                  placeholder={t(
                                    'Write a teacher reply... Type @ to mention student or quest',
                                    'اكتب رد المعلم... اكتب @ للإشارة إلى الطالب أو المهمة',
                                  )}
                                  menuTitle={t('Mention in conversation', 'إشارة في المحادثة')}
                                  maxLength={1500}
                                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F1D3A]"
                                />
                                <button
                                  type="submit"
                                  disabled={sendingFacultyReply || !facultyReplyText.trim()}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer shrink-0"
                                >
                                  <Send className="w-3.5 h-3.5 text-[#EAD7A4]" />
                                  <span>{t('Send', 'إرسال')}</span>
                                </button>
                              </form>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* MODULE: CEREMONY PARENTAL CONSENTS & MASTER PRINT DESK */}
            {activeMod === 'consents' && (
              <div className="space-y-5">
                {/* Master Print & Roster Action Header */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      {t('5th Annual Ceremony Parental Consents & Print Desk', 'مكتب موافقات أولياء الأمور وطباعة النماذج للحفل الختامي')}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t(
                        'Review parent-acknowledged forms, verify NIA-LUSAIL seat confirmations, flag medical conditions, and print blank or completed A4 forms.',
                        'راجع نماذج الموافقة، وثبّت مقاعد الحفل في لوسيل، وتابع التنبيهات الطبية، واطبع نسخ A4 فارغة أو موقّعة.',
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTriggerConsentPrint(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                    >
                      <Printer className="w-4 h-4 text-[#EAD7A4]" />
                      <span>{t('Print Blank Master A4 Form', 'طباعة نموذج A4 فارغ للتوزيع')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportConsentsCsv}
                      disabled={filteredConsents.length === 0}
                      className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 bg-white rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t('Export Medical & Seat CSV', 'تصدير كشف المقاعد والطب CSV')}</span>
                    </button>
                    <a
                      href="/assets/aistudio/Parental_Consent_Form_9ff9aefd.pdf"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-[#0F1D3A]"
                    >
                      <span>{t('4th Annual Reference PDF', 'مرجع النسخة الرابعة')}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                {/* Filter & Search Bar */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={consentSearch}
                        onChange={(e) => setConsentSearch(e.target.value)}
                        placeholder={t('Search student, parent, or serial...', 'ابحث بالطالب أو ولي الأمر أو الرقم...')}
                        className="ps-8 pe-3 py-2 text-xs border border-slate-300 rounded-lg bg-white w-56"
                      />
                    </div>
                    <select
                      value={consentCampusFilter}
                      onChange={(e) => setConsentCampusFilter(e.target.value)}
                      className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="ALL">{t('All 10 Campuses', 'جميع الفروع العشرة')}</option>
                      {NEWTON_SCHOOLS.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.code} · {lang === 'ar' ? s.nameAr : s.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setConsentMedicalOnly((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        consentMedicalOnly
                          ? 'bg-amber-50 border-amber-500 text-amber-900'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                      <span>
                        {t('Medical Alerts Only', 'التنبيهات الطبية فقط')} (
                        {ceremonyConsents.filter((c) => c.medicalStatus === 'specified').length})
                      </span>
                    </button>
                  </div>

                  <p className="text-xs text-slate-500 tabular-nums">
                    {t('Showing', 'عرض')} <strong className="text-[#0F1D3A]">{filteredConsents.length}</strong> /{' '}
                    {ceremonyConsents.length} ·{' '}
                    <span className="text-emerald-700 font-semibold">
                      {ceremonyConsents.filter((c) => c.status === 'teacher_verified').length}{' '}
                      {t('Seats Confirmed', 'مقعد مؤكد')}
                    </span>
                  </p>
                </div>

                {/* Split Roster & Live Document Inspector */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  {/* Left Roster */}
                  <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
                    {filteredConsents.length === 0 ? (
                      <div className="p-8 text-center space-y-2">
                        <FileSignature className="w-8 h-8 text-slate-300 mx-auto" />
                        <p className="text-sm font-semibold text-[#0F1D3A]">
                          {t('No Ceremony Consents Submitted Yet', 'لا توجد موافقات مسجّلة بعد')}
                        </p>
                        <p className="text-xs text-slate-500">
                          {t(
                            'Parents can acknowledge digitally inside the Student Hub or Parent Portal, or use "Print Blank Master A4 Form" above for paper returns.',
                            'يمكن لأولياء الأمور الإقرار إلكترونياً من بوابة الطالب أو ولي الأمر، أو طباعة النموذج الفارغ أعلاه.',
                          )}
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 max-h-[680px] overflow-y-auto">
                        {filteredConsents.map((item) => {
                          const isSelected = activeConsent?.id === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setSelectedConsentId(item.id);
                                setConsentTeacherNote(item.teacherNote || '');
                              }}
                              className={`w-full text-start p-4 transition-colors cursor-pointer ${
                                isSelected ? 'bg-[#F4F7FB]' : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-sm font-bold text-[#0F1D3A] truncate">
                                  {item.studentName}
                                </p>
                                <span
                                  className={`text-[11px] font-semibold shrink-0 ${
                                    item.status === 'teacher_verified'
                                      ? 'text-emerald-700'
                                      : 'text-[#A87B0A]'
                                  }`}
                                >
                                  {item.status === 'teacher_verified'
                                    ? t('Seat Confirmed', 'تم تأكيد المقعد')
                                    : t('Acknowledged', 'بانتظار الاعتماد')}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                                {item.campusCode} · {item.yearGroup} · {t('Parent:', 'ولي الأمر:')} {item.parentName}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                                <span className={item.mediaRelease ? 'text-emerald-700' : 'text-slate-500'}>
                                  {item.mediaRelease
                                    ? t('Media: Approved', 'التصوير: موافق')
                                    : t('Media: No Release', 'التصوير: غير موافق')}
                                </span>
                                <span aria-hidden="true" className="text-slate-300">·</span>
                                {item.medicalStatus === 'specified' ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                                    <AlertTriangle className="w-3 h-3" />
                                    {t('Medical Alert Specified', 'توجد حالة طبية محددة')}
                                  </span>
                                ) : (
                                  <span className="text-slate-500">{t('Medical: Clear', 'الحالة الطبية: سليم')}</span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Right Inspector & Print Proof */}
                  <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
                    {activeConsent ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                          <div>
                            <p className="text-xs font-semibold text-[#A87B0A]">
                              {activeConsent.campusCode} · {activeConsent.yearGroup}
                              {activeConsent.witnessSerial ? ` · ${activeConsent.witnessSerial}` : ''}
                            </p>
                            <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                              {activeConsent.studentName}
                            </h3>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleTriggerConsentPrint(false)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5 text-[#B8860B]" />
                              <span>{t('Print Signed A4 Copy', 'طباعة النسخة الموقّعة')}</span>
                            </button>
                            {activeConsent.status !== 'teacher_verified' ? (
                              <button
                                type="button"
                                disabled={updatingConsent}
                                onClick={() => void handleVerifyConsent(activeConsent, 'teacher_verified')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{t('Verify & Confirm Seat', 'اعتماد وتأكيد المقعد')}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={updatingConsent}
                                onClick={() => void handleVerifyConsent(activeConsent, 'acknowledged')}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                              >
                                <span>{t('Reopen Form', 'إعادة الفتح')}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {activeConsent.medicalStatus === 'specified' && (
                          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-3">
                            <AlertTriangle className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
                            <div className="text-xs text-amber-950">
                              <p className="font-bold">
                                {t('Medical Declaration — Special Attention Required', 'إقرار طبي — يتطلب عناية خاصة')}
                              </p>
                              <p className="mt-1 leading-relaxed">{activeConsent.medicalDetails}</p>
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                            {t('Teacher / Campus Transport Note (Optional)', 'ملاحظة المعلم أو منسق المواصلات (اختياري)')}
                          </label>
                          <input
                            type="text"
                            maxLength={400}
                            value={consentTeacherNote}
                            onChange={(e) => setConsentTeacherNote(e.target.value)}
                            placeholder={t('e.g. Assigned to NISWB Bus 1; seat confirmed in Row C.', 'مثال: مخصص لحافلة الفرع رقم 1؛ تم تأكيد المقعد.')}
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          />
                        </div>

                        <div className="bg-[#F8FAFC] p-3 rounded-xl border border-slate-200">
                          <PrintableConsentDocument
                            compactPreview
                            data={{
                              studentName: activeConsent.studentName,
                              campusCode: activeConsent.campusCode,
                              yearGroup: activeConsent.yearGroup,
                              witnessSerial: activeConsent.witnessSerial,
                              eventDate: ceremonyPhaseDate,
                              attendancePermission: activeConsent.attendancePermission,
                              mediaRelease: activeConsent.mediaRelease,
                              medicalStatus: activeConsent.medicalStatus,
                              medicalDetails: activeConsent.medicalDetails,
                              transportationAck: activeConsent.transportationAck,
                              parentName: activeConsent.parentName,
                              signatureName: activeConsent.signatureName,
                              signedDate: activeConsent.signedDate,
                              status: activeConsent.status,
                              verifiedBy: activeConsent.verifiedBy,
                              referenceId: activeConsent.id,
                            }}
                          />
                        </div>
                      </>
                    ) : (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                          <h3 className="font-serif text-base font-bold text-[#0F1D3A]">
                            {t('Blank Master A4 Form Preview (Ready to Print)', 'معاينة النموذج الرسمي الفارغ (جاهز للطباعة)')}
                          </h3>
                          <button
                            type="button"
                            onClick={() => handleTriggerConsentPrint(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#EAD7A4]" />
                            <span>{t('Print Blank Sheet', 'طباعة')}</span>
                          </button>
                        </div>
                        <div className="bg-[#F8FAFC] p-3 rounded-xl border border-slate-200">
                          <PrintableConsentDocument
                            blank
                            compactPreview
                            data={{
                              studentName: '',
                              campusCode: facultyProfile?.campusCode || 'NISWB',
                              yearGroup: '',
                              eventDate: ceremonyPhaseDate,
                              attendancePermission: false,
                              mediaRelease: false,
                              medicalStatus: null,
                              medicalDetails: '',
                              transportationAck: false,
                              parentName: '',
                              signatureName: '',
                              signedDate: '',
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
