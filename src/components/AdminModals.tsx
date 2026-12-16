import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  IdCard,
  KeyRound,
  Mail,
  Printer,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { CATEGORIES, NEWTON_SCHOOLS, QUESTS } from '../data/competitionData';
import { ModalPortal } from './ModalPortal';
import { WitnessIdCard } from './WitnessIdCard';
import { PrintableConsentDocument } from './PrintableConsentDocument';
import type {
  CeremonyConsentRecord,
  ModerationStatus,
  RubricScoreRecord,
  SubmissionRecord,
  WitnessIdRecord,
  WitnessStatus,
} from '../types/portal';

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function buildOutlookWebComposeUrl(to: string, subject: string, body: string): string {
  const params = new URLSearchParams();
  if (to) params.set('to', to);
  params.set('subject', subject);
  params.set('body', body);
  return `https://outlook.office.com/mail/deeplink/compose?${params.toString()}`;
}

export interface WelcomeEmailDraft {
  name: string;
  email: string;
  role: 'teacher' | 'judge' | 'admin';
  campusCode: string;
  assignedCategories?: number[];
  temporaryPassword?: string;
  resetLink24h?: string;
  recoveryCode?: string;
  subject: string;
  body: string;
  autoResetSent?: boolean;
}

export function buildStaffWelcomeEmail(params: {
  name: string;
  email: string;
  role: 'teacher' | 'judge' | 'admin';
  campusCode: string;
  assignedCategories?: number[];
  temporaryPassword?: string;
  resetLink24h?: string;
  recoveryCode?: string;
  officialEmail: string;
  signatureText: string;
}): WelcomeEmailDraft {
  const school = NEWTON_SCHOOLS.find((s) => s.code === params.campusCode);
  const schoolLabel = school ? school.name : params.campusCode;
  const portalUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://witnesses.newtonschools.sch.qa';

  const passwordLine = params.resetLink24h
    ? `24-Hour Personal Password Setup Link (expires automatically after 24 hours or first use):\n  ${params.resetLink24h}${params.recoveryCode ? `\n- Backup Recovery Code: ${params.recoveryCode}` : ''}${params.temporaryPassword ? `\n- Temporary Sign-In Password: ${params.temporaryPassword}` : ''}`
    : params.temporaryPassword
      ? `Temporary Password: ${params.temporaryPassword}\n(For your security, please reset or update your password after signing in for the first time.)`
      : 'Password: Use the password set for your account, or click "Forgot password?" on the Staff Portals sign-in page to choose a new password straight away.';

  if (params.role === 'teacher') {
    const subject = `Welcome to the Teachers Panel — The 5th Annual Computing Competition (${schoolLabel})`;
    const body = [
      `Dear ${params.name},`,
      '',
      `Welcome to The Witnesses — The 5th Annual Computing Competition, hosted by Newton International School West Bay! Your School Teacher account has now been created and linked directly to ${schoolLabel}.`,
      '',
      'Your Sign-In Details:',
      `- Portal Link: ${portalUrl} (click "Staff Portals" in the top bar)`,
      `- Registered Email: ${params.email}`,
      `- Assigned School: ${schoolLabel}`,
      `- ${passwordLine}`,
      '',
      'What You Can Do in Your Teachers Panel:',
      `1. View every registered student from ${schoolLabel} along with their Witness ID, chosen quest, and parent contact details.`,
      '2. Check and approve your school’s Witness ID applications, project submissions, and ceremony parental consent forms.',
      '3. Open and download both Teacher-Only packs and Public Student/Parent guides ready for A4 printing.',
      '4. Reply directly to messages from your school’s students in real time.',
      '',
      `If you need any assistance at all, simply reply to ${params.officialEmail} or mind.format2@gmail.com.`,
      '',
      params.signatureText,
    ].join('\n');

    return {
      ...params,
      subject,
      body,
    };
  }

  if (params.role === 'judge') {
    const catList =
      params.assignedCategories && params.assignedCategories.length > 0
        ? params.assignedCategories
            .map((num) => {
              const c = CATEGORIES.find((cat) => cat.num === num);
              return c ? `Category ${c.num} (${c.ks} · ${c.name})` : `Category ${num}`;
            })
            .join(', ')
        : 'All 9 Competition Categories (KS1–KS4)';

    const subject = 'Welcome to the Judges Panel — The 5th Annual Computing Competition';
    const body = [
      `Dear ${params.name},`,
      '',
      'Thank you for joining the official Judges Panel for The Witnesses — The 5th Annual Computing Competition, hosted by Newton International School West Bay. Your Judge account is now active.',
      '',
      'Your Sign-In Details:',
      `- Portal Link: ${portalUrl} (click "Staff Portals" in the top bar)`,
      `- Registered Email: ${params.email}`,
      `- Home Campus (for impartiality flags): ${schoolLabel}`,
      `- Assigned Judging Categories: ${catList}`,
      `- ${passwordLine}`,
      '',
      'How Our Two-Round Judging Process Works:',
      '1. Round 1 Marking: Open each approved project link, walkthrough video, and Reflection Workbook summary, then score against the official 100-mark rubric (Heritage 25, Technical 35, Design 25, Reflection 15).',
      '2. Top 5 Shortlist: Once Round 1 is complete, the Judges Panel automatically ranks and filters the Top 5 projects in each category.',
      '3. Final Round & Top 3 Winners: Re-evaluate the Top 5 finalists per category to confirm the official 1st (Gold), 2nd (Silver), and 3rd (Bronze) winners.',
      '',
      `Please contact our competition office at ${params.officialEmail} if you have any questions.`,
      '',
      params.signatureText,
    ].join('\n');

    return {
      ...params,
      subject,
      body,
    };
  }

  const subject = 'Welcome to the Admin Portal — The 5th Annual Computing Competition';
  const body = [
    `Dear ${params.name},`,
    '',
    'Your Competition Administrator account has been created for The Witnesses — The 5th Annual Computing Competition, hosted by Newton International School West Bay.',
    '',
    'Your Sign-In Details:',
    `- Portal Link: ${portalUrl} (click "Staff Portals" in the top bar)`,
    `- Registered Email: ${params.email}`,
    `- ${passwordLine}`,
    '',
    'You now have full administrative access to manage all 10 Newton schools, teachers, judges, approvals, Google Drive resources, visual reports, and parent communications.',
    '',
    params.signatureText,
  ].join('\n');

  return {
    ...params,
    subject,
    body,
  };
}

interface StaffWelcomeEmailModalProps {
  draft: WelcomeEmailDraft | null;
  officialEmail: string;
  gmailConnected?: boolean;
  onClose: () => void;
  onCopy: (text: string) => void;
  onLogSent: (draft: WelcomeEmailDraft, subject: string, body: string, channel?: 'gmail' | 'microsoft_outlook') => Promise<void>;
  onSendViaGmail?: (draft: WelcomeEmailDraft, subject: string, body: string) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
}

export function StaffWelcomeEmailModal({
  draft,
  officialEmail,
  gmailConnected = false,
  onClose,
  onCopy,
  onLogSent,
  onSendViaGmail,
  onSendPasswordReset,
}: StaffWelcomeEmailModalProps) {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sendingReset, setSendingReset] = useState(false);
  const [confirmGmailSend, setConfirmGmailSend] = useState(false);
  const [sendingGmail, setSendingGmail] = useState(false);
  const [sentViaGmail, setSentViaGmail] = useState(false);

  useEffect(() => {
    if (draft) {
      setSubject(draft.subject);
      setBody(draft.body);
      setConfirmGmailSend(false);
      setSentViaGmail(false);
    }
  }, [draft]);

  if (!draft) return null;

  const roleLabel =
    draft.role === 'teacher'
      ? 'School Teacher'
      : draft.role === 'judge'
        ? 'Competition Judge'
        : 'Competition Admin';
  const outlookHref = buildOutlookWebComposeUrl(draft.email, subject, body);
  const mailtoHref = `mailto:${encodeURIComponent(draft.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const handleConfirmGmailDispatch = async () => {
    if (!onSendViaGmail) return;
    setSendingGmail(true);
    try {
      await onSendViaGmail(draft, subject, body);
      setSentViaGmail(true);
      setConfirmGmailSend(false);
    } finally {
      setSendingGmail(false);
    }
  };

  return (
    <ModalPortal onClose={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 bg-[#091326]/65 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
        >
          <div className="bg-[#0F1D3A] text-white px-6 py-4 flex items-center justify-between gap-4 shrink-0">
            <div>
              <p className="text-[10.5px] font-semibold tracking-wider text-[#EAD7A4]">
                Role-Tailored Onboarding Email · {roleLabel}
              </p>
              <h2 className="font-serif text-lg font-bold mt-0.5">
                Send Welcome Email to {draft.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {sentViaGmail && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                Delivered via Gmail from <strong>The Witnesses &lt;mind.format2@gmail.com&gt;</strong> to{' '}
                <strong className="font-mono">{draft.email}</strong> (including the 24-hour password reset link).
              </span>
            </div>
          )}

          {!sentViaGmail && draft.autoResetSent && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                A 24-hour password setup link has been prepared for{' '}
                <strong className="font-mono">{draft.email}</strong>. Send the full branded Welcome Email directly via{' '}
                <strong>The Witnesses &lt;mind.format2@gmail.com&gt;</strong> below so it lands straight in their inbox.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5">
            <div>
              <span className="text-slate-500">To (Registered Email):</span>
              <p className="font-mono font-semibold text-[#0F1D3A] mt-0.5">{draft.email}</p>
            </div>
            <div>
              <span className="text-slate-500">Direct Gmail Sender:</span>
              <p className="font-semibold text-[#0F1D3A] mt-0.5">
                The Witnesses <span className="font-mono font-normal text-slate-600">&lt;mind.format2@gmail.com&gt;</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Official E-mail: <span className="font-mono">{officialEmail}</span>
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
              Email Subject
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
              Welcome Message Body (Easy British English)
            </label>
            <textarea
              rows={10}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-3 py-2.5 text-xs leading-relaxed border border-slate-300 rounded-lg font-sans"
            />
          </div>

          {confirmGmailSend && (
            <div className="p-4 rounded-xl bg-[#FAF6EC] border border-[#C99A2E] space-y-3">
              <p className="text-xs font-bold text-[#0F1D3A]">
                Confirm Sending Email via Gmail
              </p>
              <p className="text-xs text-slate-700 leading-relaxed">
                Send this email right now from <strong>The Witnesses &lt;mind.format2@gmail.com&gt;</strong> to{' '}
                <span className="font-mono font-semibold text-[#0F1D3A]">{draft.email}</span>?
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={sendingGmail}
                  onClick={() => setConfirmGmailSend(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={sendingGmail}
                  onClick={() => void handleConfirmGmailDispatch()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-[#EAD7A4]" />
                  <span>{sendingGmail ? 'Sending via Gmail...' : 'Confirm & Send Now'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              {onSendViaGmail && (
                <button
                  type="button"
                  disabled={sendingGmail}
                  onClick={() => setConfirmGmailSend(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-[#EAD7A4]" />
                  <span>
                    {gmailConnected
                      ? 'Send via Gmail (The Witnesses)'
                      : 'Connect Gmail & Send (The Witnesses)'}
                  </span>
                </button>
              )}
              <a
                href={outlookHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => void onLogSent(draft, subject, body, 'microsoft_outlook')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Mail className="w-3.5 h-3.5 text-[#A87B0A]" />
                <span>Microsoft Outlook</span>
              </a>
              <a
                href={mailtoHref}
                onClick={() => void onLogSent(draft, subject, body, 'microsoft_outlook')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <span>Mail App</span>
              </a>
              <button
                type="button"
                onClick={() => onCopy(`To: ${draft.email}\nSubject: ${subject}\n\n${body}`)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#A87B0A]" />
                <span>Copy</span>
              </button>
            </div>

            {!draft.autoResetSent && (
              <button
                type="button"
                disabled={sendingReset}
                onClick={async () => {
                  setSendingReset(true);
                  try {
                    await onSendPasswordReset(draft.email);
                  } finally {
                    setSendingReset(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#8C6508] border border-[#C99A2E]/60 bg-[#FDFBF5] rounded-lg hover:bg-[#F7F1E1] disabled:opacity-50 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{sendingReset ? 'Sending...' : 'Also Trigger Firebase Reset'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
      </div>
    </ModalPortal>
  );
}

export type InspectedRequest =
  | { type: 'witness'; record: WitnessIdRecord }
  | { type: 'submission'; record: SubmissionRecord }
  | { type: 'consent'; record: CeremonyConsentRecord };

interface RequestInspectionModalProps {
  request: InspectedRequest | null;
  scores: RubricScoreRecord[];
  onClose: () => void;
  onUpdateWitness: (w: WitnessIdRecord, status: WitnessStatus, reviewNote?: string) => Promise<void>;
  onUpdateSubmission: (
    sub: SubmissionRecord,
    status: ModerationStatus,
    notes?: string,
  ) => Promise<void>;
  onVerifyConsent: (c: CeremonyConsentRecord, verified: boolean) => Promise<void>;
  onPrintConsent: (c: CeremonyConsentRecord) => void;
  onPrintWitness: (w: WitnessIdRecord) => void;
  onEmailParent: (email: string, name: string, subject: string, body: string) => void;
  onArchiveToDrive: (subId: string) => void;
}

/**
 * Full-detail inspection modal for Approvals & Requests so the Competition Director
 * can inspect every piece of evidence before approving, rejecting, or printing.
 */
export function RequestInspectionModal({
  request,
  scores,
  onClose,
  onUpdateWitness,
  onUpdateSubmission,
  onVerifyConsent,
  onPrintConsent,
  onPrintWitness,
  onEmailParent,
  onArchiveToDrive,
}: RequestInspectionModalProps) {
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!request) return;
    if (request.type === 'witness') {
      setNoteText(request.record.reviewNote || '');
    } else if (request.type === 'submission') {
      setNoteText(request.record.moderatorNotes || '');
    } else {
      setNoteText('');
    }
  }, [request]);

  if (!request) return null;

  return (
    <ModalPortal onClose={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 bg-[#091326]/65 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full overflow-hidden max-h-[88vh] flex flex-col shadow-2xl"
        >
        {/* Modal Header */}
        <div className="bg-[#0F1D3A] text-white px-6 py-4 flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-[10.5px] font-semibold tracking-wider text-[#EAD7A4]">
              {request.type === 'witness'
                ? `Witness ID Inspection · ${request.record.serial}`
                : request.type === 'submission'
                  ? `Project Submission Inspection · ${request.record.witnessSerial}`
                  : `Ceremony Parental Consent Inspection · ${request.record.campusCode}`}
            </p>
            <h2 className="font-serif text-lg sm:text-xl font-bold mt-0.5">
              {request.type === 'witness'
                ? request.record.pupilName
                : request.type === 'submission'
                  ? request.record.projectTitle || request.record.standardFilename
                  : request.record.studentName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white cursor-pointer"
            aria-label="Close inspection dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Inspection Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* ===== 1. WITNESS ID FULL DETAILS ===== */}
          {request.type === 'witness' && (() => {
            const w = request.record;
            const school = NEWTON_SCHOOLS.find((s) => s.code === w.campusCode);
            const quest = QUESTS.find((q) => q.id === w.questId);
            const category = CATEGORIES.find((c) => c.num === w.categoryNum);

            return (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-6 space-y-3">
                  <p className="text-xs font-semibold text-[#0F1D3A]">
                    Live Witness ID Card Preview (Click Flip to inspect reverse)
                  </p>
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
                    batchLabel={w.batchLabel}
                    interactiveFlip
                    showLanyardSlot
                  />
                </div>

                <div className="lg:col-span-6 space-y-4">
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
                    <h3 className="font-serif text-sm font-bold text-[#0F1D3A] border-b border-slate-200 pb-2">
                      Complete Registration Details
                    </h3>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                      <div>
                        <p className="text-slate-500">Serial Number</p>
                        <p className="font-mono font-bold text-[#0F1D3A]">{w.serial}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Current Status</p>
                        <p className="font-semibold text-[#8C6508] capitalize">
                          {w.status.replace('_', ' ')}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Newton School</p>
                        <p className="font-semibold text-[#0F1D3A]">
                          {school?.name || w.campusCode} ({w.campusCode})
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Year Group / Key Stage</p>
                        <p className="font-semibold text-[#0F1D3A]">
                          {w.yearGroup} · {w.keyStage}
                        </p>
                      </div>
                      <div className="col-span-2">
                        <p className="text-slate-500">Category &amp; Chosen Quest</p>
                        <p className="font-semibold text-[#0F1D3A]">
                          Cat {w.categoryNum} ({category?.name}) · {w.questId}
                          {quest ? ` — ${quest.title}` : ''}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Parent / Guardian</p>
                        <p className="font-semibold text-[#0F1D3A]">{w.parentName}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Parent Phone</p>
                        <p className="font-mono text-[#0F1D3A]">{w.parentPhone}</p>
                      </div>
                      <div className="col-span-2">
                        <p className="text-slate-500">Parent Email</p>
                        <p className="font-mono text-[#0F1D3A]">{w.parentEmail}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Safeguarding Consent</p>
                        <p className="font-semibold text-emerald-700">
                          {w.consentAccepted ? 'Signed & Accepted' : 'Not Accepted'}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Portrait Photo</p>
                        <p className="font-semibold text-[#0F1D3A]">
                          {w.photoDataUrl ? 'Uploaded & Cropped' : 'Missing Photo'}
                        </p>
                      </div>
                      {w.reviewedBy && (
                        <div className="col-span-2">
                          <p className="text-slate-500">Last Reviewed By</p>
                          <p className="font-semibold text-[#0F1D3A]">
                            {w.reviewedBy} {w.batchLabel ? `· Print Batch ${w.batchLabel}` : ''}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#0F1D3A]">
                      Reviewer Note (Shown to parent if requesting changes)
                    </label>
                    <textarea
                      rows={2}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="e.g. Please upload a clearer passport-style photo on a plain background."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onUpdateWitness(w, 'verified', noteText);
                          onClose();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve Witness ID</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onUpdateWitness(
                            w,
                            'revision_requested',
                            noteText || 'Please check the pupil portrait or details and re-submit.',
                          );
                          onClose();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-900 border border-amber-600 rounded-lg hover:bg-amber-50 cursor-pointer"
                    >
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Request Changes</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onUpdateWitness(w, 'printed', noteText);
                          onClose();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-3 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      Mark Printed
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onUpdateWitness(w, 'dispatched', noteText);
                          onClose();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-3 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      Mark Dispatched
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => onPrintWitness(w)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#A87B0A]" />
                      <span>Print Official Card</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onEmailParent(
                          w.parentEmail,
                          w.parentName,
                          `Witness ID Update — ${w.pupilName} (${w.serial})`,
                          `Dear ${w.parentName},\n\nWe are writing regarding ${w.pupilName}'s Witness ID application (${w.serial}) for The Witnesses — 5th Annual Newton Group Computing Competition.\n\n${noteText || 'Please let us know if you have any questions.'}`,
                        );
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#A87B0A]" />
                      <span>Contact Parent</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* ===== 2. PROJECT SUBMISSION FULL DETAILS ===== */}
          {request.type === 'submission' && (() => {
            const sub = request.record;
            const school = NEWTON_SCHOOLS.find((s) => s.code === sub.campusCode);
            const quest = QUESTS.find((q) => q.id === sub.questId);
            const category = CATEGORIES.find((c) => c.num === sub.categoryNum);
            const subScores = scores.filter((sc) => sc.submissionId === sub.id);

            return (
              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 text-xs">
                  <div>
                    <p className="text-slate-500">Student &amp; Witness ID</p>
                    <p className="font-semibold text-[#0F1D3A] mt-0.5">{sub.pupilName}</p>
                    <p className="font-mono text-[#8C6508]">{sub.witnessSerial}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">School &amp; Category</p>
                    <p className="font-semibold text-[#0F1D3A] mt-0.5">
                      {school?.name || sub.campusCode} ({sub.campusCode})
                    </p>
                    <p className="text-slate-600">
                      Cat {sub.categoryNum} · {sub.keyStage} · {category?.name}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Moderation &amp; Judging Stage</p>
                    <p className="font-semibold text-[#0F1D3A] capitalize mt-0.5">
                      {sub.moderationStatus.replace('_', ' ')}
                    </p>
                    <p className="text-slate-600 capitalize">
                      Stage: {(sub.judgingStage || 'submitted').replace(/_/g, ' ')}
                    </p>
                  </div>
                  <div className="md:col-span-3 pt-2 border-t border-slate-200">
                    <p className="text-slate-500">Quest &amp; Official Standard Filename</p>
                    <p className="font-semibold text-[#0F1D3A] mt-0.5">
                      {sub.questId} {quest ? `— ${quest.title} (${quest.witness})` : ''}
                    </p>
                    <p dir="ltr" className="font-mono text-[11px] text-slate-600 mt-0.5 break-all">
                      {sub.standardFilename}
                    </p>
                  </div>
                </div>

                {/* Deliverable Links */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                    <p className="text-xs font-semibold text-[#0F1D3A]">Primary Project File / Link</p>
                    {isSafeHttpUrl(sub.projectUrl) ? (
                      <>
                        <p dir="ltr" className="font-mono text-[11px] text-slate-500 break-all">
                          {sub.projectUrl}
                        </p>
                        <a
                          href={sub.projectUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52]"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-[#EAD7A4]" />
                          <span>Open Project Deliverable</span>
                        </a>
                      </>
                    ) : (
                      <p className="text-xs text-red-700">No valid web link supplied.</p>
                    )}
                  </div>

                  <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                    <p className="text-xs font-semibold text-[#0F1D3A]">
                      {[5, 7, 9].includes(sub.categoryNum)
                        ? 'Walkthrough Video & Google Drive Archive'
                        : 'Google Drive Archive'}
                    </p>
                    {sub.walkthroughUrl && isSafeHttpUrl(sub.walkthroughUrl) ? (
                      <a
                        href={sub.walkthroughUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F1D3A] underline underline-offset-4 hover:text-[#8C6508]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Watch 2–3 Min Walkthrough Video</span>
                      </a>
                    ) : [5, 7, 9].includes(sub.categoryNum) ? (
                      <p className="text-xs text-amber-800">
                        Programming Category {sub.categoryNum} — no walkthrough video attached yet.
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Not required for Category {sub.categoryNum} (walkthrough video applies only to Programming Categories 5, 7 &amp; 9).
                      </p>
                    )}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onArchiveToDrive(sub.id);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#8C6508] border border-[#C99A2E]/60 bg-[#FDFBF5] rounded-lg hover:bg-[#F7F1E1] cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {sub.driveFileId
                            ? 'Linked to Google Drive (Upload New Copy)'
                            : 'Archive Copy to My Google Drive'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Complete Reflection Logbook */}
                <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-[#0F1D3A]">
                    Reflection Logbook &amp; Bibliography Summary (15 Marks)
                  </p>
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                    {sub.logbookSummary || 'No reflection summary provided.'}
                  </p>
                </div>

                {/* Recorded Judge Marks (if any) */}
                {subScores.length > 0 && (
                  <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                    <p className="text-xs font-semibold text-[#0F1D3A]">
                      Recorded Judge Mark Sheets ({subScores.length})
                    </p>
                    <div className="divide-y divide-slate-100">
                      {subScores.map((sc) => (
                        <div key={sc.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                          <div>
                            <p className="font-semibold text-[#0F1D3A]">
                              Round {sc.round ?? 1} · {sc.judgeName}
                            </p>
                            {sc.remarks && <p className="text-slate-600 mt-0.5">{sc.remarks}</p>}
                          </div>
                          <span className="font-mono font-bold text-[#0F1D3A] tabular-nums shrink-0">
                            {sc.total}/100 ({sc.tier})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Moderator Feedback & Decision Buttons */}
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div>
                    <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                      Moderator Feedback Note (Visible to student &amp; parent)
                    </label>
                    <textarea
                      rows={2}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Add clear guidance if changes are needed, or a brief commendation when approving..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onUpdateSubmission(sub, 'approved', noteText);
                          onClose();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve for Judging</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onUpdateSubmission(
                            sub,
                            'revision_requested',
                            noteText || 'Please check your project link or Reflection Workbook and re-submit.',
                          );
                          onClose();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-amber-900 border border-amber-600 rounded-lg hover:bg-amber-50 cursor-pointer"
                    >
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Request Changes</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* ===== 3. CEREMONY PARENTAL CONSENT FULL DETAILS ===== */}
          {request.type === 'consent' && (() => {
            const c = request.record;
            return (
              <div className="space-y-5">
                {c.medicalStatus === 'specified' && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-900">
                    <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Medical / Allergy Note Declared by Parent</p>
                      <p className="mt-0.5">{c.medicalDetails}</p>
                    </div>
                  </div>
                )}

                <PrintableConsentDocument
                  compactPreview
                  data={{
                    studentName: c.studentName,
                    campusCode: c.campusCode,
                    yearGroup: c.yearGroup,
                    witnessSerial: c.witnessSerial,
                    attendancePermission: c.attendancePermission,
                    mediaRelease: c.mediaRelease,
                    medicalStatus: c.medicalStatus,
                    medicalDetails: c.medicalDetails,
                    transportationAck: c.transportationAck,
                    parentName: c.parentName,
                    signatureName: c.signatureName,
                    signedDate: c.signedDate,
                    status: c.status,
                    verifiedBy: c.verifiedBy,
                    referenceId: c.id,
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onVerifyConsent(c, c.status !== 'teacher_verified');
                          onClose();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer ${
                        c.status === 'teacher_verified'
                          ? 'bg-amber-700 hover:bg-amber-800'
                          : 'bg-emerald-700 hover:bg-emerald-800'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {c.status === 'teacher_verified'
                          ? 'Reopen as Pending'
                          : 'Verify & Confirm Ceremony Seat'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onPrintConsent(c)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#A87B0A]" />
                      <span>Print Official A4 Form</span>
                    </button>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <IdCard className="w-3.5 h-3.5" />
                    <span>Ref: {c.id.slice(0, 10).toUpperCase()}</span>
                  </span>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
