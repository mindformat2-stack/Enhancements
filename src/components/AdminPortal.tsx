import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileSignature,
  FileSpreadsheet,
  FolderOpen,
  FolderPlus,
  HardDrive,
  IdCard,
  KeyRound,
  Mail,
  Megaphone,
  Pin,
  Printer,
  Save,
  Search,
  Send,
  Shield,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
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
  getPublicTimelineStages,
  type PhaseItem,
} from '../data/competitionData';
import { useLanguage } from '../i18n/translations';
import {
  FIREBASE_AUTH_TEMPLATES_URL,
  FIREBASE_AUTH_USERS_URL,
  OFFICIAL_MICROSOFT_EMAIL,
  useAuth,
} from '../contexts/AuthContext';
import { useToast } from './Toast';
import { ConfirmDialog, GoogleSignInButton } from './ConfirmDialog';
import { PrintableConsentDocument } from './PrintableConsentDocument';
import { OfficialDocumentShell } from './OfficialDocumentShell';
import { RichTextEditor, RichTextRenderer } from './RichTextTools';
import { CompetitionAnalyticsCharts } from './CompetitionAnalyticsCharts';
import { WitnessIdCard } from './WitnessIdCard';
import {
  buildStaffWelcomeEmail,
  RequestInspectionModal,
  StaffWelcomeEmailModal,
  type InspectedRequest,
  type WelcomeEmailDraft,
} from './AdminModals';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  deleteDriveFile,
  ensureAudienceResourceFolder,
  ensureReportsFolder,
  ensureStudentSubmissionFolder,
  getStudentSubmissionFolderPathLabel,
  MAIN_SKILL_CATEGORY_TREE,
  MASTER_DRIVE_FOLDER_NAME,
  provisionSchoolCategoryKeyStageFolders,
  setupCompetitionDriveVault,
  uploadFileToGoogleDrive,
  type DriveProvisionProgress,
} from '../lib/googleDrive';
import { DriveHouseStyleFormatter } from './DriveHouseStyleFormatter';
import { AdminDirectoryShowcaseManager } from './AdminDirectoryShowcaseManager';
import { WorkspaceProductivityStudio } from './WorkspaceProductivityStudio';
import { buildVaultResetLink, sealRecoveryVault } from '../lib/recoveryVault';
import {
  buildBrandedHtmlEmail,
  GMAIL_SENDER_EMAIL,
  GMAIL_SENDER_NAME,
  sendGmailAsTheWitnesses,
} from '../lib/gmailSender';
import type {
  AdminLogRecord,
  AnnouncementCategory,
  AnnouncementRecord,
  CeremonyConsentRecord,
  CommunicationsConfig,
  DriveVaultConfig,
  FacultyMemberRecord,
  ModerationStatus,
  ParentOutreachRecord,
  PasswordResetRequestRecord,
  RubricScoreRecord,
  StudentProfileRecord,
  SubmissionRecord,
  SupplementaryResourceRecord,
  WitnessIdRecord,
  WitnessStatus,
} from '../types/portal';

interface AdminPortalProps {
  phases: PhaseItem[];
  onPhasesUpdated: (phases: PhaseItem[]) => void;
  onOpenRoleView?: (target: 'teacher' | 'judge') => void;
}

type AdminModule =
  | 'overview'
  | 'approvals'
  | 'staff'
  | 'students'
  | 'drive'
  | 'parents_mail'
  | 'comms_timeline'
  | 'reports'
  | 'audit';

type ApprovalTab = 'witness' | 'submissions' | 'consents' | 'resets';

function toCsvCell(val: unknown): string {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function buildOutlookWebComposeUrl(to: string, subject: string, body: string, bcc?: string): string {
  const params = new URLSearchParams();
  if (to) params.set('to', to);
  if (bcc) params.set('bcc', bcc);
  params.set('subject', subject);
  params.set('body', body);
  return `https://outlook.office.com/mail/deeplink/compose?${params.toString()}`;
}

export function AdminPortal({ phases, onPhasesUpdated, onOpenRoleView }: AdminPortalProps) {
  const { lang, t } = useLanguage();
  const {
    user,
    authReady,
    isFacultyAdmin,
    facultyProfile,
    driveConnected,
    driveAccessToken,
    connectGoogleDrive,
    provisionStaffAccount,
    recoverExistingStaffUid,
    sendAccountPasswordReset,
  } = useAuth();
  const { showToast } = useToast();

  const [activeMod, setActiveMod] = useState<AdminModule>('overview');
  const [approvalTab, setApprovalTab] = useState<ApprovalTab>('witness');

  // Live competition datasets
  const [students, setStudents] = useState<StudentProfileRecord[]>([]);
  const [facultyList, setFacultyList] = useState<FacultyMemberRecord[]>([]);
  const [witnessList, setWitnessList] = useState<WitnessIdRecord[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [scores, setScores] = useState<RubricScoreRecord[]>([]);
  const [consents, setConsents] = useState<CeremonyConsentRecord[]>([]);
  const [resetRequests, setResetRequests] = useState<PasswordResetRequestRecord[]>([]);
  const [resources, setResources] = useState<SupplementaryResourceRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [outreachLogs, setOutreachLogs] = useState<ParentOutreachRecord[]>([]);
  const [adminLogs, setAdminLogs] = useState<AdminLogRecord[]>([]);
  const [hostTasksDone, setHostTasksDone] = useState<Record<string, boolean>>({});
  const [driveVault, setDriveVault] = useState<DriveVaultConfig | null>(null);
  const [commsConfig, setCommsConfig] = useState<CommunicationsConfig>({
    officialEmail: OFFICIAL_MICROSOFT_EMAIL,
    senderName: 'Newton Group Computing Competition Office',
    organisationName: 'The Newton Group · Doha, Qatar',
    signatureText:
      'Kind regards,\nComputing Competition Office\nThe Newton Group, Doha, Qatar\ncomputingcompetition@newtonschools.sch.qa',
    updatedBy: '',
  });

  // Search & filter states
  const [studentSearch, setStudentSearch] = useState('');
  const [studentCampusFilter, setStudentCampusFilter] = useState('ALL');
  const [staffRoleFilter, setStaffRoleFilter] = useState<'ALL' | 'teacher' | 'judge' | 'admin'>('ALL');
  const [approvalCampusFilter, setApprovalCampusFilter] = useState('ALL');
  const [consentPrintTarget, setConsentPrintTarget] = useState<CeremonyConsentRecord | null>(null);
  const [witnessPrintTarget, setWitnessPrintTarget] = useState<WitnessIdRecord | null>(null);
  const [printMode, setPrintMode] = useState<'none' | 'consent' | 'report' | 'witness'>('none');
  const [inspectedRequest, setInspectedRequest] = useState<InspectedRequest | null>(null);
  const [welcomeEmailDraft, setWelcomeEmailDraft] = useState<WelcomeEmailDraft | null>(null);

  // Create Staff (Teacher / Judge) form
  const [createMode, setCreateMode] = useState<'provision' | 'manual_uid'>('provision');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<'teacher' | 'judge' | 'admin'>('teacher');
  const [newStaffCampus, setNewStaffCampus] = useState('NISWB');
  const [newJudgeCategories, setNewJudgeCategories] = useState<number[]>([]);
  const [manualStaffUid, setManualStaffUid] = useState('');
  const [sendWelcomeResetEmail, setSendWelcomeResetEmail] = useState(true);
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [showArchivedStaff, setShowArchivedStaff] = useState(false);

  // Google Drive Upload form (for Teachers or Students)
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadTitleAr, setUploadTitleAr] = useState('');
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploadAudience, setUploadAudience] = useState<'TEACHER' | 'STUDENT' | 'PARENT'>('TEACHER');
  const [uploadFileObj, setUploadFileObj] = useState<File | null>(null);
  const [uploadManualUrl, setUploadManualUrl] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [settingUpDrive, setSettingUpDrive] = useState(false);
  const [driveProgress, setDriveProgress] = useState<DriveProvisionProgress | null>(null);
  const [provisioningSchoolCode, setProvisioningSchoolCode] = useState<string | null>(null);

  // Project Archive to Admin Drive
  const [archiveSubId, setArchiveSubId] = useState('');
  const [archiveFileObj, setArchiveFileObj] = useState<File | null>(null);
  const [archivingProject, setArchivingProject] = useState(false);

  // Parent Contact & Microsoft Mail Composer
  const [mailAudience, setMailAudience] = useState<
    'single_parent' | 'campus_parents' | 'finalists' | 'all_parents'
  >('single_parent');
  const [mailSingleRecipient, setMailSingleRecipient] = useState('');
  const [mailSingleName, setMailSingleName] = useState('');
  const [mailCampus, setMailCampus] = useState('NISWB');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [savingCommsConfig, setSavingCommsConfig] = useState(false);

  // News & Timeline Editor
  const [annTitle, setAnnTitle] = useState('');
  const [annTitleAr, setAnnTitleAr] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annBodyAr, setAnnBodyAr] = useState('');
  const [annCat, setAnnCat] = useState<AnnouncementCategory>('update');
  const [annPinned, setAnnPinned] = useState(false);
  const [publishingAnn, setPublishingAnn] = useState(false);
  const [draftPhases, setDraftPhases] = useState<PhaseItem[]>(phases);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [savingDriveReport, setSavingDriveReport] = useState(false);

  // Confirmation Dialog state
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    title: string;
    description: string;
    items?: string[];
    confirmLabel: string;
    tone: 'primary' | 'danger';
    action: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    setDraftPhases(phases);
  }, [phases]);

  // Write an Admin Audit entry safely
  const recordAudit = async (
    actionType: AdminLogRecord['actionType'],
    targetLabel: string,
    details: string,
  ) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'admin_logs'), {
        actionType,
        targetLabel: targetLabel.slice(0, 140),
        details: details.slice(0, 500),
        actorUid: user.uid,
        actorName: (facultyProfile?.displayName || user.displayName || 'Competition Admin').slice(0, 100),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking audit log
    }
  };

  // Load all Admin collections & configs
  useEffect(() => {
    if (!authReady || !user || !isFacultyAdmin) return;

    const loadStaticConfigs = async () => {
      try {
        const [vaultSnap, commsSnap, tasksSnap] = await Promise.all([
          getDoc(doc(db, 'config', 'drive_vault')),
          getDoc(doc(db, 'config', 'communications')),
          getDocs(query(collection(db, 'host_tasks'), limit(40))),
        ]);
        if (vaultSnap.exists()) {
          setDriveVault(vaultSnap.data() as DriveVaultConfig);
        }
        if (commsSnap.exists()) {
          setCommsConfig(commsSnap.data() as CommunicationsConfig);
        }
        const taskMap: Record<string, boolean> = {};
        tasksSnap.docs.forEach((d) => {
          const data = d.data();
          if (typeof data.code === 'string') taskMap[data.code] = Boolean(data.done);
        });
        setHostTasksDone(taskMap);
      } catch {
        // Defaults remain in place
      }
    };
    void loadStaticConfigs();

    const unsubs = [
      onSnapshot(
        query(collection(db, 'student_profiles'), limit(250)),
        (snap) => setStudents(snap.docs.map((d) => d.data() as StudentProfileRecord)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'student_profiles'),
      ),
      onSnapshot(
        query(collection(db, 'faculty'), limit(150)),
        (snap) => setFacultyList(snap.docs.map((d) => d.data() as FacultyMemberRecord)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'faculty'),
      ),
      onSnapshot(
        query(collection(db, 'witness_ids'), limit(250)),
        (snap) =>
          setWitnessList(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WitnessIdRecord, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, 'witness_ids'),
      ),
      onSnapshot(
        query(collection(db, 'submissions'), limit(250)),
        (snap) =>
          setSubmissions(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubmissionRecord, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, 'submissions'),
      ),
      onSnapshot(
        query(collection(db, 'scores'), limit(400)),
        (snap) =>
          setScores(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RubricScoreRecord, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, 'scores'),
      ),
      onSnapshot(
        query(collection(db, 'ceremony_consents'), limit(250)),
        (snap) =>
          setConsents(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CeremonyConsentRecord, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, 'ceremony_consents'),
      ),
      onSnapshot(
        query(collection(db, 'resources'), limit(100)),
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
        query(collection(db, 'announcements'), limit(40)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AnnouncementRecord, 'id'>),
          }));
          list.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
          setAnnouncements(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'announcements'),
      ),
      onSnapshot(
        query(collection(db, 'parent_outreach_logs'), limit(80)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ParentOutreachRecord, 'id'>),
          }));
          list.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
          setOutreachLogs(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'parent_outreach_logs'),
      ),
      onSnapshot(
        query(collection(db, 'admin_logs'), limit(80)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AdminLogRecord, 'id'>),
          }));
          list.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
          setAdminLogs(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'admin_logs'),
      ),
      onSnapshot(
        query(collection(db, 'password_reset_requests'), limit(120)),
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
  }, [authReady, user, isFacultyAdmin]);

  // Derived Statistics
  const stats = useMemo(() => {
    const pendingWitness = witnessList.filter((w) => w.status === 'submitted').length;
    const pendingSubs = submissions.filter((s) => s.moderationStatus === 'pending').length;
    const approvedSubs = submissions.filter((s) => s.moderationStatus === 'approved').length;
    const pendingConsents = consents.filter((c) => c.status === 'acknowledged').length;
    const pendingResets = resetRequests.filter((r) => r.status === 'pending').length;
    const medicalAlerts = consents.filter((c) => c.medicalStatus === 'specified').length;
    const activeFaculty = facultyList.filter((f) => f.status !== 'archived');
    const teachersCount = activeFaculty.filter((f) => f.role === 'teacher').length;
    const judgesCount = activeFaculty.filter((f) => f.role === 'judge').length;
    const top5Count = submissions.filter((s) => s.judgingStage === 'finalist_top5').length;
    const winnersCount = submissions.filter((s) =>
      s.judgingStage === 'winner_1st' ||
      s.judgingStage === 'winner_2nd' ||
      s.judgingStage === 'winner_3rd',
    ).length;

    const campusRows = NEWTON_SCHOOLS.map((school) => {
      const stu = students.filter((s) => s.campusCode === school.code).length;
      const wit = witnessList.filter((w) => w.campusCode === school.code).length;
      const sub = submissions.filter((s) => s.campusCode === school.code).length;
      const con = consents.filter((c) => c.campusCode === school.code).length;
      const tch = activeFaculty.filter(
        (f) => f.role === 'teacher' && f.campusCode === school.code,
      ).length;
      return { ...school, students: stu, witness: wit, submissions: sub, consents: con, teachers: tch };
    });

    const maxCampusEntries = Math.max(1, ...campusRows.map((c) => Math.max(c.students, c.witness)));

    const categoryRows = CATEGORIES.map((cat) => ({
      ...cat,
      students: students.filter((s) => s.categoryNum === cat.num).length,
      submissions: submissions.filter((s) => s.categoryNum === cat.num).length,
      finalists: submissions.filter(
        (s) => s.categoryNum === cat.num && s.judgingStage === 'finalist_top5',
      ).length,
      winners: submissions.filter(
        (s) =>
          s.categoryNum === cat.num &&
          (s.judgingStage === 'winner_1st' ||
            s.judgingStage === 'winner_2nd' ||
            s.judgingStage === 'winner_3rd'),
      ).length,
    }));

    return {
      pendingWitness,
      pendingSubs,
      approvedSubs,
      pendingConsents,
      pendingResets,
      totalPendingApprovals: pendingWitness + pendingSubs + pendingConsents + pendingResets,
      medicalAlerts,
      teachersCount,
      judgesCount,
      top5Count,
      winnersCount,
      campusRows,
      maxCampusEntries,
      categoryRows,
    };
  }, [students, witnessList, submissions, consents, facultyList]);

  // Unique parent contacts extracted from Student Profiles & Witness IDs
  const parentContacts = useMemo(() => {
    const map = new Map<
      string,
      { email: string; parentName: string; pupilName: string; campusCode: string; isFinalist: boolean }
    >();
    const finalistUids = new Set(
      submissions
        .filter(
          (s) =>
            s.judgingStage === 'finalist_top5' ||
            s.judgingStage === 'winner_1st' ||
            s.judgingStage === 'winner_2nd' ||
            s.judgingStage === 'winner_3rd',
        )
        .map((s) => s.ownerUid),
    );
    for (const s of students) {
      const key = s.parentEmail.trim().toLowerCase();
      if (!key) continue;
      map.set(key, {
        email: s.parentEmail.trim(),
        parentName: s.parentName,
        pupilName: s.pupilName,
        campusCode: s.campusCode,
        isFinalist: finalistUids.has(s.uid),
      });
    }
    for (const w of witnessList) {
      const key = w.parentEmail.trim().toLowerCase();
      if (!key || map.has(key)) continue;
      map.set(key, {
        email: w.parentEmail.trim(),
        parentName: w.parentName,
        pupilName: w.pupilName,
        campusCode: w.campusCode,
        isFinalist: finalistUids.has(w.ownerUid),
      });
    }
    return Array.from(map.values());
  }, [students, witnessList, submissions]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (studentCampusFilter !== 'ALL' && s.campusCode !== studentCampusFilter) return false;
      if (!q) return true;
      return (
        s.pupilName.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        s.witnessSerial.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q) ||
        s.parentEmail.toLowerCase().includes(q) ||
        s.questId.toLowerCase().includes(q)
      );
    });
  }, [students, studentSearch, studentCampusFilter]);

  const activeStaffList = useMemo(
    () => facultyList.filter((f) => f.status !== 'archived'),
    [facultyList],
  );

  const archivedStaffList = useMemo(
    () => facultyList.filter((f) => f.status === 'archived'),
    [facultyList],
  );

  const filteredStaff = useMemo(() => {
    if (staffRoleFilter === 'ALL') return activeStaffList;
    return activeStaffList.filter((f) => f.role === staffRoleFilter);
  }, [activeStaffList, staffRoleFilter]);

  const runConfirmed = async () => {
    if (!confirmModal) return;
    setConfirmBusy(true);
    try {
      await confirmModal.action();
      setConfirmModal(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  // --- Staff Management Actions ---
  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isFacultyAdmin) return;
    const cleanName = newStaffName.trim();
    const cleanEmail = newStaffEmail.trim().toLowerCase();
    if (cleanName.length < 2 || !cleanEmail.includes('@')) {
      showToast('Please enter a valid full name and email address.', 'error');
      return;
    }

    const schoolName =
      NEWTON_SCHOOLS.find((s) => s.code === newStaffCampus)?.name ?? newStaffCampus;

    setCreatingStaff(true);
    try {
      // 1. Check if this email already exists in our faculty collection (active, suspended, or archived)
      const existingRecord = facultyList.find(
        (f) => f.email.trim().toLowerCase() === cleanEmail,
      );

      if (existingRecord) {
        const updatePayload: Record<string, unknown> = {
          displayName: cleanName.slice(0, 100),
          campusCode: newStaffCampus,
          role: newStaffRole,
          status: 'active',
          assignedCategories: newStaffRole === 'judge' ? newJudgeCategories : [],
        };
        await updateDoc(doc(db, 'faculty', existingRecord.uid), updatePayload);
        await recordAudit(
          'staff_updated',
          `${cleanName} (${newStaffRole})`,
          `Reactivated and updated ${newStaffRole} account for ${cleanEmail} linked to ${schoolName}.`,
        );

        let autoResetSent = false;
        if (sendWelcomeResetEmail) {
          try {
            await sendAccountPasswordReset(cleanEmail);
            autoResetSent = true;
          } catch {
            // Still open role welcome email modal
          }
        }

        const draft = buildStaffWelcomeEmail({
          name: cleanName,
          email: cleanEmail,
          role: newStaffRole,
          campusCode: newStaffCampus,
          assignedCategories: newStaffRole === 'judge' ? [...newJudgeCategories] : undefined,
          officialEmail: commsConfig.officialEmail,
          signatureText: commsConfig.signatureText,
        });
        setWelcomeEmailDraft({ ...draft, autoResetSent });

        setNewStaffName('');
        setNewStaffEmail('');
        setNewStaffPassword('');
        setManualStaffUid('');
        setNewJudgeCategories([]);
        showToast(
          existingRecord.status === 'archived'
            ? `Restored and updated ${cleanName} (${schoolName}). Welcome email is ready!`
            : `Updated existing staff account for ${cleanName} (${schoolName}).`,
          'success',
        );
        return;
      }

      let targetUid = manualStaffUid.trim();
      let relinkedExistingAuth = false;
      let canSealNewPassword = false;

      if (createMode === 'provision') {
        if (newStaffPassword.length < 6) {
          showToast('Please set a temporary password of at least 6 characters.', 'error');
          setCreatingStaff(false);
          return;
        }
        try {
          const created = await provisionStaffAccount(cleanEmail, newStaffPassword, cleanName);
          targetUid = created.uid;
          canSealNewPassword = true;
        } catch (provisionErr) {
          const provisionMsg =
            provisionErr instanceof Error ? provisionErr.message : String(provisionErr);
          if (provisionMsg.includes('auth/email-already-in-use')) {
            // Seamless automatic recovery for previously deleted accounts whose Firebase Auth login still exists
            const recovered = await recoverExistingStaffUid(cleanEmail, newStaffPassword);
            if (recovered) {
              targetUid = recovered.uid;
              relinkedExistingAuth = true;
              canSealNewPassword = recovered.method === 'credentials';
            } else {
              // Switch smoothly into Link Existing User ID mode while preserving all typed fields
              setCreateMode('manual_uid');
              showToast(
                'This email already exists in Firebase Auth from an earlier account. Switched to "Link Existing User ID" — paste their User UID from Firebase Auth Users to re-link immediately.',
                'info',
              );
              setCreatingStaff(false);
              return;
            }
          } else {
            throw provisionErr;
          }
        }
      } else if (!/^[a-zA-Z0-9_-]{4,128}$/.test(targetUid)) {
        showToast('Please enter a valid Firebase User ID.', 'error');
        setCreatingStaff(false);
        return;
      }

      const payload: Record<string, unknown> = {
        uid: targetUid,
        email: cleanEmail.slice(0, 160),
        displayName: cleanName.slice(0, 100),
        campusCode: newStaffCampus,
        role: newStaffRole,
        status: 'active',
        addedBy: user.uid,
        createdAt: serverTimestamp(),
      };
      if (newStaffRole === 'judge' && newJudgeCategories.length > 0) {
        payload.assignedCategories = newJudgeCategories;
      }

      await setDoc(doc(db, 'faculty', targetUid), payload);
      await recordAudit(
        'staff_created',
        `${cleanName} (${newStaffRole})`,
        `${relinkedExistingAuth ? 'Re-linked previously removed' : 'Added'} ${newStaffRole} account for ${cleanEmail} linked to ${schoolName}.`,
      );

      // Seal a 24-hour single-use zero-knowledge recovery link when we know the active password
      let resetLink24h: string | undefined;
      let recoveryCode: string | undefined;
      if (canSealNewPassword && newStaffPassword.length >= 6) {
        try {
          const sealed = await sealRecoveryVault({
            email: cleanEmail,
            ownerUid: targetUid,
            password: newStaffPassword,
            accountType: 'staff',
            ttlHours: 24,
          });
          recoveryCode = sealed.recoveryCode;
          resetLink24h = buildVaultResetLink(cleanEmail, sealed.recoveryCode);
        } catch {
          // Non-blocking fallback
        }
      }

      // Trigger automated Firebase password reset if opted in (or when re-linking an existing account)
      let autoResetSent = false;
      if (sendWelcomeResetEmail || relinkedExistingAuth) {
        try {
          await sendAccountPasswordReset(cleanEmail);
          autoResetSent = true;
        } catch {
          // Still open the role-tailored welcome email composer below
        }
      }

      const draft = buildStaffWelcomeEmail({
        name: cleanName,
        email: cleanEmail,
        role: newStaffRole,
        campusCode: newStaffCampus,
        assignedCategories: newStaffRole === 'judge' ? [...newJudgeCategories] : undefined,
        temporaryPassword: canSealNewPassword ? newStaffPassword : undefined,
        resetLink24h,
        recoveryCode,
        officialEmail: commsConfig.officialEmail,
        signatureText: commsConfig.signatureText,
      });
      setWelcomeEmailDraft({ ...draft, autoResetSent });

      setNewStaffName('');
      setNewStaffEmail('');
      setNewStaffPassword('');
      setManualStaffUid('');
      setNewJudgeCategories([]);
      showToast(
        relinkedExistingAuth
          ? `Re-linked existing account for ${cleanName} (${schoolName}) and restored access! Welcome email is ready.`
          : `${cleanName} added as ${newStaffRole === 'teacher' ? 'School Teacher' : newStaffRole === 'judge' ? 'Competition Judge' : 'Admin'}. Role welcome email is ready!`,
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('auth/operation-not-allowed')) {
        showToast(
          'Please enable Email/Password sign-in in Firebase Console Authentication first.',
          'error',
        );
      } else {
        showToast(`Could not create staff account: ${msg}`, 'error');
      }
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleUpdateStaffField = async (
    staff: FacultyMemberRecord,
    updates: Partial<Pick<FacultyMemberRecord, 'campusCode' | 'role' | 'status'>>,
  ) => {
    try {
      await updateDoc(doc(db, 'faculty', staff.uid), updates);
      await recordAudit(
        'staff_updated',
        staff.displayName,
        `Updated staff settings: ${JSON.stringify(updates)}`,
      );
      showToast(`Updated ${staff.displayName}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `faculty/${staff.uid}`);
    }
  };

  const ensureWorkspaceToken = async (): Promise<string | null> => {
    if (driveAccessToken) return driveAccessToken;
    try {
      const token = await connectGoogleDrive();
      if (!token) {
        showToast(
          'Please connect Google (Drive & Gmail) with mind.format2@gmail.com to send emails directly.',
          'info',
        );
      }
      return token;
    } catch {
      showToast('Google sign-in was cancelled or blocked. Please allow the popup to connect Gmail.', 'error');
      return null;
    }
  };

  const handleResetStaffPassword = (staff: FacultyMemberRecord) => {
    setConfirmModal({
      open: true,
      title: 'Send Password Recovery Email via Gmail',
      description: `Send a password recovery email from "${GMAIL_SENDER_NAME}" <${GMAIL_SENDER_EMAIL}> to ${staff.displayName} (${staff.email}) and also trigger Firebase's automated reset link?`,
      items: [
        `From: ${GMAIL_SENDER_NAME} <${GMAIL_SENDER_EMAIL}>`,
        `To: ${staff.displayName} (${staff.email})`,
        `Role: ${staff.role.toUpperCase()} · ${staff.campusCode}`,
      ],
      confirmLabel: 'Send via Gmail (The Witnesses)',
      tone: 'primary',
      action: async () => {
        const portalUrl =
          typeof window !== 'undefined' ? window.location.origin : 'https://witnesses.newtonschools.sch.qa';
        let fbSent = false;
        try {
          await sendAccountPasswordReset(staff.email);
          fbSent = true;
        } catch {
          // Continue to dispatch branded Gmail recovery message directly from mind.format2@gmail.com
        }

        const token = await ensureWorkspaceToken();
        if (token) {
          const subject = 'Password Recovery — The Witnesses (5th Annual Computing Competition)';
          const plainText = [
            `Dear ${staff.displayName},`,
            '',
            `You requested a password recovery for your Staff Portal account (${staff.email}) on The Witnesses — The 5th Annual Computing Competition, hosted by Newton International School West Bay.`,
            '',
            'How to regain access right away:',
            `1. Open the portal: ${portalUrl} and click "Staff Portals".`,
            '2. Click "Forgot password?" and either use the 24-hour Recovery Code from your welcome email under "Instant Recovery Code", or check for the automated link we just triggered.',
            '3. If you no longer have your recovery code, simply reply directly to this email and our Competition Director will issue a fresh 24-hour setup link immediately.',
            '',
            commsConfig.signatureText,
          ].join('\n');

          await sendGmailAsTheWitnesses({
            accessToken: token,
            to: staff.email,
            subject,
            plainText,
            htmlBody: buildBrandedHtmlEmail({
              subject,
              bodyText: plainText,
              categoryKicker: 'PASSWORD RECOVERY · THE WITNESSES',
              actionUrl: portalUrl,
              actionLabel: 'Open Staff Portal',
            }),
            replyTo: commsConfig.officialEmail,
            senderEmail: user?.email || GMAIL_SENDER_EMAIL,
          });
          await recordAudit(
            'password_reset',
            staff.displayName,
            `Sent Gmail recovery email as ${GMAIL_SENDER_NAME} <${GMAIL_SENDER_EMAIL}> to ${staff.email}${fbSent ? ' + Firebase reset' : ''}.`,
          );
          showToast(`Recovery email sent from The Witnesses to ${staff.email}.`, 'success');
        } else if (fbSent) {
          await recordAudit('password_reset', staff.displayName, `Sent Firebase reset email to ${staff.email}.`);
          showToast(`Firebase reset email sent to ${staff.email}. Reconnect Google to send via Gmail.`, 'info');
        } else {
          showToast('Could not send email. Please reconnect Google (Gmail) and try again.', 'error');
        }
      },
    });
  };

  const handleDeleteStaff = (staff: FacultyMemberRecord) => {
    const schoolLabel =
      NEWTON_SCHOOLS.find((s) => s.code === staff.campusCode)?.name ?? staff.campusCode;
    setConfirmModal({
      open: true,
      title: 'Remove Staff Member',
      description: `Remove ${staff.displayName} (${staff.role.toUpperCase()} · ${schoolLabel}) from active staff? Their portal access will be revoked immediately, and you can restore or re-add their email cleanly at any time without any duplicate-account error.`,
      items: [`Name: ${staff.displayName}`, `Email: ${staff.email}`, `School: ${schoolLabel}`],
      confirmLabel: 'Remove Staff Access',
      tone: 'danger',
      action: async () => {
        await updateDoc(doc(db, 'faculty', staff.uid), { status: 'archived' });
        await recordAudit(
          'staff_deleted',
          staff.displayName,
          `Removed active access for ${staff.role} (${staff.email}) and moved to Archived Staff.`,
        );
        showToast(
          `Removed ${staff.displayName}. Their access is revoked and their email can be re-added cleanly anytime.`,
          'success',
        );
      },
    });
  };

  const handleRestoreStaff = async (staff: FacultyMemberRecord) => {
    try {
      await updateDoc(doc(db, 'faculty', staff.uid), { status: 'active' });
      await recordAudit(
        'staff_updated',
        staff.displayName,
        `Restored ${staff.role} (${staff.email}) from Archived Staff.`,
      );
      showToast(`Restored ${staff.displayName} to active staff.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `faculty/${staff.uid}`);
    }
  };

  const handlePermanentDeleteStaff = (staff: FacultyMemberRecord) => {
    setConfirmModal({
      open: true,
      title: 'Permanently Erase Staff Record',
      description: `Permanently delete ${staff.displayName}'s database record? Note: their Firebase Auth login can still be re-linked automatically if added again later.`,
      items: [`Name: ${staff.displayName}`, `Email: ${staff.email}`],
      confirmLabel: 'Permanently Delete',
      tone: 'danger',
      action: async () => {
        await deleteDoc(doc(db, 'faculty', staff.uid));
        await recordAudit(
          'staff_deleted',
          staff.displayName,
          `Permanently deleted archived record for ${staff.email}.`,
        );
        showToast(`Permanently deleted ${staff.displayName}'s archived record.`, 'success');
      },
    });
  };

  // --- Student Management Actions ---
  const handleResetStudentPassword = (student: StudentProfileRecord) => {
    const studentLoginEmail =
      student.registeredEmail && student.registeredEmail.includes('@')
        ? student.registeredEmail.trim().toLowerCase()
        : student.username.includes('@')
          ? student.username.trim().toLowerCase()
          : `${student.username}@students.witnesses.newton.qa`;
    const hasRealStudentEmail = !studentLoginEmail.endsWith('@students.witnesses.newton.qa');

    setConfirmModal({
      open: true,
      title: 'Reset Student Password',
      description: hasRealStudentEmail
        ? `Confirming will automatically email a password reset link straight to ${studentLoginEmail} and log the action.`
        : `${student.pupilName} registered with a legacy username-only account (@${student.username}) which has no real Auth email attached. Confirming will log the reset and open a parent notice via ${commsConfig.officialEmail}.`,
      items: [
        `Student: ${student.pupilName} (@${student.username})`,
        `From: ${GMAIL_SENDER_NAME} <${GMAIL_SENDER_EMAIL}>`,
        `Registered Sign-In Email: ${hasRealStudentEmail ? studentLoginEmail : 'None (legacy username-only)'}`,
        `Parent Email: ${student.parentEmail}`,
        `Campus: ${student.campusCode}`,
      ],
      confirmLabel: 'Send Recovery Email via Gmail (The Witnesses)',
      tone: 'primary',
      action: async () => {
        try {
          if (hasRealStudentEmail) {
            try {
              await sendAccountPasswordReset(studentLoginEmail, 'student');
            } catch {
              // Non-blocking — Gmail message below is sent directly from The Witnesses
            }
          }

          const recipient = hasRealStudentEmail ? studentLoginEmail : student.parentEmail;
          const portalUrl =
            typeof window !== 'undefined' ? window.location.origin : 'https://witnesses.newtonschools.sch.qa';
          const subject = `Password Recovery — ${student.pupilName} (The 5th Annual Computing Competition)`;
          const plainText = [
            `Dear ${student.parentName || student.pupilName},`,
            '',
            `We have processed a password recovery request for ${student.pupilName}'s student account (${hasRealStudentEmail ? studentLoginEmail : `@${student.username}`}) on The Witnesses — The 5th Annual Computing Competition, hosted by Newton International School West Bay.`,
            '',
            'How to sign back in:',
            `1. Visit ${portalUrl} and click "Student Hub" → "Log In" → "Forgot password?".`,
            '2. If you saved your Personal Recovery Code from registration, enter it under "Instant Recovery Code" to choose a new password straight away.',
            '3. You can also check your inbox for the automated password reset link, or reply directly to this email with your child’s Witness Serial (' + student.witnessSerial + ') if you need a fresh password issued.',
            '',
            commsConfig.signatureText,
          ].join('\n');

          const token = await ensureWorkspaceToken();
          if (token && recipient && recipient.includes('@')) {
            await sendGmailAsTheWitnesses({
              accessToken: token,
              to: recipient,
              bcc:
                student.parentEmail &&
                student.parentEmail.toLowerCase() !== recipient.toLowerCase()
                  ? [student.parentEmail]
                  : undefined,
              subject,
              plainText,
              htmlBody: buildBrandedHtmlEmail({
                subject,
                bodyText: plainText,
                categoryKicker: 'STUDENT PASSWORD RECOVERY · THE WITNESSES',
                actionUrl: portalUrl,
                actionLabel: 'Open Student Hub',
              }),
              replyTo: commsConfig.officialEmail,
              senderEmail: user?.email || GMAIL_SENDER_EMAIL,
            });
            showToast(`Recovery email sent from The Witnesses to ${recipient}.`, 'success');
          } else {
            showToast(
              `Password reset logged for ${student.pupilName}. Connect Gmail to send directly from The Witnesses.`,
              'info',
            );
          }

          await recordAudit(
            'password_reset',
            student.pupilName,
            `Dispatched password recovery via ${GMAIL_SENDER_NAME} <${GMAIL_SENDER_EMAIL}> for ${student.pupilName} (${student.campusCode}).`,
          );
          setMailAudience('single_parent');
          setMailSingleRecipient(student.parentEmail);
          setMailSingleName(student.parentName);
          setMailSubject(subject);
          setMailBody(plainText);
        } catch (err) {
          showToast(`Reset error: ${err instanceof Error ? err.message : 'Check Gmail connection'}`, 'error');
        }
      },
    });
  };

  const handleDeleteStudentRecord = (student: StudentProfileRecord) => {
    const linkedWitness = witnessList.filter((w) => w.ownerUid === student.uid);
    const linkedSubs = submissions.filter((s) => s.ownerUid === student.uid);
    const linkedConsents = consents.filter((c) => c.ownerUid === student.uid);

    setConfirmModal({
      open: true,
      title: 'Delete Student Record & Entries',
      description: `Permanently delete ${student.pupilName} (@${student.username}) and their linked competition records? This cannot be undone.`,
      items: [
        `Student Profile: ${student.pupilName} (${student.campusCode})`,
        `Witness IDs to remove: ${linkedWitness.length}`,
        `Project Submissions to remove: ${linkedSubs.length}`,
        `Ceremony Consents to remove: ${linkedConsents.length}`,
      ],
      confirmLabel: 'Delete Student Permanently',
      tone: 'danger',
      action: async () => {
        await deleteDoc(doc(db, 'student_profiles', student.uid));
        await Promise.all([
          ...linkedWitness.map((w) => deleteDoc(doc(db, 'witness_ids', w.id))),
          ...linkedSubs.map((s) => deleteDoc(doc(db, 'submissions', s.id))),
          ...linkedConsents.map((c) => deleteDoc(doc(db, 'ceremony_consents', c.id))),
        ]);
        await recordAudit(
          'student_deleted',
          student.pupilName,
          `Deleted student profile (@${student.username}) plus ${linkedWitness.length} Witness ID(s), ${linkedSubs.length} submission(s), and ${linkedConsents.length} consent(s).`,
        );
        showToast(`Deleted ${student.pupilName} and all linked competition records.`, 'success');
      },
    });
  };

  // --- Approvals Actions ---
  const handleUpdateWitnessStatus = async (
    item: WitnessIdRecord,
    nextStatus: WitnessStatus,
    reviewNote?: string,
  ) => {
    try {
      const updates: Record<string, unknown> = {
        status: nextStatus,
        reviewedBy: facultyProfile?.displayName || 'Competition Admin',
        updatedAt: serverTimestamp(),
      };
      if (reviewNote !== undefined) {
        updates.reviewNote = reviewNote.trim().slice(0, 300);
      }
      await updateDoc(doc(db, 'witness_ids', item.id), updates);
      await recordAudit('approval_updated', item.serial, `Witness ID for ${item.pupilName} set to ${nextStatus}.`);
      showToast(`Witness ID ${item.serial} marked as ${nextStatus.replace('_', ' ')}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `witness_ids/${item.id}`);
    }
  };

  const handleUpdateSubmissionModeration = async (
    sub: SubmissionRecord,
    nextStatus: ModerationStatus,
    notes?: string,
  ) => {
    try {
      await updateDoc(doc(db, 'submissions', sub.id), {
        moderationStatus: nextStatus,
        moderatorNotes: (notes ?? sub.moderatorNotes ?? '').slice(0, 600),
        updatedAt: serverTimestamp(),
      });
      await recordAudit(
        'approval_updated',
        sub.standardFilename,
        `Project submission for ${sub.pupilName} marked ${nextStatus}.`,
      );
      showToast(`Submission for ${sub.pupilName} marked ${nextStatus.replace('_', ' ')}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `submissions/${sub.id}`);
    }
  };

  const handleVerifyConsent = async (consent: CeremonyConsentRecord, verified: boolean) => {
    try {
      await updateDoc(doc(db, 'ceremony_consents', consent.id), {
        status: verified ? 'teacher_verified' : 'acknowledged',
        verifiedBy: verified ? (facultyProfile?.displayName || 'Competition Admin') : '',
        updatedAt: serverTimestamp(),
      });
      await recordAudit(
        'approval_updated',
        consent.studentName,
        `Ceremony consent ${verified ? 'verified' : 'reopened'}.`,
      );
      showToast(
        verified ? `Consent verified for ${consent.studentName}.` : `Consent reopened for ${consent.studentName}.`,
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `ceremony_consents/${consent.id}`);
    }
  };

  const handleToggleCeremonyInvite = async (stu: StudentProfileRecord) => {
    const nextInvited = !Boolean(stu.ceremonyInvited);
    try {
      await updateDoc(doc(db, 'student_profiles', stu.uid), {
        ceremonyInvited: nextInvited,
        updatedAt: serverTimestamp(),
      });
      await recordAudit(
        'approval_updated',
        stu.pupilName,
        nextInvited
          ? `Assigned Ceremony Parental Consent & Medical Declaration to ${stu.pupilName} (${stu.campusCode}).`
          : `Revoked Ceremony Parental Consent assignment for ${stu.pupilName}.`,
      );
      showToast(
        nextInvited
          ? `Ceremony Consent unlocked for ${stu.pupilName} in their Student Hub.`
          : `Ceremony Consent invitation removed for ${stu.pupilName}.`,
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `student_profiles/${stu.uid}`);
    }
  };

  const handleBulkInviteFinalists = async () => {
    const finalistOwnerUids = new Set(
      submissions
        .filter((s) => s.judgingStage && s.judgingStage !== 'submitted')
        .map((s) => s.ownerUid),
    );
    const targets = students.filter(
      (s) => finalistOwnerUids.has(s.uid) && !s.ceremonyInvited,
    );
    if (targets.length === 0) {
      showToast('All Top 5 finalists & Top 3 winners are already assigned Ceremony Consent.', 'info');
      return;
    }
    try {
      await Promise.all(
        targets.map((stu) =>
          updateDoc(doc(db, 'student_profiles', stu.uid), {
            ceremonyInvited: true,
            updatedAt: serverTimestamp(),
          }),
        ),
      );
      await recordAudit(
        'approval_updated',
        `${targets.length} Finalists/Winners`,
        `Bulk-assigned Ceremony Parental Consent to ${targets.length} shortlisted finalist(s)/winner(s).`,
      );
      showToast(
        `Ceremony Parental Consent assigned to ${targets.length} finalist(s) / winner(s).`,
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'student_profiles');
    }
  };

  // --- Google Drive Vault & Direct Uploads ---
  const ensureDriveToken = async (): Promise<string | null> => {
    if (driveAccessToken) return driveAccessToken;
    try {
      const token = await connectGoogleDrive();
      return token;
    } catch {
      showToast('Please connect your Google Drive account first.', 'error');
      return null;
    }
  };

  const handleSetupDriveVault = () => {
    setConfirmModal({
      open: true,
      title: 'Organise All Folders Into One Master Folder',
      description: `Everything will be organised inside ONE single folder in your Google Drive named "${MASTER_DRIVE_FOLDER_NAME}" (any earlier vault folder is reused and renamed cleanly with zero duplicates):`,
      items: [
        '01 — Teacher Packs & Handbooks (with links to Official Packs 01 & 06)',
        '02 — Student Guides & Resources (with links to Official Packs 02 & 04)',
        '03 — Parent & Family Packs (with links to Official Packs 03 & 05)',
        '04 — Student Project Submissions (All 10 Schools → 3 Main Categories → Key Stages)',
        '05 — Competition Reports & Exports',
      ],
      confirmLabel: 'Organise Into One Folder',
      tone: 'primary',
      action: async () => {
        if (!user) return;
        const token = await ensureDriveToken();
        if (!token) return;
        setSettingUpDrive(true);
        setDriveProgress({
          completed: 0,
          total: 142,
          currentLabel: `Organising ${MASTER_DRIVE_FOLDER_NAME}...`,
        });
        try {
          const vaultData = await setupCompetitionDriveVault(
            token,
            user.uid,
            (prog) => {
              setDriveProgress(prog);
            },
            driveVault,
          );
          await setDoc(doc(db, 'config', 'drive_vault'), {
            ...vaultData,
            updatedAt: serverTimestamp(),
          });
          setDriveVault(vaultData as DriveVaultConfig);
          await recordAudit(
            'drive_vault_setup',
            MASTER_DRIVE_FOLDER_NAME,
            `Organised all 5 sections, 6 official pack shortcuts, and 10 schools × 3 Main Categories × Key Stages inside "${MASTER_DRIVE_FOLDER_NAME}".`,
          );
          showToast(
            `All folders & packs are now organised inside one folder: "${MASTER_DRIVE_FOLDER_NAME}"!`,
            'success',
          );
        } catch (err) {
          showToast(
            `Google Drive setup failed: ${err instanceof Error ? err.message : 'Please reconnect Google Drive'}`,
            'error',
          );
        } finally {
          setSettingUpDrive(false);
          setDriveProgress(null);
        }
      },
    });
  };

  const handleSyncSchoolSubfolders = (schoolCodes: string[], label: string) => {
    if (!driveVault) {
      showToast('Organise the Master Folder in Drive first.', 'info');
      return;
    }
    setConfirmModal({
      open: true,
      title: `Sync Category & Key Stage Subfolders (${label})`,
      description: `This will ensure all 3 Main Category folders (Graphic Design, Presentation, Programming) and their Key Stage subfolders exist inside ${label} under "${MASTER_DRIVE_FOLDER_NAME}" (existing folders are reused automatically with zero duplicates).`,
      confirmLabel: 'Sync Subfolders',
      tone: 'primary',
      action: async () => {
        if (!user || !driveVault) return;
        const token = await ensureDriveToken();
        if (!token) return;
        setProvisioningSchoolCode(schoolCodes.length === 1 ? schoolCodes[0] : 'ALL');
        setDriveProgress({
          completed: 0,
          total: schoolCodes.length * 13,
          currentLabel: `Organising ${label}...`,
        });
        try {
          const updatedCampusFolders = await provisionSchoolCategoryKeyStageFolders(
            token,
            driveVault,
            schoolCodes,
            (prog) => setDriveProgress(prog),
          );
          const nextVault: Omit<DriveVaultConfig, 'updatedAt'> = {
            rootFolderId: driveVault.rootFolderId,
            rootFolderUrl: driveVault.rootFolderUrl,
            teacherFolderId: driveVault.teacherFolderId,
            teacherFolderUrl: driveVault.teacherFolderUrl,
            studentFolderId: driveVault.studentFolderId,
            studentFolderUrl: driveVault.studentFolderUrl,
            ...(driveVault.parentFolderId && driveVault.parentFolderUrl
              ? {
                  parentFolderId: driveVault.parentFolderId,
                  parentFolderUrl: driveVault.parentFolderUrl,
                }
              : {}),
            projectsFolderId: driveVault.projectsFolderId,
            projectsFolderUrl: driveVault.projectsFolderUrl,
            reportsFolderId: driveVault.reportsFolderId,
            reportsFolderUrl: driveVault.reportsFolderUrl,
            campusFolders: updatedCampusFolders,
            updatedBy: user.uid,
          };
          await setDoc(doc(db, 'config', 'drive_vault'), {
            ...nextVault,
            updatedAt: serverTimestamp(),
          });
          setDriveVault(nextVault as DriveVaultConfig);
          await recordAudit(
            'drive_vault_setup',
            `Category & Key Stage Subfolders (${label})`,
            `Synced 3 Main Categories and Key Stage subfolders for ${label}.`,
          );
          showToast(`All Category & Key Stage subfolders are ready for ${label}!`, 'success');
        } catch (err) {
          showToast(
            `Subfolder sync failed: ${err instanceof Error ? err.message : 'Please reconnect Google Drive'}`,
            'error',
          );
        } finally {
          setProvisioningSchoolCode(null);
          setDriveProgress(null);
        }
      },
    });
  };

  const handleUploadResourceFile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (uploadTitle.trim().length < 3 || uploadDesc.trim().length < 5) {
      showToast('Please enter a clear file title and short description.', 'error');
      return;
    }
    if (!uploadFileObj && !isSafeHttpUrl(uploadManualUrl)) {
      showToast('Please choose a file to upload to Google Drive, or paste a valid https:// link.', 'error');
      return;
    }

    const audienceLabel =
      uploadAudience === 'TEACHER'
        ? 'Teachers Only (Restricted)'
        : uploadAudience === 'STUDENT'
          ? 'Students & Public Hub'
          : 'Parents & Families';

    setConfirmModal({
      open: true,
      title: uploadFileObj ? 'Upload File to Google Drive & Publish' : 'Publish File Link',
      description: uploadFileObj
        ? `Upload "${uploadFileObj.name}" into your Google Drive (${uploadAudience === 'TEACHER' ? 'Teacher Packs' : 'Student Guides'} folder), enable viewer link access, and publish it for ${audienceLabel}?`
        : `Publish "${uploadTitle.trim()}" for ${audienceLabel}?`,
      confirmLabel: uploadFileObj ? 'Upload & Publish' : 'Publish Link',
      tone: 'primary',
      action: async () => {
        setUploadingFile(true);
        try {
          let finalUrl = uploadManualUrl.trim();
          let driveFileId = '';
          let formatLabel = 'Google Drive Link';

          if (uploadFileObj) {
            const token = await ensureDriveToken();
            if (!token) return;
            const targetFolder = await ensureAudienceResourceFolder(
              token,
              driveVault,
              uploadAudience,
            );
            const uploaded = await uploadFileToGoogleDrive(token, uploadFileObj, uploadFileObj.name, {
              parentFolderId: targetFolder.folderId,
              mimeType: uploadFileObj.type || 'application/octet-stream',
              shareAnyoneReader: true,
            });
            finalUrl = uploaded.webViewLink;
            driveFileId = uploaded.id;
            const ext = uploadFileObj.name.split('.').pop()?.toUpperCase();
            formatLabel = ext ? `${ext} (Google Drive)` : 'Google Drive File';
          }

          const payload: Record<string, unknown> = {
            title: uploadTitle.trim().slice(0, 140),
            titleAr: (uploadTitleAr.trim() || uploadTitle.trim()).slice(0, 140),
            desc: uploadDesc.trim().slice(0, 400),
            descAr: uploadDesc.trim().slice(0, 400),
            audience: uploadAudience,
            format: formatLabel.slice(0, 40),
            driveUrl: finalUrl.slice(0, 500),
            restricted: uploadAudience === 'TEACHER',
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          };
          if (driveFileId) {
            payload.driveFileId = driveFileId;
          }

          await addDoc(collection(db, 'resources'), payload);
          await recordAudit(
            'file_uploaded',
            uploadTitle.trim(),
            `Uploaded ${formatLabel} for ${audienceLabel}.`,
          );

          setUploadTitle('');
          setUploadTitleAr('');
          setUploadDesc('');
          setUploadFileObj(null);
          setUploadManualUrl('');
          showToast(`File published to ${audienceLabel}!`, 'success');
        } catch (err) {
          showToast(
            `Upload failed: ${err instanceof Error ? err.message : 'Please reconnect Google Drive'}`,
            'error',
          );
        } finally {
          setUploadingFile(false);
        }
      },
    });
  };

  const handleArchiveStudentProjectToDrive = (e: React.FormEvent) => {
    e.preventDefault();
    const sub = submissions.find((s) => s.id === archiveSubId);
    if (!sub || !archiveFileObj) {
      showToast('Please select a submitted project and choose the project file to upload.', 'error');
      return;
    }

    const exactPathLabel = getStudentSubmissionFolderPathLabel(sub.campusCode, sub.questId);
    setConfirmModal({
      open: true,
      title: 'Upload Student Project to Category & Key Stage Folder',
      description: `Upload "${archiveFileObj.name}" directly into its organised School → Category → Key Stage folder on Google Drive and link it to ${sub.pupilName}'s submission (${sub.standardFilename}) for the Judges Panel?`,
      items: [
        `Student: ${sub.pupilName}`,
        `Standard Name: ${sub.standardFilename}`,
        `Exact Destination: ${exactPathLabel}`,
      ],
      confirmLabel: 'Upload Project to Folder',
      tone: 'primary',
      action: async () => {
        const token = await ensureDriveToken();
        if (!token) return;
        setArchivingProject(true);
        try {
          const targetFolder = await ensureStudentSubmissionFolder(
            token,
            driveVault,
            sub.campusCode,
            sub.questId,
          );
          const ext = archiveFileObj.name.includes('.')
            ? `.${archiveFileObj.name.split('.').pop()}`
            : '';
          const uploaded = await uploadFileToGoogleDrive(
            token,
            archiveFileObj,
            `${sub.standardFilename}${ext}`,
            {
              parentFolderId: targetFolder.folderId,
              mimeType: archiveFileObj.type || 'application/octet-stream',
              shareAnyoneReader: true,
            },
          );
          await updateDoc(doc(db, 'submissions', sub.id), {
            projectUrl: uploaded.webViewLink.slice(0, 500),
            driveFileId: uploaded.id.slice(0, 128),
            updatedAt: serverTimestamp(),
          });
          await recordAudit(
            'file_uploaded',
            sub.standardFilename,
            `Archived project file into ${targetFolder.pathLabel} and linked for Judges.`,
          );
          setArchiveFileObj(null);
          showToast(`Uploaded cleanly into ${targetFolder.pathLabel}!`, 'success');
        } catch (err) {
          showToast(`Project upload failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
        } finally {
          setArchivingProject(false);
        }
      },
    });
  };

  const handleDeleteResource = (res: SupplementaryResourceRecord) => {
    setConfirmModal({
      open: true,
      title: 'Delete Uploaded File',
      description: `Remove "${res.title}" from the portal${res.driveFileId && driveConnected ? ' and remove the file from Google Drive' : ''}?`,
      confirmLabel: 'Delete File',
      tone: 'danger',
      action: async () => {
        if (res.driveFileId && driveAccessToken) {
          try {
            await deleteDriveFile(driveAccessToken, res.driveFileId);
          } catch {
            // File may already be removed or belong to another token; continue deleting Firestore entry.
          }
        }
        await deleteDoc(doc(db, 'resources', res.id));
        showToast(`Deleted "${res.title}".`, 'success');
      },
    });
  };

  // --- Official Microsoft Mailbox & Parent Outreach ---
  const applyParentTemplate = (templateId: 'welcome' | 'reminder' | 'finalist' | 'gala') => {
    if (templateId === 'welcome') {
      setMailSubject('Witness ID Approved — 5th Annual Newton Group Computing Competition');
      setMailBody(
        `Dear Parent / Guardian,\n\nWe are delighted to confirm that your child's Witness ID registration has been verified for The Witnesses: 5th Annual Newton Group Computing Competition.\n\nPlease support your child during the Research Window (17th – 28th January 2027) as they explore Qatar National Library, National Museum of Qatar, or Qatar National Theatre.\n\n${commsConfig.signatureText}`,
      );
    } else if (templateId === 'reminder') {
      setMailSubject('Final 72-Hour Reminder — Project Submission Closes 8th April 2027');
      setMailBody(
        `Dear Parent / Guardian,\n\nThis is a friendly reminder that project submissions for the 5th Annual Newton Group Computing Competition close on Thursday, 8th April 2027 at 23:59 (Doha time).\n\nPlease help your child check that their finished project link and Reflection Workbook are uploaded before midnight.\n\n${commsConfig.signatureText}`,
      );
    } else if (templateId === 'finalist') {
      setMailSubject('Congratulations! Top 5 Finalist Shortlist — The Witnesses 2027');
      setMailBody(
        `Dear Parent / Guardian,\n\nWonderful news! Your child's project has been shortlisted among the Top 5 Finalists in their category for the 5th Annual Newton Group Computing Competition.\n\nOur Judges Panel is now completing the Final Round to select the Top 3 Winners. Please ensure your child's Ceremony Parental Consent Form is signed and submitted on the portal.\n\n${commsConfig.signatureText}`,
      );
    } else {
      setMailSubject('Grand Finale Invitation — NIA-LUSAIL Auditorium (29th April 2027)');
      setMailBody(
        `Dear Parent / Guardian,\n\nYou are warmly invited to join us at the NIA-LUSAIL Auditorium (Newton International Academy Lusail) on Thursday, 29th April 2027 (09:00 AM – 11:00 AM) to celebrate our finalists and Top 3 winners.\n\nPlease complete and print the official Ceremony Parental Consent Form via the competition portal so we can confirm final seating and campus transport.\n\n${commsConfig.signatureText}`,
      );
    }
  };

  const targetRecipients = useMemo(() => {
    if (mailAudience === 'single_parent') {
      return mailSingleRecipient.trim()
        ? [{ email: mailSingleRecipient.trim(), name: mailSingleName.trim() || 'Parent / Guardian', campus: mailCampus }]
        : [];
    }
    if (mailAudience === 'campus_parents') {
      return parentContacts
        .filter((p) => p.campusCode === mailCampus)
        .map((p) => ({ email: p.email, name: p.parentName, campus: p.campusCode }));
    }
    if (mailAudience === 'finalists') {
      return parentContacts
        .filter((p) => p.isFinalist)
        .map((p) => ({ email: p.email, name: p.parentName, campus: p.campusCode }));
    }
    return parentContacts.map((p) => ({ email: p.email, name: p.parentName, campus: p.campusCode }));
  }, [mailAudience, mailSingleRecipient, mailSingleName, mailCampus, parentContacts]);

  const handleDispatchParentEmail = async (channel: 'gmail' | 'microsoft_outlook' | 'mailto') => {
    if (!user) return;
    if (targetRecipients.length === 0) {
      showToast('Please enter or select at least one parent email address.', 'error');
      return;
    }
    if (mailSubject.trim().length < 3 || mailBody.trim().length < 5) {
      showToast('Please enter both a subject and a message body.', 'error');
      return;
    }

    if (channel === 'gmail') {
      const toField =
        targetRecipients.length === 1 ? targetRecipients[0].email : GMAIL_SENDER_EMAIL;
      const bccList =
        targetRecipients.length > 1 ? targetRecipients.map((r) => r.email) : [];

      setConfirmModal({
        open: true,
        title: 'Confirm Sending Parent Email via Gmail',
        description: `Send this email right now from "${GMAIL_SENDER_NAME}" <${GMAIL_SENDER_EMAIL}> to ${
          targetRecipients.length === 1
            ? targetRecipients[0].email
            : `${targetRecipients.length} parent recipients (via BCC for privacy)`
        }?`,
        items: [
          `From: ${GMAIL_SENDER_NAME} <${GMAIL_SENDER_EMAIL}>`,
          `Recipients: ${targetRecipients.length === 1 ? targetRecipients[0].email : `${targetRecipients.length} families`}`,
          `Subject: ${mailSubject.trim()}`,
        ],
        confirmLabel: 'Confirm & Send via Gmail',
        tone: 'primary',
        action: async () => {
          const token = await ensureWorkspaceToken();
          if (!token) return;

          await sendGmailAsTheWitnesses({
            accessToken: token,
            to: toField,
            bcc: bccList,
            subject: mailSubject.trim(),
            plainText: mailBody.trim(),
            htmlBody: buildBrandedHtmlEmail({
              subject: mailSubject.trim(),
              bodyText: mailBody.trim(),
            }),
            replyTo: commsConfig.officialEmail,
            senderEmail: user.email || GMAIL_SENDER_EMAIL,
          });

          await addDoc(collection(db, 'parent_outreach_logs'), {
            recipientEmail:
              targetRecipients.length === 1
                ? targetRecipients[0].email.slice(0, 240)
                : `${targetRecipients.length} parents (${mailAudience.replace('_', ' ')})`,
            recipientName:
              targetRecipients.length === 1
                ? targetRecipients[0].name.slice(0, 120)
                : `${targetRecipients.length} Families`,
            campusCode: mailAudience === 'campus_parents' ? mailCampus : 'ALL',
            audience: mailAudience,
            subject: mailSubject.trim().slice(0, 160),
            bodyPreview: mailBody.trim().slice(0, 600),
            channel: 'gmail',
            sentByUid: user.uid,
            sentByName: (facultyProfile?.displayName || 'Competition Admin').slice(0, 100),
            createdAt: serverTimestamp(),
          });
          await recordAudit(
            'parent_contacted',
            targetRecipients.length === 1 ? targetRecipients[0].email : `${targetRecipients.length} parents`,
            `Sent "${mailSubject.trim()}" via Gmail as ${GMAIL_SENDER_NAME} <${GMAIL_SENDER_EMAIL}>.`,
          );
          showToast(
            `Email sent directly via Gmail from The Witnesses to ${targetRecipients.length === 1 ? targetRecipients[0].email : `${targetRecipients.length} families`}!`,
            'success',
          );
        },
      });
      return;
    }

    const toField =
      targetRecipients.length === 1 ? targetRecipients[0].email : commsConfig.officialEmail;
    const bccField =
      targetRecipients.length > 1 ? targetRecipients.map((r) => r.email).join('; ') : '';

    const composeUrl =
      channel === 'microsoft_outlook'
        ? buildOutlookWebComposeUrl(toField, mailSubject.trim(), mailBody.trim(), bccField)
        : `mailto:${encodeURIComponent(toField)}?${bccField ? `bcc=${encodeURIComponent(bccField)}&` : ''}subject=${encodeURIComponent(mailSubject.trim())}&body=${encodeURIComponent(mailBody.trim())}`;

    try {
      await addDoc(collection(db, 'parent_outreach_logs'), {
        recipientEmail:
          targetRecipients.length === 1
            ? targetRecipients[0].email.slice(0, 240)
            : `${targetRecipients.length} parents (${mailAudience.replace('_', ' ')})`,
        recipientName:
          targetRecipients.length === 1
            ? targetRecipients[0].name.slice(0, 120)
            : `${targetRecipients.length} Families`,
        campusCode: mailAudience === 'campus_parents' ? mailCampus : 'ALL',
        audience: mailAudience,
        subject: mailSubject.trim().slice(0, 160),
        bodyPreview: mailBody.trim().slice(0, 600),
        channel,
        sentByUid: user.uid,
        sentByName: (facultyProfile?.displayName || 'Competition Admin').slice(0, 100),
        createdAt: serverTimestamp(),
      });
      await recordAudit(
        'parent_contacted',
        targetRecipients.length === 1 ? targetRecipients[0].email : `${targetRecipients.length} parents`,
        `Dispatched "${mailSubject.trim()}" via ${commsConfig.officialEmail}.`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'parent_outreach_logs');
    }

    // Open Outlook Web / mail client safely via an anchor click
    const link = document.createElement('a');
    link.href = composeUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    showToast(
      `Opened in ${channel === 'microsoft_outlook' ? 'Microsoft Outlook Web' : 'Email App'} and logged in Outreach History.`,
      'success',
    );
  };

  const handleSaveCommsConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingCommsConfig(true);
    try {
      await setDoc(doc(db, 'config', 'communications'), {
        officialEmail: commsConfig.officialEmail.trim().slice(0, 160),
        senderName: commsConfig.senderName.trim().slice(0, 120),
        organisationName: commsConfig.organisationName.trim().slice(0, 140),
        signatureText: commsConfig.signatureText.trim().slice(0, 500),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      showToast('Official Microsoft mailbox settings saved.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'config/communications');
    } finally {
      setSavingCommsConfig(false);
    }
  };

  // --- News, Schedule & Host Tasks ---
  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = annTitle.trim();
    const cleanBody = annBody.trim();
    if (!user || cleanTitle.length < 1 || cleanBody.length < 1) {
      showToast('Please enter a headline and message body before publishing.', 'error');
      return;
    }
    setPublishingAnn(true);
    try {
      await addDoc(collection(db, 'announcements'), {
        title: cleanTitle.slice(0, 180),
        titleAr: (annTitleAr.trim() || cleanTitle).slice(0, 180),
        body: cleanBody.slice(0, 4000),
        bodyAr: (annBodyAr.trim() || cleanBody).slice(0, 4000),
        category: annCat,
        pinned: annPinned,
        authorName: (facultyProfile?.displayName || 'Competition Admin').slice(0, 100),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setAnnTitle('');
      setAnnTitleAr('');
      setAnnBody('');
      setAnnBodyAr('');
      setAnnPinned(false);
      showToast('Rich announcement published to all students and teachers.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'announcements');
    } finally {
      setPublishingAnn(false);
    }
  };

  const handleSaveSchedule = async () => {
    if (!user) return;
    setSavingSchedule(true);
    try {
      await setDoc(doc(db, 'config', 'schedule'), {
        phases: draftPhases.slice(0, 12),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      onPhasesUpdated(draftPhases);
      showToast('Competition timeline published across the portal.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'config/schedule');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleToggleHostTask = async (code: string, campusCode: 'NISWB' | 'NIAL', text: string) => {
    if (!user) return;
    const next = !hostTasksDone[code];
    setHostTasksDone((prev) => ({ ...prev, [code]: next }));
    try {
      await setDoc(doc(db, 'host_tasks', code), {
        campusCode,
        code,
        text,
        done: next,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setHostTasksDone((prev) => ({ ...prev, [code]: !next }));
      handleFirestoreError(err, OperationType.WRITE, `host_tasks/${code}`);
    }
  };

  // --- Executive Report & Exports ---
  const buildExecutiveSummaryMarkdown = () => {
    const lines = [
      `THE WITNESSES — 5TH ANNUAL NEWTON GROUP COMPUTING COMPETITION`,
      `EXECUTIVE COMPETITION REPORT · Generated ${new Date().toLocaleString('en-GB')}`,
      `Official Mailbox: ${commsConfig.officialEmail}`,
      `====================================================================`,
      ``,
      `1. HEADLINE STATISTICS`,
      `- Registered Students: ${students.length}`,
      `- School Teachers Linked: ${stats.teachersCount}`,
      `- Judges Panel Members: ${stats.judgesCount}`,
      `- Witness ID Applications: ${witnessList.length} (${stats.pendingWitness} awaiting approval)`,
      `- Project Submissions: ${submissions.length} (${stats.approvedSubs} approved for judging, ${stats.pendingSubs} pending)`,
      `- Ceremony Parental Consents: ${consents.length} (${stats.medicalAlerts} medical notes flagged)`,
      `- Top 5 Shortlisted Finalists: ${stats.top5Count}`,
      `- Confirmed Top 3 Winners: ${stats.winnersCount}`,
      ``,
      `2. BREAKDOWN ACROSS ALL 10 NEWTON SCHOOLS`,
      ...stats.campusRows.map(
        (c) =>
          `- ${c.code} (${c.name}): ${c.students} students · ${c.teachers} teacher(s) · ${c.witness} Witness IDs · ${c.submissions} submissions · ${c.consents} consents`,
      ),
      ``,
      `3. CATEGORY COVERAGE (CATEGORIES 1–9)`,
      ...stats.categoryRows.map(
        (c) =>
          `- Category ${c.num} (${c.name}, ${c.ks}): ${c.students} students · ${c.submissions} submissions · ${c.finalists} Top 5 · ${c.winners} Winners`,
      ),
    ];
    return lines.join('\n');
  };

  const handleSaveReportToDrive = () => {
    setConfirmModal({
      open: true,
      title: 'Save Executive Report to Google Drive',
      description: `Upload a timestamped Executive Competition Report (.txt summary) into "${MASTER_DRIVE_FOLDER_NAME} / 05 — Competition Reports & Exports"?`,
      confirmLabel: 'Upload Report to Drive',
      tone: 'primary',
      action: async () => {
        const token = await ensureDriveToken();
        if (!token) return;
        setSavingDriveReport(true);
        try {
          const stamp = new Date().toISOString().slice(0, 10);
          const reportsTarget = await ensureReportsFolder(token, driveVault);
          const reportBlob = new Blob([buildExecutiveSummaryMarkdown()], { type: 'text/plain' });
          const uploaded = await uploadFileToGoogleDrive(
            token,
            reportBlob,
            `Newton_Competition_Executive_Report_${stamp}.txt`,
            {
              parentFolderId: reportsTarget.folderId,
              mimeType: 'text/plain',
            },
          );
          await recordAudit(
            'file_uploaded',
            `Executive Report (${stamp})`,
            `Saved executive report inside ${MASTER_DRIVE_FOLDER_NAME} / 05 — Competition Reports & Exports: ${uploaded.webViewLink}`,
          );
          showToast(
            `Executive report saved inside "${MASTER_DRIVE_FOLDER_NAME} / 05 — Competition Reports & Exports"!`,
            'success',
          );
        } catch (err) {
          showToast(`Could not save to Drive: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
        } finally {
          setSavingDriveReport(false);
        }
      },
    });
  };

  const exportCsv = (name: string, headers: string[], rows: unknown[][]) => {
    const csv = [headers.join(','), ...rows.map((r) => r.map(toCsvCell).join(','))].join('\n');
    downloadTextFile(`${name}_${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8;');
    showToast(`Downloaded ${name}.csv`, 'success');
  };

  const triggerPrint = (
    mode: 'consent' | 'report' | 'witness',
    consent?: CeremonyConsentRecord,
    witness?: WitnessIdRecord,
  ) => {
    setConsentPrintTarget(consent ?? null);
    setWitnessPrintTarget(witness ?? null);
    setPrintMode(mode);
    window.setTimeout(() => {
      window.print();
    }, 100);
  };

  const navItems: { id: AdminModule; label: string; badge?: number; icon: React.ReactNode }[] = [
    { id: 'overview', label: t('Overview & Statistics', 'الإحصاءات والنظرة العامة'), icon: <BarChart3 className="w-4 h-4" /> },
    {
      id: 'approvals',
      label: t('Approvals & Requests', 'الموافقات والطلبات'),
      badge: stats.totalPendingApprovals,
      icon: <CheckCircle2 className="w-4 h-4" />,
    },
    { id: 'staff', label: t('Teachers & Judges', 'المعلمون ولجنة التحكيم'), icon: <UserPlus className="w-4 h-4" /> },
    { id: 'students', label: t('Students & Entries', 'سجل الطلاب والمشاركات'), icon: <Users className="w-4 h-4" /> },
    { id: 'drive', label: t('Google Drive & Files', 'جوجل درايف والملفات'), icon: <HardDrive className="w-4 h-4" /> },
    { id: 'parents_mail', label: t('Parent Contact (Outlook)', 'التواصل مع أولياء الأمور'), icon: <Mail className="w-4 h-4" /> },
    { id: 'comms_timeline', label: t('News, Timeline & Tasks', 'الأخبار والجدول والمهام'), icon: <Megaphone className="w-4 h-4" /> },
    { id: 'reports', label: t('Reports & Exports', 'التقارير والتصدير'), icon: <FileSpreadsheet className="w-4 h-4" /> },
    { id: 'audit', label: t('Admin Audit Log', 'سجل نشاط الإدارة'), icon: <Activity className="w-4 h-4" /> },
  ];

  return (
    <div className="w-full">
      {/* Dedicated A4 Print Views — Unified Newton Group House Style */}
      {printMode === 'consent' && consentPrintTarget && (
        <div className="hidden print-only">
          <PrintableConsentDocument
            data={{
              studentName: consentPrintTarget.studentName,
              campusCode: consentPrintTarget.campusCode,
              yearGroup: consentPrintTarget.yearGroup,
              witnessSerial: consentPrintTarget.witnessSerial,
              eventDate: consentPrintTarget.eventDate,
              attendancePermission: consentPrintTarget.attendancePermission,
              mediaRelease: consentPrintTarget.mediaRelease,
              medicalStatus: consentPrintTarget.medicalStatus,
              medicalDetails: consentPrintTarget.medicalDetails,
              transportationAck: consentPrintTarget.transportationAck,
              parentName: consentPrintTarget.parentName,
              signatureName: consentPrintTarget.signatureName,
              signedDate: consentPrintTarget.signedDate,
              status: consentPrintTarget.status,
              verifiedBy: consentPrintTarget.verifiedBy,
              referenceId: consentPrintTarget.id,
            }}
          />
        </div>
      )}

      {printMode === 'witness' && witnessPrintTarget && (
        <div className="hidden print-only">
          <OfficialDocumentShell
            title="Official Witness ID Lanyard Print Sheet"
            subtitle="Cut along the outer crop guides, fold along the central dashed line, and laminate for official heritage landmark visits and the NIA-LUSAIL Grand Finale."
            categoryLabel="Official Identification & Safeguarding Credential"
            documentCode={`NGCC-2027-ID-${witnessPrintTarget.serial}`}
            audienceLabel={`${witnessPrintTarget.campusCode} · ${witnessPrintTarget.yearGroup}`}
            verificationNote={
              witnessPrintTarget.status === 'verified' ||
              witnessPrintTarget.status === 'printed' ||
              witnessPrintTarget.status === 'dispatched'
                ? 'Director Approved'
                : undefined
            }
            metaStrip={[
              { label: 'Pupil Full Name', value: witnessPrintTarget.pupilName },
              { label: 'Witness Serial', value: witnessPrintTarget.serial, mono: true },
              { label: 'School & Stage', value: `${witnessPrintTarget.campusCode} · ${witnessPrintTarget.keyStage}` },
              { label: 'Quest Code', value: witnessPrintTarget.questId, mono: true },
            ]}
          >
            <div className="py-4">
              <WitnessIdCard
                serial={witnessPrintTarget.serial}
                pupilName={witnessPrintTarget.pupilName}
                yearGroup={witnessPrintTarget.yearGroup}
                keyStage={witnessPrintTarget.keyStage}
                campusCode={witnessPrintTarget.campusCode}
                categoryNum={witnessPrintTarget.categoryNum}
                questId={witnessPrintTarget.questId}
                photoDataUrl={witnessPrintTarget.photoDataUrl}
                parentName={witnessPrintTarget.parentName}
                parentPhone={witnessPrintTarget.parentPhone}
                status={witnessPrintTarget.status}
                reviewedBy={witnessPrintTarget.reviewedBy}
                batchLabel={witnessPrintTarget.batchLabel}
                side="duplex"
                showCropMarks
                showLanyardSlot
              />
            </div>
          </OfficialDocumentShell>
        </div>
      )}

      {printMode === 'report' && (
        <div className="hidden print-only">
          <OfficialDocumentShell
            title="Executive Competition Report & Visual Analytics"
            subtitle="Live participation, moderation readiness, judging progression, and school-by-school figures across all ten Newton Group schools in Doha."
            categoryLabel="Competition Director Leadership Report"
            documentCode={`NGCC-2027-RPT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`}
            audienceLabel="Senior Leadership & Campus Principals"
            metaStrip={[
              { label: 'Registered Students', value: String(students.length), mono: true },
              { label: 'Project Submissions', value: String(submissions.length), mono: true },
              { label: 'Teachers / Judges', value: `${stats.teachersCount} / ${stats.judgesCount}`, mono: true },
              { label: 'Top 5 / Winners', value: `${stats.top5Count} / ${stats.winnersCount}`, mono: true },
            ]}
          >
            <CompetitionAnalyticsCharts
              students={students}
              faculty={facultyList}
              witnessIds={witnessList}
              submissions={submissions}
              scores={scores}
              consents={consents}
              forPrint
            />

            <div className="pt-2 break-inside-avoid">
              <h2 className="font-serif text-lg font-bold text-[#0F1D3A] mb-2">
                School-by-School Participation Summary
              </h2>
              <table className="w-full text-xs border border-slate-300 border-collapse">
                <thead>
                  <tr className="bg-[#0F1D3A] text-white text-left">
                    <th className="border border-slate-300 px-2.5 py-2">Newton School</th>
                    <th className="border border-slate-300 px-2.5 py-2">Students</th>
                    <th className="border border-slate-300 px-2.5 py-2">Teachers</th>
                    <th className="border border-slate-300 px-2.5 py-2">Witness IDs</th>
                    <th className="border border-slate-300 px-2.5 py-2">Submissions</th>
                    <th className="border border-slate-300 px-2.5 py-2">Consents</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.campusRows.map((c, idx) => (
                    <tr key={c.code} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-medium text-[#0F1D3A]">
                        <span className="font-mono text-[#8C6508] mr-1.5">{c.code}</span>
                        {c.name}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-mono tabular-nums">{c.students}</td>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-mono tabular-nums">{c.teachers}</td>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-mono tabular-nums">{c.witness}</td>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-mono tabular-nums">{c.submissions}</td>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-mono tabular-nums">{c.consents}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </OfficialDocumentShell>
        </div>
      )}

      {/* Main Screen Admin Portal */}
      <div className="no-print max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Admin Header Bar */}
        <div className="border-b border-slate-200 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-[#A87B0A]">
              {t('Competition Director Control Centre', 'مركز التحكم الإداري للمسابقة')}
            </p>
            <h1 className="font-serif text-3xl font-bold text-[#0F1D3A] mt-1">
              {t('Admin Portal', 'بوابة الإدارة المركزية')}
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              {t(
                `Signed in as ${facultyProfile?.displayName || user?.email} · Official E-mail: ${commsConfig.officialEmail}`,
                `مسجل الدخول كـ ${facultyProfile?.displayName || user?.email} · البريد الرسمي: ${commsConfig.officialEmail}`,
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onOpenRoleView && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenRoleView('teacher')}
                  className="px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
                >
                  {t('Preview Teachers Panel', 'معاينة لوحة المعلمين')}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenRoleView('judge')}
                  className="px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
                >
                  {t('Open Judges Panel', 'فتح لوحة التحكيم')}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => triggerPrint('report')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#EAD7A4]" />
              <span>{t('Print Executive Report', 'طباعة التقرير الشامل')}</span>
            </button>
          </div>
        </div>

        {/* Workspace Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Navigation Rail */}
          <aside className="lg:col-span-3 space-y-1.5 lg:sticky lg:top-20">
            {navItems.map((item) => {
              const active = activeMod === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveMod(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F1D3A] text-white'
                      : 'text-slate-700 hover:bg-[#F4F7FB] hover:text-[#0F1D3A]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 truncate">
                    <span className={active ? 'text-[#EAD7A4]' : 'text-slate-400'}>{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`font-mono text-[11px] font-bold tabular-nums ${
                        active ? 'text-[#EAD7A4]' : 'text-[#A87B0A]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Google Drive Quick Status Box */}
            <div className="mt-5 p-4 rounded-xl border border-slate-200 bg-[#F8FAFC] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Google Drive
                </span>
                <span
                  className={`text-[11px] font-semibold ${
                    driveConnected ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {driveConnected ? 'Connected' : 'Reconnect Needed'}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {driveVault
                  ? 'Competition vault folders are set up and linked across all 10 schools.'
                  : 'Connect Google Drive to create your competition folders and upload files.'}
              </p>
              {!driveConnected && (
                <GoogleSignInButton
                  label="Connect Google Drive"
                  onClick={() => void connectGoogleDrive()}
                  className="w-full text-xs py-2"
                />
              )}
            </div>
          </aside>

          {/* Main Content Area */}
          <div className="lg:col-span-9 space-y-6">
            {/* ==================== MODULE 1: OVERVIEW & STATISTICS ==================== */}
            {activeMod === 'overview' && (
              <div className="space-y-6">
                {/* Headline KPI Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { label: 'Registered Students', value: students.length, sub: 'Across 10 schools' },
                    {
                      label: 'Teachers & Judges',
                      value: `${stats.teachersCount} / ${stats.judgesCount}`,
                      sub: `${facultyList.length} total staff`,
                    },
                    {
                      label: 'Project Submissions',
                      value: submissions.length,
                      sub: `${stats.approvedSubs} approved for judging`,
                    },
                    {
                      label: 'Pending Approvals',
                      value: stats.totalPendingApprovals,
                      sub: `${stats.pendingWitness} IDs · ${stats.pendingSubs} Projects · ${stats.pendingConsents} Consents`,
                    },
                  ].map((kpi) => (
                    <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                      <p className="text-xs text-slate-500">{kpi.label}</p>
                      <p className="font-mono text-2xl font-bold text-[#0F1D3A] mt-1 tabular-nums">
                        {kpi.value}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1">{kpi.sub}</p>
                    </div>
                  ))}
                </div>

                {/* Judging Pipeline Summary */}
                <div className="bg-[#0F1D3A] text-white rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#EAD7A4]">
                      Two-Round Judging Pipeline
                    </p>
                    <h2 className="font-serif text-xl font-bold mt-1">
                      {submissions.length} Submitted · {stats.top5Count} Shortlisted (Top 5) · {stats.winnersCount} Winners (Top 3)
                    </h2>
                    <p className="text-xs text-slate-300 mt-1">
                      {scores.length} rubric mark sheet(s) recorded across Round 1 and Final Round.
                    </p>
                  </div>
                  {onOpenRoleView && (
                    <button
                      type="button"
                      onClick={() => onOpenRoleView('judge')}
                      className="px-4 py-2.5 text-xs font-semibold bg-[#EAD7A4] text-[#0F1D3A] rounded-lg hover:bg-white transition-colors shrink-0 cursor-pointer"
                    >
                      Manage Judging Rounds
                    </button>
                  )}
                </div>

                {/* 9-School Visual Statistics Chart */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                        Participation Across All 10 Newton Schools
                      </h2>
                      <p className="text-xs text-slate-500">
                        Live count of registered students, linked teachers, Witness IDs, and submitted projects.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveMod('reports')}
                      className="text-xs font-semibold text-[#A87B0A] hover:underline cursor-pointer"
                    >
                      Full Report & Exports
                    </button>
                  </div>

                  <div className="space-y-3">
                    {stats.campusRows.map((c) => {
                      const pct = Math.round((Math.max(c.students, c.witness) / stats.maxCampusEntries) * 100);
                      return (
                        <div key={c.code} className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between text-xs gap-2">
                            <span className="font-semibold text-[#0F1D3A]">
                              <span className="font-mono text-[#A87B0A] mr-2">{c.code}</span>
                              {c.name}
                            </span>
                            <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                              {c.students} students · {c.teachers} teacher(s) · {c.submissions} projects · {c.consents} consents
                            </span>
                          </div>
                          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#0F1D3A] rounded-full transition-all"
                              style={{ width: `${Math.max(pct, c.students > 0 || c.witness > 0 ? 4 : 0)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Category Coverage Table */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="p-5 border-b border-slate-200">
                    <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">
                      Category Participation & Judging Summary (Categories 1–9)
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-[#F8FAFC] text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="text-start px-4 py-2.5 font-semibold">Category</th>
                          <th className="text-start px-4 py-2.5 font-semibold">Key Stage</th>
                          <th className="text-end px-4 py-2.5 font-semibold">Students</th>
                          <th className="text-end px-4 py-2.5 font-semibold">Submissions</th>
                          <th className="text-end px-4 py-2.5 font-semibold">Top 5</th>
                          <th className="text-end px-4 py-2.5 font-semibold">Top 3 Winners</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {stats.categoryRows.map((cat) => (
                          <tr key={cat.num} className="hover:bg-slate-50/60">
                            <td className="px-4 py-2.5 font-semibold text-[#0F1D3A]">
                              Cat {cat.num} · {cat.name}
                            </td>
                            <td className="px-4 py-2.5 text-slate-600">
                              {cat.ks} ({cat.years})
                            </td>
                            <td className="px-4 py-2.5 text-end font-mono tabular-nums">{cat.students}</td>
                            <td className="px-4 py-2.5 text-end font-mono tabular-nums">{cat.submissions}</td>
                            <td className="px-4 py-2.5 text-end font-mono tabular-nums text-[#A87B0A] font-semibold">
                              {cat.finalists}
                            </td>
                            <td className="px-4 py-2.5 text-end font-mono tabular-nums text-emerald-700 font-semibold">
                              {cat.winners}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== MODULE 2: APPROVALS & REQUESTS ==================== */}
            {activeMod === 'approvals' && (
              <div className="space-y-5">
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        { id: 'witness', label: `Witness IDs (${witnessList.length})`, icon: <IdCard className="w-3.5 h-3.5" /> },
                        { id: 'submissions', label: `Projects (${submissions.length})`, icon: <FileCheck2 className="w-3.5 h-3.5" /> },
                        { id: 'consents', label: `Ceremony Consents (${consents.length})`, icon: <FileSignature className="w-3.5 h-3.5" /> },
                        { id: 'resets', label: `Password Recovery (${resetRequests.length})`, icon: <KeyRound className="w-3.5 h-3.5" /> },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setApprovalTab(tab.id)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                          approvalTab === tab.id
                            ? 'bg-[#0F1D3A] text-white'
                            : 'bg-[#F4F7FB] text-slate-700 hover:text-[#0F1D3A]'
                        }`}
                      >
                        {tab.icon}
                        <span>{tab.label}</span>
                      </button>
                    ))}
                  </div>

                  <select
                    value={approvalCampusFilter}
                    onChange={(e) => setApprovalCampusFilter(e.target.value)}
                    className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="ALL">All 10 Newton Schools</option>
                    {NEWTON_SCHOOLS.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Witness IDs Approval Queue — Click any row to inspect full details before approval */}
                {approvalTab === 'witness' && (
                  <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                    <div className="px-4 py-2.5 bg-[#FDFBF5] text-[11px] text-slate-600 flex items-center justify-between">
                      <span>
                        Click any Witness ID request below to inspect the live front &amp; back pass, portrait photo, and parent consent before approving.
                      </span>
                    </div>
                    {witnessList
                      .filter((w) => approvalCampusFilter === 'ALL' || w.campusCode === approvalCampusFilter)
                      .map((w) => (
                        <div
                          key={w.id}
                          onClick={() => setInspectedRequest({ type: 'witness', record: w })}
                          className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {w.photoDataUrl ? (
                              <img
                                src={w.photoDataUrl}
                                alt={w.pupilName}
                                className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                                <IdCard className="w-5 h-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#0F1D3A] truncate">
                                {w.pupilName}{' '}
                                <span className="font-mono text-xs text-[#A87B0A]">· {w.serial}</span>
                              </p>
                              <p className="text-xs text-slate-500">
                                {w.campusCode} · {w.yearGroup} · {w.questId} · Parent: {w.parentName} ({w.parentEmail})
                              </p>
                            </div>
                          </div>

                          <div
                            className="flex flex-wrap items-center gap-2 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setInspectedRequest({ type: 'witness', record: w })}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-white cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#A87B0A]" />
                              <span>Inspect Details</span>
                            </button>
                            <select
                              value={w.status}
                              onChange={(e) =>
                                void handleUpdateWitnessStatus(w, e.target.value as WitnessStatus)
                              }
                              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                            >
                              <option value="submitted">Awaiting Check</option>
                              <option value="verified">Approved / Verified</option>
                              <option value="revision_requested">Changes Needed</option>
                              <option value="printed">Printed</option>
                              <option value="dispatched">Dispatched</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmModal({
                                  open: true,
                                  title: 'Delete Witness ID Record',
                                  description: `Delete Witness ID ${w.serial} for ${w.pupilName}?`,
                                  confirmLabel: 'Delete',
                                  tone: 'danger',
                                  action: async () => {
                                    await deleteDoc(doc(db, 'witness_ids', w.id));
                                    showToast(`Deleted Witness ID ${w.serial}.`, 'success');
                                  },
                                })
                              }
                              className="p-2 text-slate-400 hover:text-red-700 cursor-pointer"
                              title="Delete record"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    {witnessList.length === 0 && (
                      <p className="p-8 text-center text-sm text-slate-500">No Witness ID applications yet.</p>
                    )}
                  </div>
                )}

                {/* Project Submissions Approval Queue — Click any row to inspect full details */}
                {approvalTab === 'submissions' && (
                  <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                    <div className="px-4 py-2.5 bg-[#FDFBF5] text-[11px] text-slate-600">
                      Click any project entry below to read the full Reflection Logbook, open deliverable links, inspect judge marks, and add moderator notes before approving.
                    </div>
                    {submissions
                      .filter((s) => approvalCampusFilter === 'ALL' || s.campusCode === approvalCampusFilter)
                      .map((sub) => (
                        <div
                          key={sub.id}
                          onClick={() => setInspectedRequest({ type: 'submission', record: sub })}
                          className="p-5 space-y-3 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="font-mono text-[11px] font-semibold text-[#A87B0A]">
                                {sub.campusCode} · Cat {sub.categoryNum} · {sub.questId} · {sub.witnessSerial}
                              </p>
                              <h3 className="text-base font-bold text-[#0F1D3A] mt-0.5">
                                {sub.projectTitle || sub.standardFilename}
                              </h3>
                              <p className="text-xs text-slate-600">Student: {sub.pupilName}</p>
                            </div>
                            <div
                              className="flex flex-wrap items-center gap-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => setInspectedRequest({ type: 'submission', record: sub })}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-white cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#A87B0A]" />
                                <span>Inspect Details</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleUpdateSubmissionModeration(sub, 'approved')}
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
                                onClick={() =>
                                  void handleUpdateSubmissionModeration(
                                    sub,
                                    'revision_requested',
                                    'Please check your project link or Reflection Workbook and re-submit.',
                                  )
                                }
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                                  sub.moderationStatus === 'revision_requested'
                                    ? 'bg-amber-700 text-white'
                                    : 'border border-amber-700 text-amber-800 hover:bg-amber-50'
                                }`}
                              >
                                Request Changes
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmModal({
                                    open: true,
                                    title: 'Delete Project Submission',
                                    description: `Permanently delete ${sub.pupilName}'s submission (${sub.standardFilename})?`,
                                    confirmLabel: 'Delete Submission',
                                    tone: 'danger',
                                    action: async () => {
                                      await deleteDoc(doc(db, 'submissions', sub.id));
                                      showToast('Submission deleted.', 'success');
                                    },
                                  })
                                }
                                className="p-2 text-slate-400 hover:text-red-700 cursor-pointer"
                                title="Delete submission"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3 line-clamp-2">
                            {sub.logbookSummary}
                          </p>

                          <div
                            className="flex flex-wrap items-center gap-4 text-xs"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isSafeHttpUrl(sub.projectUrl) && (
                              <a
                                href={sub.projectUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] underline underline-offset-4"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Open Project File / Link</span>
                              </a>
                            )}
                            {sub.walkthroughUrl && isSafeHttpUrl(sub.walkthroughUrl) && (
                              <a
                                href={sub.walkthroughUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-[#0F1D3A] underline underline-offset-4"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Open Walkthrough Video</span>
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setArchiveSubId(sub.id);
                                setActiveMod('drive');
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A87B0A] hover:underline cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload Project File to My Google Drive</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    {submissions.length === 0 && (
                      <p className="p-8 text-center text-sm text-slate-500">No project submissions yet.</p>
                    )}
                  </div>
                )}

                {/* Ceremony Consents Assignment & Approval Queue */}
                {approvalTab === 'consents' && (
                  <div className="space-y-5">
                    {/* Admin Ceremony Consent Assignment Manager */}
                    <div className="bg-white border border-[#C99A2E]/50 rounded-xl overflow-hidden">
                      <div className="px-5 py-4 bg-[#FAF6EC] border-b border-[#C99A2E]/35 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C6508]">
                            Admin Assignment Control · Finalists, Winners &amp; Selected Participants
                          </p>
                          <h3 className="font-serif text-base font-bold text-[#0F1D3A] mt-0.5">
                            Assign Ceremony Parental Consent &amp; Medical Declaration
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Only students assigned below will see the Ceremony Parental Consent form inside their Student Hub.{' '}
                            <strong className="text-[#0F1D3A]">
                              {students.filter((s) => s.ceremonyInvited).length} assigned
                            </strong>{' '}
                            ·{' '}
                            <strong className="text-emerald-700">
                              {consents.length} signed form(s) received
                            </strong>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleBulkInviteFinalists()}
                          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] shrink-0 cursor-pointer"
                        >
                          <FileSignature className="w-3.5 h-3.5 text-[#EAD7A4]" />
                          <span>Assign to All Finalists &amp; Winners</span>
                        </button>
                      </div>

                      <div className="divide-y divide-slate-200 max-h-72 overflow-y-auto">
                        {students
                          .filter((s) => approvalCampusFilter === 'ALL' || s.campusCode === approvalCampusFilter)
                          .map((stu) => {
                            const hasFinalistSub = submissions.some(
                              (sub) => sub.ownerUid === stu.uid && sub.judgingStage && sub.judgingStage !== 'submitted',
                            );
                            const hasSignedConsent = consents.some((c) => c.ownerUid === stu.uid);
                            return (
                              <div
                                key={stu.uid}
                                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8FAFC]"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-[#0F1D3A] flex flex-wrap items-center gap-2">
                                    <span>{stu.pupilName}</span>
                                    <span className="font-mono text-[11px] text-slate-500">
                                      {stu.campusCode} · {stu.yearGroup} · {stu.questId}
                                    </span>
                                    {hasFinalistSub && (
                                      <span className="text-[10.5px] font-semibold text-[#8C6508] bg-[#FAF6EC] border border-[#C99A2E]/40 px-2 py-0.5 rounded">
                                        Finalist / Winner
                                      </span>
                                    )}
                                    {hasSignedConsent && (
                                      <span className="text-[10.5px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                                        Form Signed
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    Parent: {stu.parentName} ({stu.parentEmail})
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleCeremonyInvite(stu)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                                      stu.ceremonyInvited
                                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                                        : 'bg-white text-[#0F1D3A] border border-slate-300 hover:bg-[#F4F7FB]'
                                    }`}
                                  >
                                    <FileSignature className="w-3.5 h-3.5" />
                                    <span>{stu.ceremonyInvited ? 'Ceremony Invited ✓' : 'Assign Ceremony Consent'}</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        {students.length === 0 && (
                          <p className="p-6 text-center text-xs text-slate-500">
                            No registered students yet. Once students sign up, you can assign Ceremony Consent to selected winners and participants here.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                      <div className="px-4 py-2.5 bg-[#FDFBF5] text-[11px] text-slate-600">
                        Submitted Ceremony Forms — Click any row below to inspect the complete signed A4 form, medical declaration, and signature before confirming the student’s seat.
                      </div>
                    {consents
                      .filter((c) => approvalCampusFilter === 'ALL' || c.campusCode === approvalCampusFilter)
                      .map((c) => (
                        <div
                          key={c.id}
                          onClick={() => setInspectedRequest({ type: 'consent', record: c })}
                          className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#0F1D3A]">
                              {c.studentName}{' '}
                              <span className="font-mono text-xs text-slate-500">
                                · {c.campusCode} · {c.yearGroup}
                              </span>
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5">
                              Parent: {c.parentName} · Signed: {c.signedDate} · Media:{' '}
                              {c.mediaRelease ? 'Yes' : 'No'} · Medical:{' '}
                              <span
                                className={
                                  c.medicalStatus === 'specified'
                                    ? 'font-semibold text-red-700'
                                    : 'text-emerald-700'
                                }
                              >
                                {c.medicalStatus === 'specified' ? c.medicalDetails : 'Clear'}
                              </span>
                            </p>
                          </div>
                          <div
                            className="flex flex-wrap items-center gap-2 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setInspectedRequest({ type: 'consent', record: c })}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-white cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#A87B0A]" />
                              <span>Inspect Form</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleVerifyConsent(c, c.status !== 'teacher_verified')}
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
                              onClick={() => triggerPrint('consent', c)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Print A4</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmModal({
                                  open: true,
                                  title: 'Delete Consent Record',
                                  description: `Delete ceremony consent record for ${c.studentName}?`,
                                  confirmLabel: 'Delete',
                                  tone: 'danger',
                                  action: async () => {
                                    await deleteDoc(doc(db, 'ceremony_consents', c.id));
                                    showToast('Consent record deleted.', 'success');
                                  },
                                })
                              }
                              className="p-2 text-slate-400 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                      {consents.length === 0 && (
                        <p className="p-8 text-center text-sm text-slate-500">
                          No ceremony consent forms submitted yet.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Password Recovery Requests Queue (Students, Teachers & Judges) */}
                {approvalTab === 'resets' && (
                  <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                    <div className="px-4 py-3 bg-[#FDFBF5] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span>
                        Incoming password recovery requests from students, teachers, and judges across all 10 Newton schools.
                      </span>
                      <div className="flex flex-wrap items-center gap-3">
                        <a
                          href={FIREBASE_AUTH_TEMPLATES_URL}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] underline underline-offset-2"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>Email Templates &amp; School SMTP</span>
                        </a>
                        <a
                          href={FIREBASE_AUTH_USERS_URL}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] underline underline-offset-2"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open Firebase Auth Users</span>
                        </a>
                      </div>
                    </div>
                    {resetRequests
                      .filter((r) => approvalCampusFilter === 'ALL' || r.campusCode === approvalCampusFilter)
                      .map((req) => {
                        const school = NEWTON_SCHOOLS.find((s) => s.code === req.campusCode);
                        const matchedStudent =
                          req.accountType === 'student'
                            ? students.find(
                                (s) =>
                                  s.username.toLowerCase() === req.identifier.toLowerCase() ||
                                  s.pupilName.toLowerCase() === req.fullName.toLowerCase(),
                              )
                            : undefined;
                        const isStaffReq = req.accountType === 'teacher' || req.accountType === 'judge';
                        const replySubject = isStaffReq
                          ? `Staff Password Recovery — ${req.fullName} (${school?.name || req.campusCode})`
                          : `Student Password Recovery — ${req.fullName} (@${req.identifier})`;
                        const replyBody = isStaffReq
                          ? `Dear ${req.fullName},\n\nWe have processed your password recovery request for The Witnesses 2027 Staff Portal (${req.identifier}).\n\nPlease check your inbox (and Spam/Junk folder) for the secure password reset link we just sent, or reply to this email if you still need assistance.\n\n${commsConfig.signatureText}`
                          : `Dear Parent / Guardian,\n\nWe received your password recovery request for ${req.fullName} (username: ${req.identifier}${matchedStudent ? `, Witness Serial: ${matchedStudent.witnessSerial}` : ''}) at ${school?.name || req.campusCode}.\n\nPlease reply to this email to confirm your child's details so our office can issue fresh login credentials.\n\n${commsConfig.signatureText}`;

                        return (
                          <div
                            key={req.id}
                            className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F8FAFC]"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded ${
                                    req.accountType === 'student'
                                      ? 'bg-[#0F1D3A]/10 text-[#0F1D3A]'
                                      : 'bg-[#FAF6EC] text-[#8C6508] border border-[#C99A2E]/40'
                                  }`}
                                >
                                  {req.accountType}
                                </span>
                                <p className="text-sm font-semibold text-[#0F1D3A]">
                                  {req.fullName}{' '}
                                  <span className="font-mono text-xs text-[#A87B0A]">
                                    · {req.accountType === 'student' ? `@${req.identifier}` : req.identifier}
                                  </span>
                                </p>
                                <span
                                  className={`text-[11px] font-semibold ${
                                    req.status === 'resolved' ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  ({req.status === 'resolved' ? 'Resolved' : 'Pending'})
                                </span>
                              </div>
                              <p className="text-xs text-slate-600">
                                {school?.name || req.campusCode} · Reply Email:{' '}
                                <span className="font-mono">{req.contactEmail}</span>
                                {matchedStudent && (
                                  <>
                                    {' '}· Matched Serial:{' '}
                                    <span className="font-mono font-semibold text-[#0F1D3A]">
                                      {matchedStudent.witnessSerial}
                                    </span>
                                  </>
                                )}
                              </p>
                              {req.note && (
                                <p className="text-xs text-slate-500 italic">&ldquo;{req.note}&rdquo;</p>
                              )}
                              {req.resolvedBy && (
                                <p className="text-[11px] text-emerald-700">
                                  Handled by {req.resolvedBy}
                                  {req.resolutionNote ? ` — ${req.resolutionNote}` : ''}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmModal({
                                    open: true,
                                    title: 'Send Recovery Email via Gmail',
                                    description: `Send a password recovery email directly from "${GMAIL_SENDER_NAME}" <${GMAIL_SENDER_EMAIL}> to ${req.contactEmail}?`,
                                    items: [
                                      `From: ${GMAIL_SENDER_NAME} <${GMAIL_SENDER_EMAIL}>`,
                                      `To: ${req.fullName} (${req.contactEmail})`,
                                      `Account: ${req.accountType.toUpperCase()} · ${req.identifier}`,
                                    ],
                                    confirmLabel: 'Confirm & Send via Gmail',
                                    tone: 'primary',
                                    action: async () => {
                                      const token = await ensureWorkspaceToken();
                                      if (!token) return;
                                      if (req.identifier.includes('@')) {
                                        try {
                                          await sendAccountPasswordReset(
                                            req.identifier,
                                            req.accountType === 'student' ? 'student' : 'staff',
                                          );
                                        } catch {
                                          // Non-blocking
                                        }
                                      }
                                      const portalUrl =
                                        typeof window !== 'undefined'
                                          ? window.location.origin
                                          : 'https://witnesses.newtonschools.sch.qa';
                                      await sendGmailAsTheWitnesses({
                                        accessToken: token,
                                        to: req.contactEmail,
                                        subject: replySubject,
                                        plainText: replyBody,
                                        htmlBody: buildBrandedHtmlEmail({
                                          subject: replySubject,
                                          bodyText: replyBody,
                                          categoryKicker: 'PASSWORD RECOVERY · THE WITNESSES',
                                          actionUrl: portalUrl,
                                          actionLabel: 'Open Competition Portal',
                                        }),
                                        replyTo: commsConfig.officialEmail,
                                        senderEmail: user?.email || GMAIL_SENDER_EMAIL,
                                      });
                                      await updateDoc(doc(db, 'password_reset_requests', req.id), {
                                        status: 'resolved',
                                        resolvedBy: facultyProfile?.displayName || 'Competition Admin',
                                        resolutionNote: `Sent Gmail recovery email from ${GMAIL_SENDER_NAME} <${GMAIL_SENDER_EMAIL}> to ${req.contactEmail}.`,
                                        updatedAt: serverTimestamp(),
                                      });
                                      await recordAudit(
                                        'password_reset',
                                        req.fullName,
                                        `Sent Gmail recovery email as ${GMAIL_SENDER_NAME} to ${req.contactEmail}.`,
                                      );
                                      showToast(
                                        `Recovery email sent from The Witnesses to ${req.contactEmail}.`,
                                        'success',
                                      );
                                    },
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5 text-[#EAD7A4]" />
                                <span>Send via Gmail (The Witnesses)</span>
                              </button>

                              <a
                                href={buildOutlookWebComposeUrl(req.contactEmail, replySubject, replyBody)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50"
                              >
                                <Mail className="w-3.5 h-3.5 text-[#A87B0A]" />
                                <span>Outlook</span>
                              </a>

                              <button
                                type="button"
                                onClick={async () => {
                                  const next = req.status === 'resolved' ? 'pending' : 'resolved';
                                  try {
                                    await updateDoc(doc(db, 'password_reset_requests', req.id), {
                                      status: next,
                                      resolvedBy:
                                        next === 'resolved'
                                          ? facultyProfile?.displayName || 'Competition Admin'
                                          : '',
                                      resolutionNote:
                                        next === 'resolved' ? 'Resolved by Competition Admin.' : '',
                                      updatedAt: serverTimestamp(),
                                    });
                                    showToast(
                                      next === 'resolved'
                                        ? `Marked request for ${req.fullName} as resolved.`
                                        : `Reopened request for ${req.fullName}.`,
                                      'success',
                                    );
                                  } catch (err) {
                                    handleFirestoreError(
                                      err,
                                      OperationType.UPDATE,
                                      `password_reset_requests/${req.id}`,
                                    );
                                  }
                                }}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                                  req.status === 'resolved'
                                    ? 'bg-emerald-700 text-white'
                                    : 'border border-emerald-700 text-emerald-800 hover:bg-emerald-50'
                                }`}
                              >
                                {req.status === 'resolved' ? 'Resolved' : 'Mark Resolved'}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmModal({
                                    open: true,
                                    title: 'Delete Recovery Request',
                                    description: `Delete password recovery request for ${req.fullName}?`,
                                    confirmLabel: 'Delete',
                                    tone: 'danger',
                                    action: async () => {
                                      await deleteDoc(doc(db, 'password_reset_requests', req.id));
                                      showToast('Recovery request deleted.', 'success');
                                    },
                                  })
                                }
                                className="p-2 text-slate-400 hover:text-red-700 cursor-pointer"
                                title="Delete recovery request"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    {resetRequests.filter(
                      (r) => approvalCampusFilter === 'ALL' || r.campusCode === approvalCampusFilter,
                    ).length === 0 && (
                      <p className="p-8 text-center text-sm text-slate-500">
                        No password recovery requests in this filter.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ==================== MODULE 3: TEACHERS & JUDGES MANAGER ==================== */}
            {activeMod === 'staff' && (
              <div className="space-y-6">
                {/* Create New Teacher or Judge Account */}
                <form
                  onSubmit={(e) => void handleCreateStaff(e)}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                        Add a School Teacher or Create a Judge Account
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Create ready-to-use login accounts without signing out of your Admin session. Teachers are linked directly to their Newton school; Judges access the dedicated Judges Panel.
                      </p>
                    </div>
                    <div className="flex items-center gap-1 p-1 bg-[#F4F7FB] border border-slate-200 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setCreateMode('provision')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                          createMode === 'provision'
                            ? 'bg-[#0F1D3A] text-white'
                            : 'text-slate-600 hover:text-[#0F1D3A]'
                        }`}
                      >
                        Create Email & Password
                      </button>
                      <button
                        type="button"
                        onClick={() => setCreateMode('manual_uid')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                          createMode === 'manual_uid'
                            ? 'bg-[#0F1D3A] text-white'
                            : 'text-slate-600 hover:text-[#0F1D3A]'
                        }`}
                      >
                        Link Existing User ID
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={newStaffName}
                        onChange={(e) => setNewStaffName(e.target.value)}
                        placeholder="e.g. Ms Sarah Al-Thani"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Work Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={newStaffEmail}
                        onChange={(e) => setNewStaffEmail(e.target.value)}
                        placeholder="name@newtonschools.sch.qa"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Portal Role *
                      </label>
                      <select
                        value={newStaffRole}
                        onChange={(e) =>
                          setNewStaffRole(e.target.value as 'teacher' | 'judge' | 'admin')
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="teacher">School Teacher (Linked to Assigned School)</option>
                        <option value="judge">Judge (Dedicated Judges Panel · Round 1 & Final)</option>
                        <option value="admin">Competition Admin (Full Control)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {newStaffRole === 'teacher'
                          ? 'Linked Newton School *'
                          : 'Home School (For Conflict-of-Interest Check) *'}
                      </label>
                      <select
                        value={newStaffCampus}
                        onChange={(e) => setNewStaffCampus(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {NEWTON_SCHOOLS.map((s) => (
                          <option key={s.code} value={s.code}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {createMode === 'provision' ? (
                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                          Temporary Sign-In Password * (minimum 6 characters)
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            required
                            minLength={6}
                            value={newStaffPassword}
                            onChange={(e) => setNewStaffPassword(e.target.value)}
                            placeholder="e.g. Newton2027!"
                            className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setNewStaffPassword(
                                `Nwt${Math.random().toString(36).slice(2, 6).toUpperCase()}27!`,
                              )
                            }
                            className="px-3.5 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            Generate
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                          Existing Firebase User ID (UID) *
                        </label>
                        <input
                          type="text"
                          required
                          value={manualStaffUid}
                          onChange={(e) => setManualStaffUid(e.target.value)}
                          placeholder="Paste UID from Staff Gateway or Firebase Auth Users"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                        />
                      </div>
                    )}

                    {newStaffRole === 'judge' && (
                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1.5">
                          Assigned Judging Categories (leave empty to allow marking all 9 categories)
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {CATEGORIES.map((cat) => {
                            const checked = newJudgeCategories.includes(cat.num);
                            return (
                              <button
                                key={cat.num}
                                type="button"
                                onClick={() =>
                                  setNewJudgeCategories((prev) =>
                                    checked
                                      ? prev.filter((n) => n !== cat.num)
                                      : [...prev, cat.num].sort((a, b) => a - b),
                                  )
                                }
                                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                                  checked
                                    ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                                    : 'bg-white text-slate-600 border-slate-300 hover:border-[#0F1D3A]'
                                }`}
                              >
                                Cat {cat.num}: {cat.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sendWelcomeResetEmail}
                        onChange={(e) => setSendWelcomeResetEmail(e.target.checked)}
                      />
                      <span>
                        Send automated password-setup email + open role-specific Welcome Email (
                        {newStaffRole === 'teacher'
                          ? 'Teacher Onboarding'
                          : newStaffRole === 'judge'
                            ? 'Judges Panel Onboarding'
                            : 'Admin Onboarding'}
                        )
                      </span>
                    </label>
                    <button
                      type="submit"
                      disabled={creatingStaff}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4 text-[#EAD7A4]" />
                      <span>
                        {creatingStaff
                          ? 'Creating Account...'
                          : newStaffRole === 'teacher'
                            ? 'Create School Teacher Account'
                            : newStaffRole === 'judge'
                              ? 'Add Judge to Panel'
                              : 'Add Competition Admin'}
                      </span>
                    </button>
                  </div>
                </form>

                {/* Active Staff Roster Table */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-serif text-lg font-bold text-[#0F1D3A]">
                        Registered Teachers, Judges & Admins ({filteredStaff.length})
                      </h2>
                      <p className="text-xs text-slate-500">
                        Reassign schools, switch roles, send password reset links, suspend access, or delete records.
                      </p>
                    </div>
                    <div className="flex items-center gap-1 p-1 bg-[#F4F7FB] border border-slate-200 rounded-lg">
                      {(
                        [
                          { id: 'ALL', label: 'All Staff' },
                          { id: 'teacher', label: `Teachers (${stats.teachersCount})` },
                          { id: 'judge', label: `Judges (${stats.judgesCount})` },
                          { id: 'admin', label: 'Admins' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setStaffRoleFilter(tab.id)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                            staffRoleFilter === tab.id
                              ? 'bg-[#0F1D3A] text-white'
                              : 'text-slate-600 hover:text-[#0F1D3A]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200">
                    {filteredStaff.map((staff) => {
                      const suspended = staff.status === 'suspended';
                      return (
                        <div
                          key={staff.uid}
                          className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                            suspended ? 'bg-red-50/40' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0F1D3A]">
                              {staff.displayName}{' '}
                              <span className="font-mono text-[11px] uppercase text-[#A87B0A]">
                                · {staff.role}
                              </span>
                              {suspended && (
                                <span className="ml-2 text-[11px] font-semibold text-red-700">
                                  (Suspended)
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {staff.email} · UID: <span className="font-mono">{staff.uid.slice(0, 12)}...</span>
                              {staff.assignedCategories && staff.assignedCategories.length > 0 && (
                                <span> · Categories: {staff.assignedCategories.join(', ')}</span>
                              )}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <select
                              value={staff.campusCode}
                              onChange={(e) =>
                                void handleUpdateStaffField(staff, { campusCode: e.target.value })
                              }
                              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                              aria-label="Assigned school"
                            >
                              {NEWTON_SCHOOLS.map((s) => (
                                <option key={s.code} value={s.code}>
                                  {s.name}
                                </option>
                              ))}
                            </select>

                            <select
                              value={staff.role}
                              onChange={(e) =>
                                void handleUpdateStaffField(staff, {
                                  role: e.target.value as 'teacher' | 'judge' | 'admin',
                                })
                              }
                              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                              aria-label="Staff role"
                            >
                              <option value="teacher">Teacher</option>
                              <option value="judge">Judge</option>
                              <option value="admin">Admin</option>
                            </select>

                            <button
                              type="button"
                              onClick={() =>
                                setWelcomeEmailDraft(
                                  buildStaffWelcomeEmail({
                                    name: staff.displayName,
                                    email: staff.email,
                                    role: staff.role,
                                    campusCode: staff.campusCode,
                                    assignedCategories: staff.assignedCategories,
                                    officialEmail: commsConfig.officialEmail,
                                    signatureText: commsConfig.signatureText,
                                  }),
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                              title="Send role-specific welcome email"
                            >
                              <Mail className="w-3.5 h-3.5 text-[#A87B0A]" />
                              <span>Welcome Email</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleResetStaffPassword(staff)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5 text-[#A87B0A]" />
                              <span>Reset Password</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                void handleUpdateStaffField(staff, {
                                  status: suspended ? 'active' : 'suspended',
                                })
                              }
                              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                            >
                              {suspended ? 'Reactivate' : 'Suspend'}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteStaff(staff)}
                              className="p-2 text-slate-400 hover:text-red-700 cursor-pointer"
                              title="Delete staff record"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {filteredStaff.length === 0 && (
                      <p className="p-8 text-center text-sm text-slate-500">
                        No staff accounts added in this filter yet. Use the form above to add your first teacher or judge.
                      </p>
                    )}
                  </div>

                  {/* Archived / Removed Staff Drawer */}
                  {archivedStaffList.length > 0 && (
                    <div className="border-t border-slate-200 bg-[#F8FAFC]">
                      <button
                        type="button"
                        onClick={() => setShowArchivedStaff((v) => !v)}
                        className="w-full px-5 py-3 flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
                      >
                        <span>
                          Archived / Removed Staff ({archivedStaffList.length}) — Click to {showArchivedStaff ? 'hide' : 'view or restore'}
                        </span>
                        <span className="text-[#A87B0A]">{showArchivedStaff ? 'Hide' : 'Show'}</span>
                      </button>
                      {showArchivedStaff && (
                        <div className="divide-y divide-slate-200 border-t border-slate-200 bg-white">
                          {archivedStaffList.map((staff) => {
                            const schoolLabel =
                              NEWTON_SCHOOLS.find((s) => s.code === staff.campusCode)?.name ??
                              staff.campusCode;
                            return (
                              <div
                                key={staff.uid}
                                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-700">
                                    {staff.displayName}{' '}
                                    <span className="text-slate-500 font-normal">
                                      · {staff.role} · {schoolLabel}
                                    </span>
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">{staff.email}</p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => void handleRestoreStaff(staff)}
                                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                                  >
                                    Restore Access
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handlePermanentDeleteStaff(staff)}
                                    className="px-2.5 py-1.5 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                                  >
                                    Erase Record
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ==================== MODULE 4: STUDENTS & ENTRIES DIRECTORY ==================== */}
            {activeMod === 'students' && (
              <div className="space-y-5">
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Search by student name, username, Witness serial, quest, or parent email..."
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={studentCampusFilter}
                      onChange={(e) => setStudentCampusFilter(e.target.value)}
                      className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="ALL">All 10 Schools ({students.length})</option>
                      {NEWTON_SCHOOLS.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <a
                      href={FIREBASE_AUTH_USERS_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Firebase Auth Users</span>
                    </a>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                  {filteredStudents.map((stu) => {
                    const completedCount = (stu.milestones || []).filter(Boolean).length;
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
                              {stu.campusCode} · {stu.yearGroup} ({stu.keyStage}) · Cat {stu.categoryNum} ·{' '}
                              {stu.questId} · <span className="font-mono">{stu.witnessSerial}</span>
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Sign-In Email:{' '}
                              <span className="font-mono text-slate-700">
                                {stu.registeredEmail || 'Legacy username-only'}
                              </span>{' '}
                              · Parent: {stu.parentName} ({stu.parentEmail}) · {stu.parentPhone} · Milestones:{' '}
                              {completedCount}/5
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleCeremonyInvite(stu)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                              stu.ceremonyInvited
                                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                                : 'text-[#0F1D3A] border border-[#C99A2E]/60 bg-[#FAF6EC] hover:bg-[#F5EBD0]'
                            }`}
                          >
                            <FileSignature className="w-3.5 h-3.5" />
                            <span>{stu.ceremonyInvited ? 'Ceremony Invited ✓' : 'Assign Ceremony Consent'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setMailAudience('single_parent');
                              setMailSingleRecipient(stu.parentEmail);
                              setMailSingleName(stu.parentName);
                              setMailCampus(stu.campusCode);
                              setMailSubject(`Update regarding ${stu.pupilName} — The Witnesses 2027`);
                              setMailBody(
                                `Dear ${stu.parentName},\n\nWe are writing regarding ${stu.pupilName} (${stu.campusCode}, Quest ${stu.questId}).\n\n\n${commsConfig.signatureText}`,
                              );
                              setActiveMod('parents_mail');
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            <Mail className="w-3.5 h-3.5 text-[#A87B0A]" />
                            <span>Contact Parent</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleResetStudentPassword(stu)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-[#A87B0A]" />
                            <span>Reset Password</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteStudentRecord(stu)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {filteredStudents.length === 0 && (
                    <p className="p-8 text-center text-sm text-slate-500">
                      No matching student records found.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* ==================== MODULE 5: GOOGLE DRIVE VAULT & FILE UPLOADS ==================== */}
            {activeMod === 'drive' && (
              <div className="space-y-6">
                {/* Automated Clean, Fix, Sync & House Style Updater for All Linked Google Docs & Sheets */}
                <DriveHouseStyleFormatter extraResources={resources} phases={phases} />

                {/* Step 1: Google Drive Vault Provisioning */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#A87B0A]">
                        Google Drive Integration
                      </p>
                      <h2 className="font-serif text-xl font-bold text-[#0F1D3A] mt-0.5">
                        Your Competition Google Drive Vault
                      </h2>
                      <p className="text-xs text-slate-600 mt-1">
                        Organises all teacher packs, student guides, exported reports, and all 10 Newton school project folders straight inside your Google Drive.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!driveConnected && (
                        <GoogleSignInButton
                          label="Connect Google Drive"
                          onClick={() => void connectGoogleDrive()}
                        />
                      )}
                      <button
                        type="button"
                        disabled={settingUpDrive || Boolean(provisioningSchoolCode)}
                        onClick={handleSetupDriveVault}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                      >
                        <FolderPlus className="w-4 h-4 text-[#EAD7A4]" />
                        <span>
                          {settingUpDrive
                            ? 'Organising Master Folder...'
                            : driveVault
                              ? 'Consolidate & Sync Master Folder'
                              : 'Organise All Folders Into One Master Folder'}
                        </span>
                      </button>
                      {driveVault && (
                        <button
                          type="button"
                          disabled={settingUpDrive || Boolean(provisioningSchoolCode)}
                          onClick={() =>
                            handleSyncSchoolSubfolders(
                              NEWTON_SCHOOLS.map((s) => s.code),
                              'All 10 Schools (3 Categories × Key Stages)',
                            )
                          }
                          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] bg-[#FAF6EC] border border-[#C99A2E]/60 rounded-lg hover:bg-[#F3E9CE] disabled:opacity-50 cursor-pointer"
                        >
                          <FolderPlus className="w-4 h-4 text-[#A87B0A]" />
                          <span>
                            {provisioningSchoolCode === 'ALL'
                              ? 'Syncing Subfolders...'
                              : 'Sync 3 Categories & Key Stages'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Single Master Folder Name Highlight Banner */}
                  <div className="p-4 rounded-xl bg-[#FAF6EC] border border-[#C99A2E]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C6508]">
                        One Single Master Folder in Google Drive (Easy Follow-Up)
                      </p>
                      <p className="font-serif text-base font-bold text-[#0F1D3A] mt-0.5 break-words">
                        {MASTER_DRIVE_FOLDER_NAME}
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Houses Folders 01–05, shortcuts to all 6 Official Competition Packs, all 10 Newton schools, and exported reports in one place.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(MASTER_DRIVE_FOLDER_NAME);
                          showToast(`Copied folder name: ${MASTER_DRIVE_FOLDER_NAME}`, 'success');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F1D3A] bg-white border border-[#C99A2E]/50 rounded-lg hover:bg-[#F3E9CE] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-[#A87B0A]" />
                        <span>Copy Folder Name</span>
                      </button>
                      {driveVault && (
                        <a
                          href={driveVault.rootFolderUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52]"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-[#EAD7A4]" />
                          <span>Open Master Folder</span>
                          <ExternalLink className="w-3 h-3 text-[#EAD7A4]" />
                        </a>
                      )}
                    </div>
                  </div>

                  {driveProgress && (
                    <div className="p-3.5 rounded-xl bg-[#FAF6EC] border border-[#C99A2E]/45 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#0F1D3A]">
                        <span className="truncate">{driveProgress.currentLabel}</span>
                        <span className="font-mono text-[#8C6508] shrink-0">
                          {driveProgress.completed} / {driveProgress.total}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-white border border-[#C99A2E]/30 overflow-hidden">
                        <div
                          className="h-full bg-[#0F1D3A] transition-all duration-200"
                          style={{
                            width: `${Math.min(100, Math.round((driveProgress.completed / Math.max(1, driveProgress.total)) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {driveVault ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        {[
                          { label: '01 · Teacher Packs', url: driveVault.teacherFolderUrl },
                          { label: '02 · Student Guides', url: driveVault.studentFolderUrl },
                          {
                            label: '03 · Parent Packs',
                            url: driveVault.parentFolderUrl || driveVault.rootFolderUrl,
                          },
                          { label: '04 · Student Projects', url: driveVault.projectsFolderUrl },
                          { label: '05 · Reports & Exports', url: driveVault.reportsFolderUrl },
                        ].map((f) => (
                          <a
                            key={f.label}
                            href={f.url}
                            target="_blank"
                            rel="noreferrer"
                            className="p-3.5 rounded-lg border border-slate-200 hover:border-[#0F1D3A] bg-[#F8FAFC] flex items-center justify-between gap-2 text-xs font-semibold text-[#0F1D3A]"
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <FolderOpen className="w-4 h-4 text-[#A87B0A] shrink-0" />
                              <span className="truncate">{f.label}</span>
                            </span>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          </a>
                        ))}
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <p className="text-xs font-semibold text-[#0F1D3A]">
                            10 School Folders · 3 Main Categories (Graphic Design, Presentation, Programming) → Key Stages
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Every student upload routes automatically into School → Category → Key Stage.
                          </p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {NEWTON_SCHOOLS.map((school) => {
                            const cf = driveVault.campusFolders?.[school.code];
                            if (!cf) return null;
                            const skillCats = cf.skillCategories || {};
                            const catCount = Object.keys(skillCats).length;
                            const ksCount = Object.values(skillCats).reduce(
                              (sum, c) => sum + Object.keys(c.keyStages || {}).length,
                              0,
                            );
                            const isBuildingThis = provisioningSchoolCode === school.code;
                            return (
                              <div
                                key={school.code}
                                className="px-3.5 py-3 text-xs border border-slate-200 rounded-lg bg-white space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <a
                                      href={cf.folderUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="font-semibold text-[#0F1D3A] hover:text-[#A87B0A] inline-flex items-center gap-1.5"
                                    >
                                      <FolderOpen className="w-3.5 h-3.5 text-[#A87B0A] shrink-0" />
                                      <span className="truncate">{school.name}</span>
                                      <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                                    </a>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                      {catCount}/3 Main Categories · {ksCount}/9 Key Stage subfolders
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={settingUpDrive || Boolean(provisioningSchoolCode)}
                                    onClick={() =>
                                      handleSyncSchoolSubfolders([school.code], school.name)
                                    }
                                    className="px-2.5 py-1.5 text-[11px] font-semibold text-[#0F1D3A] bg-[#FAF6EC] border border-[#C99A2E]/50 rounded-md hover:bg-[#F3E9CE] disabled:opacity-50 shrink-0 cursor-pointer"
                                  >
                                    {isBuildingThis
                                      ? 'Syncing...'
                                      : catCount >= 3 && ksCount >= 9
                                        ? 'Ready ✓'
                                        : 'Create Subfolders'}
                                  </button>
                                </div>
                                {catCount > 0 && (
                                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
                                    {MAIN_SKILL_CATEGORY_TREE.map(({ category, keyStages }) => {
                                      const catRef = skillCats[category];
                                      if (!catRef) return null;
                                      return (
                                        <a
                                          key={category}
                                          href={catRef.folderUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F8FAFC] border border-slate-200 text-[10.5px] font-medium text-[#0F1D3A] hover:border-[#C99A2E]"
                                        >
                                          <span>{category}</span>
                                          <span className="text-slate-400">
                                            ({keyStages.join('·')})
                                          </span>
                                        </a>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 bg-[#FAF6EC] border border-[#C99A2E]/40 rounded-lg p-4">
                      Click <strong>Set Up Competition Folders in Drive</strong> above to automatically create your organised vault with all 10 Newton schools, each containing <strong>Graphic Design</strong> (KS1–KS2), <strong>Presentation</strong> (KS1–KS4), and <strong>Programming</strong> (KS2–KS4).
                    </p>
                  )}
                </div>

                {/* Step 2: Upload Files for Teachers or Students */}
                <form
                  onSubmit={handleUploadResourceFile}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      Upload Files for Teachers or Students
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Files uploaded to <strong>Teachers Only</strong> appear inside the School Teachers Panel. Files uploaded to <strong>Students</strong> appear in the Student Hub and Resource Vault.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Document Title (English) *
                      </label>
                      <input
                        type="text"
                        required
                        value={uploadTitle}
                        onChange={(e) => setUploadTitle(e.target.value)}
                        placeholder="e.g. Teacher Marking Briefing Slides"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Who Can Access This File? *
                      </label>
                      <select
                        value={uploadAudience}
                        onChange={(e) =>
                          setUploadAudience(e.target.value as 'TEACHER' | 'STUDENT' | 'PARENT')
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="TEACHER">Teachers Only (Restricted to Teachers Panel)</option>
                        <option value="STUDENT">Students (Visible in Student Hub & Public Vault)</option>
                        <option value="PARENT">Parents & Families (Public Vault)</option>
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Short Description *
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={uploadDesc}
                        onChange={(e) => setUploadDesc(e.target.value)}
                        placeholder="Explain briefly what this file is for..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Option A: Upload File Straight to Google Drive
                      </label>
                      <input
                        type="file"
                        onChange={(e) => setUploadFileObj(e.target.files?.[0] ?? null)}
                        className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#0F1D3A] file:text-white hover:file:bg-[#172A52]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Option B: Or Paste an Existing Google Drive / Web Link
                      </label>
                      <input
                        type="url"
                        value={uploadManualUrl}
                        onChange={(e) => setUploadManualUrl(e.target.value)}
                        placeholder="https://drive.google.com/..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Arabic Title (Optional)
                      </label>
                      <input
                        type="text"
                        dir="rtl"
                        value={uploadTitleAr}
                        onChange={(e) => setUploadTitleAr(e.target.value)}
                        placeholder="العنوان بالعربية (اختياري)"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={uploadingFile}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-[#EAD7A4]" />
                      <span>
                        {uploadingFile ? 'Uploading...' : 'Upload & Publish File'}
                      </span>
                    </button>
                  </div>
                </form>

                {/* Step 3: Upload / Archive a Student's Project File into Admin Google Drive */}
                <form
                  onSubmit={handleArchiveStudentProjectToDrive}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      Upload a Student Project Straight to Your Google Drive
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Pick any student submission and upload their project file (.zip, .sb3, .py, .pdf, .mp4, etc.) directly into their school&apos;s Google Drive folder. The Google Drive link is automatically attached for the Judges Panel.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Select Student Submission *
                      </label>
                      <select
                        value={archiveSubId}
                        onChange={(e) => setArchiveSubId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Choose a submitted project...</option>
                        {submissions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.campusCode} · {s.pupilName} ({s.standardFilename})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Project File to Upload *
                      </label>
                      <input
                        type="file"
                        onChange={(e) => setArchiveFileObj(e.target.files?.[0] ?? null)}
                        className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#0F1D3A] file:text-white"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={archivingProject}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                    >
                      <HardDrive className="w-4 h-4 text-[#EAD7A4]" />
                      <span>
                        {archivingProject ? 'Uploading to Drive...' : 'Upload Project & Link for Judges'}
                      </span>
                    </button>
                  </div>
                </form>

                {/* Published Files List */}
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                  <div className="p-4 bg-[#F8FAFC] flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#0F1D3A]">
                      Uploaded Files Library ({resources.length})
                    </h3>
                  </div>
                  {resources.map((res) => (
                    <div key={res.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F1D3A]">
                          {res.title}{' '}
                          <span className="font-mono text-[11px] text-[#A87B0A]">
                            · {res.audience} · {res.format}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">{res.desc}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isSafeHttpUrl(res.driveUrl) && (
                          <a
                            href={res.driveUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteResource(res)}
                          className="p-2 text-slate-400 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {resources.length === 0 && (
                    <p className="p-6 text-center text-xs text-slate-500">
                      No custom files uploaded yet. Use the upload form above to add files for teachers or students.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* ==================== MODULE 6: PARENT CONTACT & MICROSOFT MAILBOX ==================== */}
            {activeMod === 'parents_mail' && (
              <div className="space-y-6">
                {/* Official Microsoft Account Card */}
                <form
                  onSubmit={(e) => void handleSaveCommsConfig(e)}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#A87B0A]">
                        Linked Microsoft 365 Competition Mailbox
                      </p>
                      <h2 className="font-serif text-xl font-bold text-[#0F1D3A] mt-0.5">
                        {commsConfig.officialEmail}
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        All parent emails launch directly inside Microsoft Outlook Web ready to send from your official school mailbox, and are logged below.
                      </p>
                    </div>
                    <a
                      href="https://outlook.office.com/mail/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB]"
                    >
                      <Mail className="w-4 h-4 text-[#A87B0A]" />
                      <span>Open Outlook Inbox</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Official Microsoft Email Address
                      </label>
                      <input
                        type="email"
                        value={commsConfig.officialEmail}
                        onChange={(e) =>
                          setCommsConfig((prev) => ({ ...prev, officialEmail: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Office Sender Name
                      </label>
                      <input
                        type="text"
                        value={commsConfig.senderName}
                        onChange={(e) =>
                          setCommsConfig((prev) => ({ ...prev, senderName: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Standard Email Signature
                      </label>
                      <textarea
                        rows={3}
                        value={commsConfig.signatureText}
                        onChange={(e) =>
                          setCommsConfig((prev) => ({ ...prev, signatureText: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingCommsConfig}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-[#EAD7A4]" />
                      <span>{savingCommsConfig ? 'Saving...' : 'Save Mailbox Settings'}</span>
                    </button>
                  </div>
                </form>

                {/* Parent Outreach Composer */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                        Contact Parents via Microsoft Outlook
                      </h2>
                      <p className="text-xs text-slate-600">
                        Choose a quick Easy British English template or write your own message to one parent, a whole school, Top 5 finalists, or all registered families.
                      </p>
                    </div>
                  </div>

                  {/* Quick Templates */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500">Quick Templates:</span>
                    {[
                      { id: 'welcome', label: 'Witness ID Approved' },
                      { id: 'reminder', label: '72-Hour Reminder' },
                      { id: 'finalist', label: 'Top 5 Finalist News' },
                      { id: 'gala', label: 'Grand Finale Invite' },
                    ].map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() =>
                          applyParentTemplate(tpl.id as 'welcome' | 'reminder' | 'finalist' | 'gala')
                        }
                        className="px-3 py-1.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        Recipient Group
                      </label>
                      <select
                        value={mailAudience}
                        onChange={(e) =>
                          setMailAudience(
                            e.target.value as
                              | 'single_parent'
                              | 'campus_parents'
                              | 'finalists'
                              | 'all_parents',
                          )
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="single_parent">Single Parent Email</option>
                        <option value="campus_parents">All Parents at One Newton School</option>
                        <option value="finalists">Top 5 Finalists &amp; Winners Parents</option>
                        <option value="all_parents">All Registered Parents ({parentContacts.length})</option>
                      </select>
                    </div>

                    {mailAudience === 'single_parent' && (
                      <div>
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                          Parent Email Address
                        </label>
                        <input
                          type="email"
                          value={mailSingleRecipient}
                          onChange={(e) => setMailSingleRecipient(e.target.value)}
                          placeholder="parent@example.com"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                    )}

                    {mailAudience === 'campus_parents' && (
                      <div>
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                          Select Newton School
                        </label>
                        <select
                          value={mailCampus}
                          onChange={(e) => setMailCampus(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          {NEWTON_SCHOOLS.map((s) => (
                            <option key={s.code} value={s.code}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="text-xs text-slate-600 bg-[#F8FAFC] border border-slate-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Matched recipients: <strong>{targetRecipients.length}</strong> parent email(s)
                    </span>
                    {targetRecipients.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(
                            targetRecipients.map((r) => r.email).join('; '),
                          );
                          showToast('Copied parent email list for BCC.', 'success');
                        }}
                        className="inline-flex items-center gap-1.5 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy BCC List</span>
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">Subject *</label>
                    <input
                      type="text"
                      value={mailSubject}
                      onChange={(e) => setMailSubject(e.target.value)}
                      placeholder="Subject line..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">Message *</label>
                    <textarea
                      rows={6}
                      value={mailBody}
                      onChange={(e) => setMailBody(e.target.value)}
                      placeholder="Write your parent update in clear British English..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => void handleDispatchParentEmail('mailto')}
                      className="px-4 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      Mail App
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDispatchParentEmail('microsoft_outlook')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#A87B0A]" />
                      <span>Microsoft Outlook</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDispatchParentEmail('gmail')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                    >
                      <Send className="w-4 h-4 text-[#EAD7A4]" />
                      <span>Send via Gmail ({GMAIL_SENDER_NAME})</span>
                    </button>
                  </div>
                </div>

                {/* Outreach History Log */}
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                  <div className="p-4 bg-[#F8FAFC]">
                    <h3 className="text-sm font-bold text-[#0F1D3A]">
                      Parent Contact History ({outreachLogs.length})
                    </h3>
                  </div>
                  {outreachLogs.map((log) => (
                    <div key={log.id} className="p-4 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#0F1D3A]">{log.subject}</span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {log.recipientEmail} · {log.channel.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">{log.bodyPreview}</p>
                    </div>
                  ))}
                  {outreachLogs.length === 0 && (
                    <p className="p-6 text-center text-xs text-slate-500">
                      No parent emails dispatched yet.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* ==================== MODULE 7: NEWS, TIMELINE & HOST TASKS ==================== */}
            {activeMod === 'comms_timeline' && (
              <div className="space-y-6">
                {/* 4-Stage Public Timeline Editor */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                        Competition Timeline (4 Key Stages)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Updates publish straight to the Home Hub, Student Hub, and Ceremony Consent Form.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingSchedule}
                      onClick={() => void handleSaveSchedule()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-[#EAD7A4]" />
                      <span>{savingSchedule ? 'Publishing...' : 'Publish Timeline'}</span>
                    </button>
                  </div>
                  <div className="divide-y divide-slate-200">
                    {getPublicTimelineStages(draftPhases).map((stage) => {
                      const idx = draftPhases.findIndex((p) => p.num === stage.phaseNum);
                      if (idx === -1 || !PUBLIC_STAGE_PHASE_NUMS.includes(stage.phaseNum)) return null;
                      const phase = draftPhases[idx];
                      return (
                        <div key={stage.step} className="p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                          <div className="md:col-span-5">
                            <p className="font-mono text-[11px] font-semibold text-[#A87B0A]">
                              STEP {stage.step}
                            </p>
                            <p className="text-sm font-semibold text-[#0F1D3A]">{stage.name}</p>
                          </div>
                          <div className="md:col-span-4">
                            <input
                              type="text"
                              value={phase.date}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftPhases((prev) =>
                                  prev.map((p, i) => (i === idx ? { ...p, date: val } : p)),
                                );
                              }}
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div className="md:col-span-3">
                            <select
                              value={phase.status}
                              onChange={(e) => {
                                const status = e.target.value as PhaseItem['status'];
                                setDraftPhases((prev) =>
                                  prev.map((p, i) => (i === idx ? { ...p, status } : p)),
                                );
                              }}
                              className="w-full px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                            >
                              <option value="completed">Completed</option>
                              <option value="in-progress">In Progress</option>
                              <option value="upcoming">Upcoming</option>
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Live Competition News Broadcaster — Rich Text Editor */}
                <form
                  onSubmit={(e) => void handlePublishAnnouncement(e)}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
                >
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      Broadcast News to Students &amp; Teachers
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Format notices with bold, italics, headings, bullet lists, callout boxes, and safe web links. Published notices appear live in the Student Hub and Teachers Panel.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#0F1D3A]">
                        Headline (English) <span className="text-[#A87B0A]">*</span>
                      </label>
                      <input
                        type="text"
                        value={annTitle}
                        onChange={(e) => setAnnTitle(e.target.value)}
                        placeholder="e.g. Submission Window Now Open Across All 10 Schools"
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#0F1D3A]">
                        Headline in Arabic (Optional)
                      </label>
                      <input
                        type="text"
                        dir="rtl"
                        value={annTitleAr}
                        onChange={(e) => setAnnTitleAr(e.target.value)}
                        placeholder="العنوان بالعربية (اختياري)"
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <RichTextEditor
                      label="Announcement Body (English)"
                      required
                      value={annBody}
                      onChange={setAnnBody}
                      placeholder="Write your notice here — use the toolbar above for bold, headings, lists, highlight boxes, or links..."
                      dir="ltr"
                      rows={5}
                    />
                    <RichTextEditor
                      label="Announcement Body in Arabic (Optional)"
                      value={annBodyAr}
                      onChange={setAnnBodyAr}
                      placeholder="اكتب تفاصيل الإعلان بالعربية واستخدم شريط التنسيق أعلاه..."
                      dir="rtl"
                      rows={5}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-3">
                      <select
                        value={annCat}
                        onChange={(e) => setAnnCat(e.target.value as AnnouncementCategory)}
                        className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="update">General Update</option>
                        <option value="deadline">Deadline Notice</option>
                        <option value="workshop">Workshop</option>
                        <option value="gala">Grand Finale</option>
                      </select>
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={annPinned}
                          onChange={(e) => setAnnPinned(e.target.checked)}
                        />
                        <Pin className="w-3.5 h-3.5 text-[#A87B0A]" />
                        <span>Pin to top</span>
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={publishingAnn}
                      className="px-5 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                    >
                      {publishingAnn ? 'Publishing...' : 'Publish Notice'}
                    </button>
                  </div>

                  {announcements.length > 0 && (
                    <div className="pt-4 border-t border-slate-100 space-y-2.5">
                      <p className="text-xs font-semibold text-[#0F1D3A]">
                        Recently Published Notices ({announcements.length})
                      </p>
                      {announcements.slice(0, 6).map((a) => (
                        <div
                          key={a.id}
                          className="p-3.5 bg-[#F8FAFC] border border-slate-200 rounded-lg flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-xs font-bold text-[#0F1D3A]">
                              {a.pinned && <Pin className="w-3 h-3 text-[#A87B0A] inline mr-1" />}
                              {a.title}
                            </p>
                            <RichTextRenderer
                              content={a.body}
                              className="text-xs text-slate-600"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => void deleteDoc(doc(db, 'announcements', a.id))}
                            className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer shrink-0"
                            title="Delete notice"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </form>

                {/* Google Slides Ceremony Deck, Google Calendar Milestones & Google Tasks Host Checklist */}
                <WorkspaceProductivityStudio mode="admin" submissions={submissions} />

                {/* Campus Computing Coordinators Directory & Hall of Witnesses Showcase Manager */}
                <AdminDirectoryShowcaseManager submissions={submissions} />

                {/* Host School Tasks */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                    Host School Operations Checklist (NIS-WESTBAY &amp; NIA-LUSAIL)
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(['NISWB', 'NIAL'] as const).map((campus) => (
                      <div key={campus} className="space-y-2">
                        <p className="text-xs font-semibold text-[#A87B0A]">
                          {campus === 'NISWB'
                            ? 'NIS-WESTBAY — Lead Curriculum & Print'
                            : 'NIA-LUSAIL — Grand Finale Auditorium'}
                        </p>
                        {DEFAULT_HOST_TASKS.filter((task) => task.campusCode === campus).map((task) => {
                          const checked = Boolean(hostTasksDone[task.code]);
                          return (
                            <label
                              key={task.code}
                              className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 text-xs cursor-pointer hover:bg-slate-50"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => void handleToggleHostTask(task.code, campus, task.text)}
                                className="mt-0.5"
                              />
                              <span className={checked ? 'line-through text-slate-400' : 'text-slate-700'}>
                                <strong className="font-mono mr-1">{task.code}</strong>
                                {lang === 'ar' ? task.textAr : task.text}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ==================== MODULE 8: REPORTS & EXPORTS ==================== */}
            {activeMod === 'reports' && (
              <div className="space-y-6">
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                        Executive Competition Reports &amp; Data Exports
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Print a clean leadership report, save a snapshot directly to your Google Drive, or download CSV spreadsheets for Microsoft Excel.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => triggerPrint('report')}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#EAD7A4]" />
                        <span>Print A4 Executive Report</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingDriveReport}
                        onClick={handleSaveReportToDrive}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] disabled:opacity-50 cursor-pointer"
                      >
                        <HardDrive className="w-3.5 h-3.5 text-[#A87B0A]" />
                        <span>{savingDriveReport ? 'Saving...' : 'Save Report to Google Drive'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        exportCsv(
                          'students_register',
                          ['Pupil Name', 'Username', 'School', 'Year', 'Key Stage', 'Category', 'Quest', 'Witness Serial', 'Parent Name', 'Parent Email', 'Parent Phone'],
                          students.map((s) => [
                            s.pupilName,
                            s.username,
                            s.campusCode,
                            s.yearGroup,
                            s.keyStage,
                            s.categoryNum,
                            s.questId,
                            s.witnessSerial,
                            s.parentName,
                            s.parentEmail,
                            s.parentPhone,
                          ]),
                        )
                      }
                      className="p-4 rounded-lg border border-slate-200 hover:border-[#0F1D3A] text-start space-y-1 cursor-pointer"
                    >
                      <p className="inline-flex items-center gap-2 text-xs font-bold text-[#0F1D3A]">
                        <Download className="w-3.5 h-3.5 text-[#A87B0A]" />
                        Students Register (CSV)
                      </p>
                      <p className="text-[11px] text-slate-500">{students.length} registered pupils &amp; parents</p>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        exportCsv(
                          'staff_teachers_judges',
                          ['Name', 'Email', 'Role', 'Campus', 'Status', 'Assigned Categories'],
                          facultyList.map((f) => [
                            f.displayName,
                            f.email,
                            f.role,
                            f.campusCode,
                            f.status ?? 'active',
                            (f.assignedCategories || []).join(' '),
                          ]),
                        )
                      }
                      className="p-4 rounded-lg border border-slate-200 hover:border-[#0F1D3A] text-start space-y-1 cursor-pointer"
                    >
                      <p className="inline-flex items-center gap-2 text-xs font-bold text-[#0F1D3A]">
                        <Download className="w-3.5 h-3.5 text-[#A87B0A]" />
                        Teachers &amp; Judges (CSV)
                      </p>
                      <p className="text-[11px] text-slate-500">{facultyList.length} staff accounts</p>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        exportCsv(
                          'project_submissions',
                          ['Pupil', 'School', 'Category', 'Quest', 'Filename', 'Project URL', 'Moderation', 'Judging Stage'],
                          submissions.map((s) => [
                            s.pupilName,
                            s.campusCode,
                            s.categoryNum,
                            s.questId,
                            s.standardFilename,
                            s.projectUrl,
                            s.moderationStatus,
                            s.judgingStage ?? 'submitted',
                          ]),
                        )
                      }
                      className="p-4 rounded-lg border border-slate-200 hover:border-[#0F1D3A] text-start space-y-1 cursor-pointer"
                    >
                      <p className="inline-flex items-center gap-2 text-xs font-bold text-[#0F1D3A]">
                        <Download className="w-3.5 h-3.5 text-[#A87B0A]" />
                        Submitted Projects (CSV)
                      </p>
                      <p className="text-[11px] text-slate-500">{submissions.length} submissions &amp; Drive links</p>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        exportCsv(
                          'judging_scores',
                          ['Round', 'Category', 'Pupil', 'School', 'Quest', 'Heritage/25', 'Technical/35', 'Design/25', 'Integrity/15', 'Total/100', 'Judge'],
                          scores.map((sc) => [
                            sc.round ?? 1,
                            sc.categoryNum,
                            sc.pupilName,
                            sc.campusCode,
                            sc.questId,
                            sc.heritage,
                            sc.technical,
                            sc.designUx,
                            sc.integrity,
                            sc.total,
                            sc.judgeName,
                          ]),
                        )
                      }
                      className="p-4 rounded-lg border border-slate-200 hover:border-[#0F1D3A] text-start space-y-1 cursor-pointer"
                    >
                      <p className="inline-flex items-center gap-2 text-xs font-bold text-[#0F1D3A]">
                        <Download className="w-3.5 h-3.5 text-[#A87B0A]" />
                        Judging Marks (CSV)
                      </p>
                      <p className="text-[11px] text-slate-500">{scores.length} Round 1 &amp; Final mark sheets</p>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        exportCsv(
                          'ceremony_consents',
                          ['Student', 'School', 'Year', 'Parent', 'Media Release', 'Medical', 'Medical Details', 'Status', 'Signed Date'],
                          consents.map((c) => [
                            c.studentName,
                            c.campusCode,
                            c.yearGroup,
                            c.parentName,
                            c.mediaRelease ? 'Yes' : 'No',
                            c.medicalStatus,
                            c.medicalDetails,
                            c.status,
                            c.signedDate,
                          ]),
                        )
                      }
                      className="p-4 rounded-lg border border-slate-200 hover:border-[#0F1D3A] text-start space-y-1 cursor-pointer"
                    >
                      <p className="inline-flex items-center gap-2 text-xs font-bold text-[#0F1D3A]">
                        <Download className="w-3.5 h-3.5 text-[#A87B0A]" />
                        Ceremony Consents (CSV)
                      </p>
                      <p className="text-[11px] text-slate-500">{consents.length} signed forms &amp; medical list</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const snapshot = {
                          exportedAt: new Date().toISOString(),
                          officialEmail: commsConfig.officialEmail,
                          students,
                          faculty: facultyList,
                          witnessIds: witnessList,
                          submissions,
                          scores,
                          consents,
                          resources,
                          outreachLogs,
                        };
                        downloadTextFile(
                          `newton_competition_full_backup_${new Date().toISOString().slice(0, 10)}.json`,
                          JSON.stringify(snapshot, null, 2),
                          'application/json',
                        );
                        showToast('Full JSON competition backup downloaded.', 'success');
                      }}
                      className="p-4 rounded-lg border border-slate-200 hover:border-[#0F1D3A] text-start space-y-1 cursor-pointer"
                    >
                      <p className="inline-flex items-center gap-2 text-xs font-bold text-[#0F1D3A]">
                        <Database className="w-3.5 h-3.5 text-[#A87B0A]" />
                        Full Archive Backup (JSON)
                      </p>
                      <p className="text-[11px] text-slate-500">Complete competition records snapshot</p>
                    </button>
                  </div>

                  {/* Live Visual Analytics Suite (Charts, Funnels & Donuts) */}
                  <div className="pt-2">
                    <CompetitionAnalyticsCharts
                      students={students}
                      faculty={facultyList}
                      witnessIds={witnessList}
                      submissions={submissions}
                      scores={scores}
                      consents={consents}
                    />
                  </div>

                  {/* Live Plain-Text Executive Report Preview */}
                  <div>
                    <p className="text-xs font-semibold text-[#0F1D3A] mb-2">
                      Plain-Text Executive Summary (Saved to Google Drive)
                    </p>
                    <pre className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs font-mono text-slate-700 overflow-x-auto whitespace-pre-wrap">
                      {buildExecutiveSummaryMarkdown()}
                    </pre>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== MODULE 9: ADMIN AUDIT LOG ==================== */}
            {activeMod === 'audit' && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200">
                  <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                    Admin Activity &amp; Audit Log ({adminLogs.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Automatic record of account creations, password resets, deletions, Drive uploads, and approvals.
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  {adminLogs.map((log) => (
                    <div key={log.id} className="p-4 flex flex-wrap items-start justify-between gap-2 text-xs">
                      <div>
                        <p className="font-semibold text-[#0F1D3A]">
                          <span className="font-mono uppercase text-[11px] text-[#A87B0A] mr-2">
                            {log.actionType.replace(/_/g, ' ')}
                          </span>
                          {log.targetLabel}
                        </p>
                        <p className="text-slate-600 mt-0.5">{log.details}</p>
                      </div>
                      <span className="text-[11px] text-slate-500 shrink-0">
                        By {log.actorName}
                        {log.createdAt?.seconds
                          ? ` · ${new Date(log.createdAt.seconds * 1000).toLocaleString('en-GB')}`
                          : ''}
                      </span>
                    </div>
                  ))}
                  {adminLogs.length === 0 && (
                    <p className="p-8 text-center text-sm text-slate-500">
                      No administrative activity recorded yet.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full Request Inspection Modal (Approvals & Requests) */}
      <RequestInspectionModal
        request={inspectedRequest}
        scores={scores}
        onClose={() => setInspectedRequest(null)}
        onUpdateWitness={handleUpdateWitnessStatus}
        onUpdateSubmission={handleUpdateSubmissionModeration}
        onVerifyConsent={handleVerifyConsent}
        onPrintConsent={(c) => triggerPrint('consent', c)}
        onPrintWitness={(w) => triggerPrint('witness', undefined, w)}
        onEmailParent={(email, name, subject, body) => {
          setMailAudience('single_parent');
          setMailSingleRecipient(email);
          setMailSingleName(name);
          setMailSubject(subject);
          setMailBody(body);
          setActiveMod('parents_mail');
        }}
        onArchiveToDrive={(subId) => {
          setArchiveSubId(subId);
          setActiveMod('drive');
        }}
      />

      {/* Role-Specific Teacher / Judge Welcome Email Modal */}
      <StaffWelcomeEmailModal
        draft={welcomeEmailDraft}
        officialEmail={commsConfig.officialEmail}
        gmailConnected={driveConnected}
        onClose={() => setWelcomeEmailDraft(null)}
        onCopy={(txt) => {
          void navigator.clipboard.writeText(txt);
          showToast('Welcome email copied to clipboard.', 'success');
        }}
        onSendViaGmail={async (draft, subject, body) => {
          const token = await ensureWorkspaceToken();
          if (!token) return;
          await sendGmailAsTheWitnesses({
            accessToken: token,
            to: draft.email,
            subject,
            plainText: body,
            htmlBody: buildBrandedHtmlEmail({
              subject,
              bodyText: body,
              categoryKicker: 'WELCOME TO THE WITNESSES · STAFF ONBOARDING',
              actionUrl: draft.resetLink24h || (typeof window !== 'undefined' ? window.location.origin : undefined),
              actionLabel: draft.resetLink24h ? 'Set Your Password (24-Hour Link)' : 'Open Staff Portal',
            }),
            replyTo: commsConfig.officialEmail,
            senderEmail: user?.email || GMAIL_SENDER_EMAIL,
          });
          if (user) {
            try {
              await addDoc(collection(db, 'parent_outreach_logs'), {
                recipientEmail: draft.email.slice(0, 240),
                recipientName: `${draft.name} (${draft.role})`.slice(0, 120),
                campusCode: draft.campusCode,
                audience: 'single_parent',
                subject: subject.slice(0, 160),
                bodyPreview: body.slice(0, 600),
                channel: 'gmail',
                sentByUid: user.uid,
                sentByName: (facultyProfile?.displayName || 'Competition Admin').slice(0, 100),
                createdAt: serverTimestamp(),
              });
              await recordAudit(
                'staff_welcome_email',
                `${draft.name} (${draft.role})`,
                `Sent role-tailored welcome email via Gmail (${GMAIL_SENDER_NAME} <${GMAIL_SENDER_EMAIL}>) to ${draft.email}.`,
              );
            } catch {
              // Non-blocking audit log
            }
          }
          showToast(`Welcome email sent via Gmail from The Witnesses to ${draft.email}!`, 'success');
        }}
        onLogSent={async (draft, subject, body, channel = 'microsoft_outlook') => {
          if (!user) return;
          try {
            await addDoc(collection(db, 'parent_outreach_logs'), {
              recipientEmail: draft.email.slice(0, 240),
              recipientName: `${draft.name} (${draft.role})`.slice(0, 120),
              campusCode: draft.campusCode,
              audience: 'single_parent',
              subject: subject.slice(0, 160),
              bodyPreview: body.slice(0, 600),
              channel,
              sentByUid: user.uid,
              sentByName: (facultyProfile?.displayName || 'Competition Admin').slice(0, 100),
              createdAt: serverTimestamp(),
            });
            await recordAudit(
              'staff_welcome_email',
              `${draft.name} (${draft.role})`,
              `Prepared role-tailored welcome email to ${draft.email}.`,
            );
          } catch {
            // Non-blocking audit log
          }
        }}
        onSendPasswordReset={async (email) => {
          await sendAccountPasswordReset(email);
          await recordAudit('password_reset', email, `Sent password setup link to ${email}.`);
          showToast(`Password setup email sent to ${email}.`, 'success');
        }}
      />

      {/* Accessible Confirmation Modal for Destructive & Google Drive Actions */}
      <ConfirmDialog
        open={Boolean(confirmModal?.open)}
        title={confirmModal?.title ?? ''}
        description={confirmModal?.description ?? ''}
        items={confirmModal?.items}
        confirmLabel={confirmModal?.confirmLabel ?? 'Confirm'}
        tone={confirmModal?.tone ?? 'primary'}
        busy={confirmBusy}
        onConfirm={() => void runConfirmed()}
        onCancel={() => setConfirmModal(null)}
      />
    </div>
  );
}
