import React, { useEffect, useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  BookOpen,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCheck2,
  FileSignature,
  FileText,
  FolderOpen,
  IdCard,
  Inbox,
  KeyRound,
  Lock,
  Mail,
  Printer,
  School,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { NEWTON_SCHOOLS, OFFICIAL_RESOURCES } from '../data/competitionData';
import { useLanguage } from '../i18n/translations';
import { OFFICIAL_MICROSOFT_EMAIL, useAuth } from '../contexts/AuthContext';
import { useToast } from './Toast';
import { PrintableConsentDocument } from './PrintableConsentDocument';
import { ChangePasswordModal } from './ChangePasswordModal';
import {
  MentionInput,
  MentionText,
  textMentionsAny,
  toMentionHandle,
  type MentionCandidate,
} from './MentionInput';
import {
  OfficialHouseStyleDocument,
  isOfficialDocId,
  type OfficialDocId,
} from './OfficialDocumentsLibrary';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  CeremonyConsentRecord,
  ChatMessageRecord,
  DriveVaultConfig,
  ModerationStatus,
  PasswordResetRequestRecord,
  StudentProfileRecord,
  SubmissionRecord,
  SupplementaryResourceRecord,
  TeacherThreadRecord,
  WitnessIdRecord,
  WitnessStatus,
} from '../types/portal';

type TeacherTab = 'students' | 'approvals' | 'files' | 'conversations';

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function TeacherPanel() {
  const { lang, t } = useLanguage();
  const { user, authReady, isTeacher, isFacultyAdmin, facultyProfile } = useAuth();
  const { showToast } = useToast();

  const [selectedCampus, setSelectedCampus] = useState<string>(
    facultyProfile?.campusCode || 'NISWB',
  );
  const [activeTab, setActiveTab] = useState<TeacherTab>('students');
  const [searchTerm, setSearchTerm] = useState('');

  // School-scoped live datasets
  const [students, setStudents] = useState<StudentProfileRecord[]>([]);
  const [witnessIds, setWitnessIds] = useState<WitnessIdRecord[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [consents, setConsents] = useState<CeremonyConsentRecord[]>([]);
  const [resetRequests, setResetRequests] = useState<PasswordResetRequestRecord[]>([]);
  const [resources, setResources] = useState<SupplementaryResourceRecord[]>([]);
  const [threads, setThreads] = useState<TeacherThreadRecord[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [threadMessages, setThreadMessages] = useState<ChatMessageRecord[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [driveVault, setDriveVault] = useState<DriveVaultConfig | null>(null);
  const [printConsent, setPrintConsent] = useState<CeremonyConsentRecord | null>(null);
  const [activeDocPreview, setActiveDocPreview] = useState<OfficialDocId | null>(null);
  const [printTarget, setPrintTarget] = useState<'consent' | 'document'>('consent');
  const [changePwOpen, setChangePwOpen] = useState(false);

  useEffect(() => {
    if (!isFacultyAdmin && facultyProfile?.campusCode) {
      setSelectedCampus(facultyProfile.campusCode);
    }
  }, [facultyProfile?.campusCode, isFacultyAdmin]);

  const activeCampusCode = isFacultyAdmin
    ? selectedCampus
    : (facultyProfile?.campusCode || 'NISWB');

  const schoolObj =
    NEWTON_SCHOOLS.find((s) => s.code === activeCampusCode) ?? NEWTON_SCHOOLS[0];

  // Load school-linked datasets & resources
  useEffect(() => {
    if (!authReady || !user || !isTeacher) return;

    void getDoc(doc(db, 'config', 'drive_vault'))
      .then((snap) => {
        if (snap.exists()) setDriveVault(snap.data() as DriveVaultConfig);
      })
      .catch(() => undefined);

    const unsubs = [
      onSnapshot(
        query(
          collection(db, 'student_profiles'),
          where('campusCode', '==', activeCampusCode),
          limit(150),
        ),
        (snap) => setStudents(snap.docs.map((d) => d.data() as StudentProfileRecord)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'student_profiles'),
      ),
      onSnapshot(
        query(
          collection(db, 'witness_ids'),
          where('campusCode', '==', activeCampusCode),
          limit(150),
        ),
        (snap) =>
          setWitnessIds(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WitnessIdRecord, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, 'witness_ids'),
      ),
      onSnapshot(
        query(
          collection(db, 'submissions'),
          where('campusCode', '==', activeCampusCode),
          limit(150),
        ),
        (snap) =>
          setSubmissions(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubmissionRecord, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, 'submissions'),
      ),
      onSnapshot(
        query(
          collection(db, 'ceremony_consents'),
          where('campusCode', '==', activeCampusCode),
          limit(150),
        ),
        (snap) =>
          setConsents(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CeremonyConsentRecord, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, 'ceremony_consents'),
      ),
      onSnapshot(
        query(
          collection(db, 'teacher_threads'),
          where('campusCode', '==', activeCampusCode),
          limit(80),
        ),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TeacherThreadRecord, 'id'>),
          }));
          list.sort((a, b) => (b.updatedAt?.seconds ?? 0) - (a.updatedAt?.seconds ?? 0));
          setThreads(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'teacher_threads'),
      ),
      onSnapshot(
        query(collection(db, 'resources'), limit(80)),
        (snap) =>
          setResources(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<SupplementaryResourceRecord, 'id'>),
            })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, 'resources'),
      ),
      onSnapshot(
        query(
          collection(db, 'password_reset_requests'),
          where('accountType', '==', 'student'),
          where('campusCode', '==', activeCampusCode),
          limit(60),
        ),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PasswordResetRequestRecord, 'id'>),
          }));
          list.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
          setResetRequests(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'password_reset_requests'),
      ),
    ];

    return () => unsubs.forEach((u) => u());
  }, [authReady, user, isTeacher, activeCampusCode]);

  // Listen to messages inside the selected student conversation
  useEffect(() => {
    if (!selectedThreadId || !authReady || !user || !isTeacher) {
      setThreadMessages([]);
      return;
    }
    const unsub = onSnapshot(
      query(
        collection(db, 'teacher_threads', selectedThreadId, 'messages'),
        orderBy('createdAt', 'asc'),
        limit(100),
      ),
      (snap) =>
        setThreadMessages(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessageRecord, 'id'>) })),
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, `teacher_threads/${selectedThreadId}/messages`),
    );
    return unsub;
  }, [selectedThreadId, authReady, user, isTeacher]);

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.pupilName.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        s.questId.toLowerCase().includes(q) ||
        s.witnessSerial.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q),
    );
  }, [students, searchTerm]);

  const teacherFiles = useMemo(() => {
    const officialTeacher = OFFICIAL_RESOURCES.filter((r) => r.audience === 'TEACHER');
    const uploadedTeacher = resources
      .filter((r) => r.audience === 'TEACHER')
      .map((r) => ({
        id: r.id,
        title: r.title,
        titleAr: r.titleAr || r.title,
        desc: r.desc,
        descAr: r.descAr || r.desc,
        format: r.format,
        driveUrl: r.driveUrl,
      }));
    return [...uploadedTeacher, ...officialTeacher];
  }, [resources]);

  const publicFiles = useMemo(() => {
    const officialPublic = OFFICIAL_RESOURCES.filter((r) => r.audience !== 'TEACHER');
    const uploadedPublic = resources
      .filter((r) => r.audience !== 'TEACHER')
      .map((r) => ({
        id: r.id,
        audience: r.audience,
        title: r.title,
        titleAr: r.titleAr || r.title,
        desc: r.desc,
        descAr: r.descAr || r.desc,
        format: r.format,
        driveUrl: r.driveUrl,
      }));
    return [...uploadedPublic, ...officialPublic];
  }, [resources]);

  const selectedThread = threads.find((th) => th.id === selectedThreadId) ?? null;
  const openThreadsCount = threads.filter((th) => th.status === 'open').length;
  const pendingChecksCount =
    witnessIds.filter((w) => w.status === 'submitted').length +
    submissions.filter((s) => s.moderationStatus === 'pending').length +
    consents.filter((c) => c.status === 'acknowledged').length +
    resetRequests.filter((r) => r.status === 'pending').length;

  const schoolDriveFolder = driveVault?.campusFolders?.[activeCampusCode];

  // Teacher Actions
  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedThread || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const clean = replyText.trim().slice(0, 1500);
      await addDoc(collection(db, 'teacher_threads', selectedThread.id, 'messages'), {
        senderUid: user.uid,
        senderName: (facultyProfile?.displayName || 'School Teacher').slice(0, 100),
        senderRole: 'faculty',
        text: clean,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'teacher_threads', selectedThread.id), {
        lastMessagePreview: clean.slice(0, 200),
        updatedAt: serverTimestamp(),
      });
      setReplyText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `teacher_threads/${selectedThread.id}/messages`);
    } finally {
      setSendingReply(false);
    }
  };

  const handleToggleThreadStatus = async (thread: TeacherThreadRecord) => {
    const next = thread.status === 'open' ? 'resolved' : 'open';
    try {
      await updateDoc(doc(db, 'teacher_threads', thread.id), {
        status: next,
        updatedAt: serverTimestamp(),
      });
      showToast(
        next === 'resolved' ? 'Conversation marked as resolved.' : 'Conversation reopened.',
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `teacher_threads/${thread.id}`);
    }
  };

  const handleWitnessUpdate = async (item: WitnessIdRecord, status: WitnessStatus) => {
    try {
      await updateDoc(doc(db, 'witness_ids', item.id), {
        status,
        reviewedBy: facultyProfile?.displayName || 'School Teacher',
        updatedAt: serverTimestamp(),
      });
      showToast(`Witness ID ${item.serial} updated to ${status.replace('_', ' ')}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `witness_ids/${item.id}`);
    }
  };

  const handleSubmissionModeration = async (sub: SubmissionRecord, status: ModerationStatus) => {
    try {
      await updateDoc(doc(db, 'submissions', sub.id), {
        moderationStatus: status,
        moderatorNotes:
          status === 'approved'
            ? `Checked and approved by ${facultyProfile?.displayName || activeCampusCode} Teacher.`
            : 'Please review your project link or Reflection Workbook with your computing teacher.',
        updatedAt: serverTimestamp(),
      });
      showToast(`Project for ${sub.pupilName} marked ${status.replace('_', ' ')}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `submissions/${sub.id}`);
    }
  };

  const handleVerifyConsent = async (consent: CeremonyConsentRecord) => {
    const next = consent.status === 'teacher_verified' ? 'acknowledged' : 'teacher_verified';
    try {
      await updateDoc(doc(db, 'ceremony_consents', consent.id), {
        status: next,
        verifiedBy: next === 'teacher_verified' ? (facultyProfile?.displayName || 'School Teacher') : '',
        updatedAt: serverTimestamp(),
      });
      showToast(`Ceremony consent updated for ${consent.studentName}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `ceremony_consents/${consent.id}`);
    }
  };

  const handleToggleResetResolved = async (req: PasswordResetRequestRecord) => {
    const next = req.status === 'resolved' ? 'pending' : 'resolved';
    try {
      await updateDoc(doc(db, 'password_reset_requests', req.id), {
        status: next,
        resolvedBy: next === 'resolved' ? (facultyProfile?.displayName || 'School Teacher') : '',
        resolutionNote:
          next === 'resolved'
            ? `Assisted by ${facultyProfile?.displayName || activeCampusCode} Teacher.`
            : '',
        updatedAt: serverTimestamp(),
      });
      showToast(
        next === 'resolved'
          ? `Marked password request for ${req.fullName} as resolved.`
          : `Reopened password request for ${req.fullName}.`,
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `password_reset_requests/${req.id}`);
    }
  };

  const triggerPrintConsent = (consent: CeremonyConsentRecord | null) => {
    setPrintConsent(consent);
    setPrintTarget('consent');
    window.setTimeout(() => {
      window.print();
    }, 90);
  };

  const triggerPrintOfficialDoc = (docId: OfficialDocId) => {
    setActiveDocPreview(docId);
    setPrintTarget('document');
    window.setTimeout(() => {
      window.print();
    }, 100);
  };

  return (
    <div className="w-full">
      {/* Dedicated A4 Print Sheet (Consent Form OR Official House-Style Document) */}
      <div className="hidden print-only">
        {printTarget === 'document' && activeDocPreview ? (
          <OfficialHouseStyleDocument docId={activeDocPreview} />
        ) : (
          <PrintableConsentDocument
            blank={!printConsent}
            data={
              printConsent
                ? {
                    studentName: printConsent.studentName,
                    campusCode: printConsent.campusCode,
                    yearGroup: printConsent.yearGroup,
                    witnessSerial: printConsent.witnessSerial,
                    eventDate: printConsent.eventDate,
                    attendancePermission: printConsent.attendancePermission,
                    mediaRelease: printConsent.mediaRelease,
                    medicalStatus: printConsent.medicalStatus,
                    medicalDetails: printConsent.medicalDetails,
                    transportationAck: printConsent.transportationAck,
                    parentName: printConsent.parentName,
                    signatureName: printConsent.signatureName,
                    signedDate: printConsent.signedDate,
                  }
                : {
                    studentName: '',
                    campusCode: activeCampusCode,
                    yearGroup: '',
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
        )}
      </div>

      <div className="no-print max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* School-Linked Teacher Header */}
        <div className="border-b border-slate-200 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-[#A87B0A]">
              <School className="w-4 h-4" />
              <span>
                {t('School Teachers Panel', 'لوحة معلمي المدرسة')} · {schoolObj.code}
              </span>
            </p>
            <h1 className="font-serif text-3xl font-bold text-[#0F1D3A] mt-1">
              {lang === 'ar' ? schoolObj.nameAr : schoolObj.name}
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Welcome, {facultyProfile?.displayName || 'Computing Teacher'}. Everything here is filtered strictly for your school&apos;s students, approvals, files, and messages.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isFacultyAdmin && (
              <select
                value={selectedCampus}
                onChange={(e) => {
                  setSelectedCampus(e.target.value);
                  setSelectedThreadId(null);
                }}
                className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                aria-label="Preview school campus"
              >
                {NEWTON_SCHOOLS.map((s) => (
                  <option key={s.code} value={s.code}>
                    Preview School: {s.name}
                  </option>
                ))}
              </select>
            )}

            {schoolDriveFolder && (
              <a
                href={schoolDriveFolder.folderUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB]"
              >
                <FolderOpen className="w-4 h-4 text-[#A87B0A]" />
                <span>My School Google Drive Folder</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            <button
              type="button"
              onClick={() => setChangePwOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#A87B0A]" />
              <span>Change Password</span>
            </button>

            <button
              type="button"
              onClick={() => triggerPrintConsent(null)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#EAD7A4]" />
              <span>Print Blank A4 Consent Form</span>
            </button>
          </div>
        </div>

        {/* School KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Registered Students ({schoolObj.code})</p>
            <p className="font-mono text-2xl font-bold text-[#0F1D3A] mt-1 tabular-nums">
              {students.length}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Awaiting School Check</p>
            <p className="font-mono text-2xl font-bold text-[#A87B0A] mt-1 tabular-nums">
              {pendingChecksCount}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Submitted Projects</p>
            <p className="font-mono text-2xl font-bold text-[#0F1D3A] mt-1 tabular-nums">
              {submissions.length}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Open Student Conversations</p>
            <p className="font-mono text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
              {openThreadsCount}
            </p>
          </div>
        </div>

        {/* Clean 4-Tab Bar */}
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#F4F7FB] border border-slate-200 rounded-xl w-fit max-w-full">
          {(
            [
              { id: 'students', label: `My School's Students (${students.length})`, icon: <Users className="w-4 h-4" /> },
              {
                id: 'approvals',
                label: `School Checks & Consents (${pendingChecksCount})`,
                icon: <CheckCircle2 className="w-4 h-4" />,
              },
              {
                id: 'files',
                label: `Teacher & Public Files (${teacherFiles.length + publicFiles.length})`,
                icon: <BookOpen className="w-4 h-4" />,
              },
              {
                id: 'conversations',
                label: `Student Conversations (${openThreadsCount})`,
                icon: <Inbox className="w-4 h-4" />,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#0F1D3A] text-white'
                  : 'text-slate-600 hover:text-[#0F1D3A]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: REGISTERED STUDENTS AT THIS SCHOOL */}
        {activeTab === 'students' && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={`Search students at ${schoolObj.name}...`}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <p className="text-xs text-slate-500">
                Need help? Email the Competition Office at{' '}
                <a
                  href={`mailto:${OFFICIAL_MICROSOFT_EMAIL}`}
                  className="font-semibold text-[#0F1D3A] underline"
                >
                  {OFFICIAL_MICROSOFT_EMAIL}
                </a>
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
              {filteredStudents.map((stu) => {
                const progress = (stu.milestones || []).filter(Boolean).length;
                const stuSub = submissions.find((s) => s.ownerUid === stu.uid);
                return (
                  <div
                    key={stu.uid}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {stu.photoDataUrl ? (
                        <img
                          src={stu.photoDataUrl}
                          alt={stu.pupilName}
                          className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-[#F4F7FB] text-[#0F1D3A] font-serif font-bold flex items-center justify-center shrink-0">
                          {stu.pupilName.charAt(0)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F1D3A]">
                          {stu.pupilName}{' '}
                          <span className="font-mono text-xs text-slate-500">@{stu.username}</span>
                        </p>
                        <p className="text-xs text-slate-600">
                          {stu.yearGroup} ({stu.keyStage}) · Cat {stu.categoryNum} · {stu.questId} ·{' '}
                          <span className="font-mono">{stu.witnessSerial}</span>
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Parent: {stu.parentName} ({stu.parentEmail} · {stu.parentPhone})
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0 text-xs">
                      <span className="font-mono font-semibold text-[#0F1D3A] tabular-nums">
                        Milestones: {progress}/5
                      </span>
                      <span
                        className={`font-semibold ${
                          stuSub ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {stuSub ? `Project: ${stuSub.moderationStatus}` : 'No project uploaded yet'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(stu.parentEmail);
                          showToast(`Copied ${stu.parentName}'s email.`, 'success');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-[#A87B0A]" />
                        <span>Parent Email</span>
                      </button>
                      <a
                        href={`mailto:${encodeURIComponent(stu.parentEmail)}?subject=${encodeURIComponent(`The Witnesses 2027 — Update for ${stu.pupilName}`)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        <Mail className="w-3.5 h-3.5 text-[#A87B0A]" />
                        <span>Email</span>
                      </a>
                    </div>
                  </div>
                );
              })}
              {filteredStudents.length === 0 && (
                <p className="p-8 text-center text-sm text-slate-500">
                  No students registered for {schoolObj.name} yet.
                </p>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: SCHOOL CHECKS (WITNESS IDs, SUBMISSIONS, CEREMONY CONSENTS) */}
        {activeTab === 'approvals' && (
          <div className="space-y-6">
            {/* School Submissions Moderation */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 bg-[#F8FAFC] border-b border-slate-200 flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-[#A87B0A]" />
                <h2 className="text-sm font-bold text-[#0F1D3A]">
                  School Project Pre-Checks ({submissions.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-200">
                {submissions.map((sub) => (
                  <div key={sub.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#0F1D3A]">
                        {sub.projectTitle || sub.standardFilename}{' '}
                        <span className="font-mono text-xs text-[#A87B0A]">· {sub.pupilName}</span>
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Cat {sub.categoryNum} · {sub.questId} · Status: <strong>{sub.moderationStatus}</strong>
                      </p>
                      {isSafeHttpUrl(sub.projectUrl) && (
                        <a
                          href={sub.projectUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F1D3A] hover:text-[#A87B0A] underline mt-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Open Project Link</span>
                        </a>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSubmissionModeration(sub, 'approved')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                          sub.moderationStatus === 'approved'
                            ? 'bg-emerald-700 text-white'
                            : 'border border-emerald-700 text-emerald-800 hover:bg-emerald-50'
                        }`}
                      >
                        Approve for Judging
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSubmissionModeration(sub, 'revision_requested')}
                        className="px-3 py-1.5 text-xs font-semibold border border-amber-700 text-amber-800 rounded-lg hover:bg-amber-50 cursor-pointer"
                      >
                        Request Changes
                      </button>
                    </div>
                  </div>
                ))}
                {submissions.length === 0 && (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No project submissions from {schoolObj.name} yet.
                  </p>
                )}
              </div>
            </div>

            {/* School Witness IDs */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 bg-[#F8FAFC] border-b border-slate-200 flex items-center gap-2">
                <IdCard className="w-4 h-4 text-[#A87B0A]" />
                <h2 className="text-sm font-bold text-[#0F1D3A]">
                  Witness ID Applications ({witnessIds.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-200">
                {witnessIds.map((w) => (
                  <div key={w.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#0F1D3A]">
                        {w.pupilName} <span className="font-mono text-xs text-[#A87B0A]">· {w.serial}</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {w.yearGroup} · {w.questId} · Parent: {w.parentName}
                      </p>
                    </div>
                    <select
                      value={w.status}
                      onChange={(e) => void handleWitnessUpdate(w, e.target.value as WitnessStatus)}
                      className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="submitted">Awaiting Check</option>
                      <option value="verified">Approved / Verified</option>
                      <option value="revision_requested">Changes Needed</option>
                      <option value="printed">Printed</option>
                      <option value="dispatched">Dispatched</option>
                    </select>
                  </div>
                ))}
                {witnessIds.length === 0 && (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No Witness ID applications from {schoolObj.name} yet.
                  </p>
                )}
              </div>
            </div>

            {/* School Ceremony Parental Consents */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 bg-[#F8FAFC] border-b border-slate-200 flex items-center gap-2">
                <FileSignature className="w-4 h-4 text-[#A87B0A]" />
                <h2 className="text-sm font-bold text-[#0F1D3A]">
                  Ceremony Parental Consent Forms ({consents.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-200">
                {consents.map((c) => (
                  <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#0F1D3A]">
                        {c.studentName} <span className="text-xs text-slate-500">· {c.yearGroup}</span>
                      </p>
                      <p className="text-xs text-slate-600">
                        Parent: {c.parentName} · Signed {c.signedDate} · Medical:{' '}
                        <span className={c.medicalStatus === 'specified' ? 'font-semibold text-red-700' : 'text-emerald-700'}>
                          {c.medicalStatus === 'specified' ? c.medicalDetails : 'Clear'}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleVerifyConsent(c)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                          c.status === 'teacher_verified'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-[#0F1D3A] text-white hover:bg-[#172A52]'
                        }`}
                      >
                        {c.status === 'teacher_verified' ? 'Verified' : 'Verify Consent'}
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerPrintConsent(c)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print A4</span>
                      </button>
                    </div>
                  </div>
                ))}
                {consents.length === 0 && (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No ceremony consents signed for {schoolObj.name} yet.
                  </p>
                )}
              </div>
            </div>

            {/* School Student Password Recovery Requests */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#A87B0A]" />
                  <h2 className="text-sm font-bold text-[#0F1D3A]">
                    Student Password Recovery Requests ({resetRequests.length})
                  </h2>
                </div>
                <span className="text-[11px] text-slate-500">
                  {resetRequests.filter((r) => r.status === 'pending').length} awaiting follow-up
                </span>
              </div>
              <div className="divide-y divide-slate-200">
                {resetRequests.map((req) => (
                  <div key={req.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F1D3A]">
                        {req.fullName}{' '}
                        <span className="font-mono text-xs text-[#A87B0A]">· @{req.identifier}</span>
                      </p>
                      <p className="text-xs text-slate-600">
                        Parent Email: <span className="font-mono">{req.contactEmail}</span> · Status:{' '}
                        <strong className={req.status === 'resolved' ? 'text-emerald-700' : 'text-amber-700'}>
                          {req.status === 'resolved' ? 'Resolved' : 'Pending'}
                        </strong>
                      </p>
                      {req.note && <p className="text-xs text-slate-500 mt-0.5">{req.note}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`mailto:${encodeURIComponent(req.contactEmail)}?cc=${encodeURIComponent(OFFICIAL_MICROSOFT_EMAIL)}&subject=${encodeURIComponent(`Password Recovery Help — ${req.fullName} (${schoolObj.name})`)}&body=${encodeURIComponent(`Dear Parent / Guardian,\n\nWe received your password recovery request for ${req.fullName} (username: ${req.identifier}) at ${schoolObj.name}.\n\nI have copied our Competition Office (${OFFICIAL_MICROSOFT_EMAIL}) so we can confirm your child's login details and get them back into their Student Hub right away.\n\nKind regards,\n${facultyProfile?.displayName || 'Computing Teacher'}\n${schoolObj.name}`)}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        <Mail className="w-3.5 h-3.5 text-[#A87B0A]" />
                        <span>Email Parent</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleToggleResetResolved(req)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                          req.status === 'resolved'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-[#0F1D3A] text-white hover:bg-[#172A52]'
                        }`}
                      >
                        {req.status === 'resolved' ? 'Resolved' : 'Mark Resolved'}
                      </button>
                    </div>
                  </div>
                ))}
                {resetRequests.length === 0 && (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No student password recovery requests for {schoolObj.name}.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: TEACHER-ONLY FILES & PUBLIC STUDENT FILES */}
        {activeTab === 'files' && (
          <div className="space-y-6">
            {/* Teacher-Only Files (Uploaded by Admin + Official Teacher Handbooks) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                    Teacher Packs &amp; Restricted Handbooks
                  </h2>
                  <p className="text-xs text-slate-500">
                    Files uploaded by the Competition Admin exclusively for Newton computing teachers.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#A87B0A]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Teachers Only</span>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {teacherFiles.map((f) => (
                  <div
                    key={f.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <p className="text-[11px] font-semibold text-[#A87B0A]">{f.format}</p>
                      <h3 className="font-serif text-base font-bold text-[#0F1D3A] mt-1">
                        {lang === 'ar' ? f.titleAr : f.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {lang === 'ar' ? f.descAr : f.desc}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {isOfficialDocId(f.id) && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDocPreview(f.id as OfficialDocId);
                            setPrintTarget('document');
                          }}
                          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#EAD7A4]" />
                          <span>Open &amp; Print</span>
                        </button>
                      )}
                      {isSafeHttpUrl(f.driveUrl) && (
                        <a
                          href={f.driveUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] w-fit transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#A87B0A]" />
                          <span>Open Drive File</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Public Files (Student & Parent Guides) */}
            <div className="space-y-3 pt-4 border-t border-slate-200">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                  Public Student &amp; Parent Files
                </h2>
                <p className="text-xs text-slate-500">
                  Shared competition guides, workbooks, and files you can distribute to your students and families.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {publicFiles.map((f) => (
                  <div
                    key={f.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {f.audience} · {f.format}
                      </p>
                      <h3 className="font-serif text-base font-bold text-[#0F1D3A] mt-1">
                        {lang === 'ar' ? f.titleAr : f.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {lang === 'ar' ? f.descAr : f.desc}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {isOfficialDocId(f.id) && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDocPreview(f.id as OfficialDocId);
                            setPrintTarget('document');
                          }}
                          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#EAD7A4]" />
                          <span>Open &amp; Print</span>
                        </button>
                      )}
                      {isSafeHttpUrl(f.driveUrl) && (
                        <a
                          href={f.driveUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] w-fit transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#A87B0A]" />
                          <span>Open Drive File</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: DIRECT CONVERSATIONS WITH MY SCHOOL'S STUDENTS */}
        {activeTab === 'conversations' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Thread List */}
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
              <div className="p-4 bg-[#F8FAFC]">
                <h2 className="text-sm font-bold text-[#0F1D3A]">
                  {schoolObj.name} Student Inbox ({threads.length})
                </h2>
              </div>
              {threads.map((th) => {
                const active = th.id === selectedThreadId;
                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setSelectedThreadId(th.id)}
                    className={`w-full text-start p-4 transition-colors cursor-pointer ${
                      active ? 'bg-[#0F1D3A] text-white' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">{th.studentName}</span>
                      <span
                        className={`text-[10px] font-semibold uppercase ${
                          active
                            ? 'text-[#EAD7A4]'
                            : th.status === 'open'
                              ? 'text-[#A87B0A]'
                              : 'text-emerald-700'
                        }`}
                      >
                        {th.status}
                      </span>
                    </div>
                    <p
                      className={`text-xs font-medium mt-0.5 truncate ${
                        active ? 'text-slate-200' : 'text-[#0F1D3A]'
                      }`}
                    >
                      {th.topic} · {th.questId}
                    </p>
                    <p
                      className={`text-[11px] mt-1 truncate ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {th.lastMessagePreview || 'No messages yet'}
                    </p>
                  </button>
                );
              })}
              {threads.length === 0 && (
                <p className="p-6 text-center text-xs text-slate-500">
                  No student messages from {schoolObj.name} yet.
                </p>
              )}
            </div>

            {/* Conversation Pane */}
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col min-h-[420px]">
              {selectedThread ? (
                <>
                  <div className="p-4 border-b border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F1D3A]">
                        {selectedThread.studentName} — {selectedThread.topic}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {selectedThread.campusCode} · Quest {selectedThread.questId}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleThreadStatus(selectedThread)}
                      className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50 cursor-pointer"
                    >
                      {selectedThread.status === 'open' ? 'Mark Resolved' : 'Reopen Conversation'}
                    </button>
                  </div>

                  <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[380px]">
                    {threadMessages.map((msg) => {
                      const isMe = msg.senderRole === 'faculty';
                      const facultyHandles = [
                        'Teacher',
                        'Faculty',
                        ...(facultyProfile?.displayName
                          ? [
                              toMentionHandle(facultyProfile.displayName),
                              toMentionHandle(facultyProfile.displayName.split(' ')[0] || ''),
                            ]
                          : []),
                      ];
                      const mentionedMe = !isMe && textMentionsAny(msg.text, facultyHandles);
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[80%] rounded-xl px-4 py-2.5 text-xs leading-relaxed ${
                              isMe
                                ? 'bg-[#0F1D3A] text-white'
                                : mentionedMe
                                  ? 'bg-[#FAF6EC] text-[#0F1D3A] border border-[#C99A2E]/60'
                                  : 'bg-[#F4F7FB] text-slate-800 border border-slate-200'
                            }`}
                          >
                            <div className="flex items-center gap-2 mb-1">
                              <p className="font-semibold text-[11px] opacity-80">
                                {msg.senderName}
                              </p>
                              {mentionedMe && (
                                <span className="px-1.5 py-0.5 rounded bg-white/90 border border-[#C99A2E]/50 text-[10px] font-semibold text-[#8C6508]">
                                  Mentioned you
                                </span>
                              )}
                            </div>
                            <p className="whitespace-pre-wrap">
                              <MentionText text={msg.text} isDarkBubble={isMe} />
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <form
                    onSubmit={(e) => void handleSendReply(e)}
                    className="p-3 border-t border-slate-200 flex items-center gap-2"
                  >
                    <MentionInput
                      value={replyText}
                      onChange={setReplyText}
                      candidates={(() => {
                        const list: MentionCandidate[] = [
                          {
                            id: `active-stu-${selectedThread.studentUid}`,
                            handle: toMentionHandle(selectedThread.studentName),
                            label: selectedThread.studentName,
                            subtitle: `Student · ${selectedThread.campusCode}`,
                            kind: 'student',
                          },
                          {
                            id: `quest-${selectedThread.questId}`,
                            handle: selectedThread.questId,
                            label: `Quest ${selectedThread.questId}`,
                            subtitle: 'Active Quest Reference',
                            kind: 'quest',
                          },
                          {
                            id: 'ref-logbook',
                            handle: 'Logbook',
                            label: 'Reflection Logbook (15 Marks)',
                            subtitle: 'Competition Deliverable',
                            kind: 'quest',
                          },
                          {
                            id: 'ref-witnessid',
                            handle: 'WitnessID',
                            label: 'Official Witness ID Card',
                            subtitle: 'Registration & Verification',
                            kind: 'quest',
                          },
                          {
                            id: 'ref-submission',
                            handle: 'Submission',
                            label: 'Project Submission Portal',
                            subtitle: 'Drive Upload & Moderation',
                            kind: 'quest',
                          },
                          {
                            id: 'ref-admin',
                            handle: 'Admin',
                            label: 'Competition Office',
                            subtitle: 'Newton International School West Bay',
                            kind: 'faculty',
                          },
                          ...students
                            .filter((s) => s.uid !== selectedThread.studentUid)
                            .slice(0, 6)
                            .map((s) => ({
                              id: `stu-${s.uid}`,
                              handle: toMentionHandle(s.pupilName),
                              label: s.pupilName,
                              subtitle: `${s.yearGroup} · ${s.questId}`,
                              kind: 'student' as const,
                            })),
                        ];
                        return list;
                      })()}
                      placeholder="Write your reply... Type @ to mention student, quest, or @Logbook"
                      menuTitle="Mention student, quest, or milestone"
                      maxLength={1500}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F1D3A]"
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5 text-[#EAD7A4]" />
                      <span>Reply</span>
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500">
                  <Inbox className="w-8 h-8 text-slate-300 mb-2" />
                  <p className="text-sm font-semibold text-[#0F1D3A]">
                    Select a student conversation
                  </p>
                  <p className="text-xs mt-1">
                    Messages sent by students at {schoolObj.name} appear here in real time.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* House-Style Official Document Viewer & Print Studio Modal */}
      {activeDocPreview && (
        <ModalPortal onClose={() => setActiveDocPreview(null)}>
          <div
            className="no-print fixed inset-0 bg-[#0F1D3A]/65 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Official Competition Document Viewer"
            onClick={() => setActiveDocPreview(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#F4F7FB] border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[88vh] overflow-hidden flex flex-col shadow-2xl"
            >
              <div className="bg-[#0F1D3A] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5">
                  <FileText className="w-4 h-4 text-[#EAD7A4]" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-[#EAD7A4]">
                      Official Competition Document · A4 Print Ready
                    </p>
                    <p className="text-xs text-slate-200">
                      Formatted for classroom distribution, faculty briefing, and PDF printing
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => triggerPrintOfficialDoc(activeDocPreview)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#B8860B] text-white rounded-lg hover:bg-[#A07408] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print / Save PDF (A4)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveDocPreview(null)}
                    className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                    aria-label="Close document preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="p-5 sm:p-6 overflow-y-auto flex-1">
                <OfficialHouseStyleDocument docId={activeDocPreview} />
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <ChangePasswordModal
        open={changePwOpen}
        onClose={() => setChangePwOpen(false)}
        accountLabel={facultyProfile?.email || user?.email || 'Teacher Account'}
      />
    </div>
  );
}
