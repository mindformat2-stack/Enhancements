import type { KeyStage, PhaseItem } from '../data/competitionData';

export type PortalView =
  | 'hub'
  | 'student'
  | 'quests'
  | 'gala'
  | 'parents'
  | 'resources'
  | 'faculty'
  | 'admin'
  | 'teacher'
  | 'judge';

export type GalaHubTab = 'visit' | 'programme' | 'showcase';

export type WitnessStatus = 'submitted' | 'revision_requested' | 'verified' | 'printed' | 'dispatched';
export type ModerationStatus = 'pending' | 'approved' | 'revision_requested';
export type JudgingStage = 'submitted' | 'finalist_top5' | 'winner_1st' | 'winner_2nd' | 'winner_3rd';
export type KanbanStatus = 'todo' | 'in_progress' | 'done';
export type AnnouncementCategory = 'update' | 'deadline' | 'workshop' | 'gala';

export interface FacultyMemberRecord {
  uid: string;
  email: string;
  displayName: string;
  campusCode: string;
  role: 'admin' | 'judge' | 'teacher';
  status?: 'active' | 'suspended' | 'archived';
  assignedCategories?: number[];
  addedBy: string;
  createdAt?: { seconds?: number; toDate?: () => Date } | null;
}

export interface StudentProfileRecord {
  uid: string;
  username: string;
  registeredEmail?: string;
  pupilName: string;
  campusCode: string;
  keyStage: KeyStage;
  yearGroup: string;
  categoryNum: number;
  questId: string;
  witnessSerial: string;
  photoDataUrl: string;
  parentName: string;
  parentEmail: string;
  parentPhone: string;
  termsAccepted: boolean;
  parentConsentApproved: boolean;
  teamId: string;
  milestones: boolean[];
  bio: string;
  ceremonyInvited?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectTeamRecord {
  id: string;
  inviteCode: string;
  name: string;
  campusCode: string;
  questId: string;
  leaderUid: string;
  memberUids: string[];
  memberNames: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamTaskRecord {
  id: string;
  title: string;
  description: string;
  status: KanbanStatus;
  assigneeName: string;
  priority: 'normal' | 'high';
  dueLabel: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessageRecord {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole: 'student' | 'faculty';
  text: string;
  createdAt?: { seconds?: number; toDate?: () => Date } | null;
}

export interface TeacherThreadRecord {
  id: string;
  studentUid: string;
  studentName: string;
  campusCode: string;
  questId: string;
  topic: string;
  lastMessagePreview: string;
  status: 'open' | 'resolved';
  createdAt?: unknown;
  updatedAt?: { seconds?: number; toDate?: () => Date } | null;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  titleAr: string;
  body: string;
  bodyAr: string;
  category: AnnouncementCategory;
  pinned: boolean;
  authorName: string;
  createdBy: string;
  createdAt?: { seconds?: number; toDate?: () => Date } | null;
}

export interface WitnessIdRecord {
  id: string;
  serial: string;
  ownerUid: string;
  pupilName: string;
  yearGroup: string;
  keyStage: KeyStage;
  campusCode: string;
  categoryNum: number;
  questId: string;
  parentName: string;
  parentEmail: string;
  parentPhone: string;
  photoDataUrl: string;
  consentAccepted: boolean;
  status: WitnessStatus;
  reviewNote?: string;
  reviewedBy?: string;
  batchLabel?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubmissionRecord {
  id: string;
  ownerUid: string;
  witnessSerial: string;
  pupilName: string;
  campusCode: string;
  keyStage: KeyStage;
  categoryNum: number;
  questId: string;
  projectTitle?: string;
  standardFilename: string;
  projectUrl: string;
  driveFileId?: string;
  walkthroughUrl: string;
  logbookSummary: string;
  moderationStatus: ModerationStatus;
  moderatorNotes: string;
  judgingStage?: JudgingStage;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RubricScoreRecord {
  id: string;
  submissionId: string;
  witnessSerial: string;
  pupilName: string;
  campusCode: string;
  categoryNum: number;
  questId: string;
  round?: 1 | 2;
  heritage: number;
  technical: number;
  designUx: number;
  integrity: number;
  total: number;
  tier: string;
  remarks: string;
  judgeUid: string;
  judgeName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LogbookRecord {
  id: string;
  ownerUid: string;
  pupilName: string;
  campusCode: string;
  questId: string;
  observations: string;
  reflection: string;
  bibliography: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupplementaryResourceRecord {
  id: string;
  title: string;
  titleAr: string;
  desc: string;
  descAr: string;
  audience: 'STUDENT' | 'PARENT' | 'TEACHER';
  format: string;
  driveUrl: string;
  driveFileId?: string;
  restricted: boolean;
  createdBy: string;
  createdAt?: unknown;
}

export interface HostTaskRecord {
  id: string;
  campusCode: 'NISWB' | 'NIAL';
  code: string;
  text: string;
  done: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface ScheduleConfigDoc {
  phases: PhaseItem[];
  updatedBy: string;
  updatedAt?: unknown;
}

export interface DriveFolderRef {
  folderId: string;
  folderUrl: string;
}

export interface DriveSkillCategoryFolderRef extends DriveFolderRef {
  keyStages?: Record<string, DriveFolderRef>;
}

export interface DriveCategoryFolderRef extends DriveFolderRef {
  quests?: Record<string, DriveFolderRef>;
}

export interface DriveCampusFolderRef extends DriveFolderRef {
  skillCategories?: Record<string, DriveSkillCategoryFolderRef>;
  categories?: Record<string, DriveCategoryFolderRef>;
}

export interface DriveVaultConfig {
  rootFolderId: string;
  rootFolderUrl: string;
  teacherFolderId: string;
  teacherFolderUrl: string;
  studentFolderId: string;
  studentFolderUrl: string;
  parentFolderId?: string;
  parentFolderUrl?: string;
  projectsFolderId: string;
  projectsFolderUrl: string;
  reportsFolderId: string;
  reportsFolderUrl: string;
  campusFolders: Record<string, DriveCampusFolderRef>;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface CommunicationsConfig {
  officialEmail: string;
  senderName: string;
  organisationName: string;
  signatureText: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface ParentOutreachRecord {
  id: string;
  recipientEmail: string;
  recipientName: string;
  campusCode: string;
  audience: 'single_parent' | 'campus_parents' | 'finalists' | 'all_parents';
  subject: string;
  bodyPreview: string;
  channel: 'gmail' | 'microsoft_outlook' | 'mailto' | 'portal_notice';
  sentByUid: string;
  sentByName: string;
  createdAt?: { seconds?: number; toDate?: () => Date } | null;
}

export interface AdminLogRecord {
  id: string;
  actionType:
    | 'staff_created'
    | 'staff_updated'
    | 'staff_deleted'
    | 'student_deleted'
    | 'password_reset'
    | 'file_uploaded'
    | 'drive_vault_setup'
    | 'judging_advanced'
    | 'parent_contacted'
    | 'approval_updated'
    | 'staff_welcome_email';
  targetLabel: string;
  details: string;
  actorUid: string;
  actorName: string;
  createdAt?: { seconds?: number; toDate?: () => Date } | null;
}

export type MedicalDeclarationStatus = 'clear' | 'specified';
export type CeremonyConsentStatus = 'acknowledged' | 'teacher_verified';

export interface CeremonyConsentRecord {
  id: string;
  ownerUid: string;
  studentName: string;
  campusCode: string;
  yearGroup: string;
  witnessSerial: string;
  eventTitle: string;
  eventDate: string;
  attendancePermission: boolean;
  mediaRelease: boolean;
  medicalStatus: MedicalDeclarationStatus;
  medicalDetails: string;
  transportationAck: boolean;
  parentName: string;
  signatureName: string;
  signedDate: string;
  status: CeremonyConsentStatus;
  verifiedBy?: string;
  teacherNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PasswordResetAccountType = 'student' | 'teacher' | 'judge';
export type PasswordResetStatus = 'pending' | 'resolved';

export interface PasswordResetRequestRecord {
  id: string;
  accountType: PasswordResetAccountType;
  identifier: string;
  fullName: string;
  campusCode: string;
  contactEmail: string;
  note: string;
  status: PasswordResetStatus;
  resolvedBy?: string;
  resolutionNote?: string;
  createdAt?: { seconds?: number; toDate?: () => Date } | null;
  updatedAt?: { seconds?: number; toDate?: () => Date } | null;
}

export interface CampusCoordinatorEntry {
  campusCode: string;
  coordinatorName: string;
  roleTitle: string;
  email: string;
  officeHours?: string;
}

export interface CoordinatorsConfigDoc {
  entries: Record<string, CampusCoordinatorEntry>;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface ShowcaseWinnerEntry {
  id: string;
  edition: '5th' | '4th';
  rank: '1st' | '2nd' | '3rd' | 'Finalist';
  pupilName: string;
  campusCode: string;
  keyStage: KeyStage;
  categoryNum: number;
  questId: string;
  projectTitle: string;
  summary: string;
  projectUrl?: string;
}

export interface ShowcaseConfigDoc {
  resultsLive: boolean;
  headline: string;
  headlineAr: string;
  winners: ShowcaseWinnerEntry[];
  updatedBy: string;
  updatedAt?: unknown;
}


