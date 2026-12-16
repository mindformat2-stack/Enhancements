import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Mail,
  Printer,
  RefreshCw,
  ShieldCheck,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  CATEGORIES,
  CONSENT_CLAUSES,
  NEWTON_SCHOOLS,
  QUESTS,
  type KeyStage,
} from '../data/competitionData';
import { getLocalizedQuest } from '../data/questTranslationsAr';
import { useLanguage } from '../i18n/translations';
import {
  FIREBASE_AUTH_PROVIDERS_URL,
  FIREBASE_DEFAULT_SENDER,
  STUDENT_EMAIL_DOMAIN,
  useAuth,
} from '../contexts/AuthContext';
import { useToast } from './Toast';
import { WitnessIdCard } from './WitnessIdCard';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { sealRecoveryVault } from '../lib/recoveryVault';
import { COMPETITION_VISUALS, LOGO_MARK } from '../lib/brandAssets';
import { EditorialImage } from './EditorialImage';
import type { User } from 'firebase/auth';
import type { PortalView, StudentProfileRecord } from '../types/portal';

const YEAR_OPTIONS: Record<KeyStage, string[]> = {
  KS1: ['Year 1', 'Year 2'],
  KS2: ['Year 3', 'Year 4', 'Year 5', 'Year 6'],
  KS3: ['Year 7', 'Year 8', 'Year 9'],
  KS4: ['Year 10', 'Year 11'],
};

const STARTER_TASKS = [
  {
    id: 't1',
    title: 'Capture 5 field research observations from chosen Qatar landmark',
    titleAr: 'تدوين 5 ملاحظات بحثية ميدانية من المعلم الثقافي المختار',
    dueLabel: 'Phase 3 · Research',
  },
  {
    id: 't2',
    title: 'Sketch wireframe or storyboard blueprint on paper',
    titleAr: 'رسم المخطط الأولي للمشروع على الورق',
    dueLabel: 'Week 2',
  },
  {
    id: 't3',
    title: 'Build student-led digital artefact (log any responsible AI assistance)',
    titleAr: 'تنفيذ المشروع الرقمي بقيادتك (مع توثيق أي استخدام مسؤول للذكاء الاصطناعي)',
    dueLabel: 'March 2027',
  },
  {
    id: 't4',
    title: 'Complete 15-mark Reflection Logbook & Bibliography citations',
    titleAr: 'إكمال سجل التأمل (15 درجة) وقائمة المراجع',
    dueLabel: 'Pre-Deadline',
  },
  {
    id: 't5',
    title: 'Run Submission Readiness Pre-Check & upload before 23:59 GMT+3',
    titleAr: 'إجراء فحص الجاهزية وتسليم المشروع قبل الموعد النهائي',
    dueLabel: '8 Apr 2027',
  },
];

function generateSerial(campusCode: string): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `WIT-2027-${campusCode.slice(0, 3).toUpperCase()}${rand}`;
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'NWT-';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function generateStrongPassword(): string {
  const words = ['Doha', 'Pearl', 'Rose', 'QNL', 'Stage', 'Newton'];
  const w = words[Math.floor(Math.random() * words.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${w}!${num}`;
}

function suggestUsername(pupilName: string, campusCode: string): string {
  const base = pupilName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .join('.');
  const cleanBase = base || 'student';
  const suffix = campusCode.toLowerCase().slice(0, 4);
  return `${cleanBase}.${suffix}`.slice(0, 32);
}

async function compressPortrait(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const w = 180;
        const h = 220;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable.'));
        const scale = Math.max(w / img.width, h / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.fillStyle = '#F4F7FB';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        let q = 0.78;
        let out = canvas.toDataURL('image/jpeg', q);
        while (out.length > 42000 && q > 0.35) {
          q -= 0.1;
          out = canvas.toDataURL('image/jpeg', q);
        }
        resolve(out);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface StudentOnboardingProps {
  onComplete: () => void;
  onNavigate: (view: PortalView) => void;
  initialMode?: 'signin' | 'signup';
  existingUser?: User | null;
}

export function StudentOnboarding({
  onComplete,
  onNavigate,
  initialMode = 'signup',
  existingUser = null,
}: StudentOnboardingProps) {
  const { lang, t } = useLanguage();
  const {
    registerStudentAccount,
    signInStudentAccount,
    sendAccountPasswordReset,
    completeVaultPasswordReset,
    setStudentProfileLocal,
    logout,
    signingIn,
  } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'signin' | 'signup'>(existingUser ? 'signup' : initialMode);
  const [authProviderDisabled, setAuthProviderDisabled] = useState(false);

  // Sign-In state
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Automated Self-Service Student Password Reset state (Email Link + Instant Recovery Code)
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryTab, setRecoveryTab] = useState<'email' | 'code'>('email');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [recoveryNewPass, setRecoveryNewPass] = useState('');
  const [recoveryConfirmPass, setRecoveryConfirmPass] = useState('');
  const [submittingRecovery, setSubmittingRecovery] = useState(false);
  const [resetSentInfo, setResetSentInfo] = useState<{
    email: string;
    issuedAt: number;
    expiresAt: number;
  } | null>(null);
  const [vaultResetResult, setVaultResetResult] = useState<{
    email: string;
    newRecoveryCode: string;
  } | null>(null);
  const [recoveryError, setRecoveryError] = useState('');

  // 4-Step Registration state
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [checkedClauses, setCheckedClauses] = useState<Record<string, boolean>>({});
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [parentApproved, setParentApproved] = useState(false);
  const [parentName, setParentName] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [parentPhone, setParentPhone] = useState('+974 ');

  // Step 2: Student Profile
  const [pupilName, setPupilName] = useState(() => existingUser?.displayName ?? '');
  const [campusCode, setCampusCode] = useState('NISWB');
  const [keyStage, setKeyStage] = useState<KeyStage>('KS2');
  const [yearGroup, setYearGroup] = useState('Year 5');
  const [bio, setBio] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');

  // Step 3: Quest, Team & Starter Tasks
  const [categoryNum, setCategoryNum] = useState(3);
  const [questId, setQuestId] = useState('C3-QNL1');
  const [teamMode, setTeamMode] = useState<'create' | 'join'>('create');
  const [teamName, setTeamName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [selectedTasks, setSelectedTasks] = useState<Record<string, boolean>>({
    t1: true,
    t2: true,
    t3: true,
    t4: true,
    t5: true,
  });

  // Step 4: Credentials
  const [studentEmail, setStudentEmail] = useState(() => existingUser?.email ?? '');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState(() => generateStrongPassword());
  const [showRegPass, setShowRegPass] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [regError, setRegError] = useState('');

  // Issued Confirmation Card
  const [issuedResult, setIssuedResult] = useState<{
    email: string;
    username: string;
    password: string;
    recoveryCode: string;
    serial: string;
    teamCode: string;
    profile: StudentProfileRecord;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  const stageCategories = useMemo(
    () => CATEGORIES.filter((c) => c.ks === keyStage),
    [keyStage],
  );
  const categoryQuests = useMemo(
    () => QUESTS.filter((q) => q.catNum === categoryNum),
    [categoryNum],
  );

  const handleKeyStageChange = (nextKs: KeyStage) => {
    setKeyStage(nextKs);
    setYearGroup(YEAR_OPTIONS[nextKs][0]);
    const firstCat = CATEGORIES.find((c) => c.ks === nextKs);
    if (firstCat) {
      setCategoryNum(firstCat.num);
      const firstQ = QUESTS.find((q) => q.catNum === firstCat.num);
      if (firstQ) setQuestId(firstQ.id);
    }
  };

  const handleCategoryChange = (nextCat: number) => {
    setCategoryNum(nextCat);
    const firstQ = QUESTS.find((q) => q.catNum === nextCat);
    if (firstQ) setQuestId(firstQ.id);
  };

  const allClausesChecked = CONSENT_CLAUSES.every((c) => Boolean(checkedClauses[c.id]));
  const step1Valid =
    allClausesChecked &&
    termsAccepted &&
    parentApproved &&
    parentName.trim().length >= 2 &&
    parentEmail.trim().includes('@') &&
    parentPhone.trim().length >= 7;

  const step2Valid = pupilName.trim().length >= 2;
  const step3Valid =
    Boolean(questId) && (teamMode === 'create' || /^NWT-[A-Z0-9]{4,}$/.test(joinCode.trim().toUpperCase()));
  const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  const cleanStudentEmail = studentEmail.trim().toLowerCase();
  const studentEmailValid =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanStudentEmail) &&
    !cleanStudentEmail.endsWith(`@${STUDENT_EMAIL_DOMAIN}`);
  const step4Valid = existingUser
    ? cleanUsername.length >= 3
    : studentEmailValid && cleanUsername.length >= 3 && password.length >= 6;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressPortrait(file);
      setPhotoDataUrl(compressed);
      showToast(t('Student portrait uploaded and cropped.', 'تم رفع صورة الطالب بنجاح.'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    }
  };

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setAuthProviderDisabled(false);
    if (!loginUser.trim() || !loginPass) {
      setLoginError(t('Enter both your username and password.', 'أدخل اسم المستخدم وكلمة المرور.'));
      return;
    }
    try {
      const result = await signInStudentAccount(loginUser, loginPass);
      if (result.targetView === 'admin') {
        showToast(
          t('Signed in as Competition Admin — opening Admin Portal.', 'تم تسجيل الدخول كمدير المسابقة — جارٍ فتح بوابة الإدارة.'),
          'success',
        );
        onNavigate('admin');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (result.targetView === 'teacher') {
        showToast(
          t('Signed in as School Teacher — opening Teachers Panel.', 'تم تسجيل الدخول كمعلم — جارٍ فتح بوابة المعلمين.'),
          'success',
        );
        onNavigate('teacher');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (result.targetView === 'judge') {
        showToast(
          t('Signed in as Competition Judge — opening Judges Panel.', 'تم تسجيل الدخول كمحكم — جارٍ فتح لجنة التحكيم.'),
          'success',
        );
        onNavigate('judge');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (!result.hasStudentProfile) {
        showToast(
          t(
            'Signed in! Complete your student competition profile below to open your Student Hub.',
            'تم تسجيل الدخول! أكمل بيانات ملفك الطلابي أدناه لفتح بوابة الطالب.',
          ),
          'success',
        );
        setMode('signup');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      showToast(t('Welcome back to your Student Hub!', 'مرحباً بعودتك إلى بوابة الطالب!'), 'success');
      onNavigate('student');
      onComplete();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/operation-not-allowed') {
        setAuthProviderDisabled(true);
        setLoginError(
          t(
            'Email/Password sign-in needs to be enabled in the Firebase Console first.',
            'يجب تفعيل تسجيل الدخول بالبريد وكلمة المرور في وحدة تحكم Firebase أولاً.',
          ),
        );
      } else {
        setLoginError(
          t(
            'Invalid username or password. Please check your credentials and try again.',
            'اسم المستخدم أو كلمة المرور غير صحيحة. يرجى التحقق والمحاولة مجدداً.',
          ),
        );
      }
    }
  };

  const openStudentRecovery = () => {
    setRecoveryEmail(loginUser.includes('@') ? loginUser.trim().toLowerCase() : '');
    setRecoveryCodeInput('');
    setRecoveryNewPass('');
    setRecoveryConfirmPass('');
    setRecoveryError('');
    setResetSentInfo(null);
    setVaultResetResult(null);
    setRecoveryOpen(true);
  };

  const handleStudentVaultReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError('');
    const cleanEmail = recoveryEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setRecoveryError(t('Please enter your registered email address.', 'يرجى إدخال بريدك الإلكتروني المسجل.'));
      return;
    }
    if (recoveryCodeInput.trim().length < 10) {
      setRecoveryError(
        t(
          'Please enter the Personal Recovery Code from your registration pass (format: NWT-XXXX-XXXX-XXXX).',
          'يرجى إدخال رمز الاستعادة الشخصي من بطاقة التسجيل (بالصيغة NWT-XXXX-XXXX-XXXX).',
        ),
      );
      return;
    }
    if (recoveryNewPass.length < 6) {
      setRecoveryError(
        t(
          'Your new password must be at least 6 characters long.',
          'يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل.',
        ),
      );
      return;
    }
    if (recoveryNewPass !== recoveryConfirmPass) {
      setRecoveryError(t('Both password fields must match.', 'يجب أن تتطابق كلمة المرور الجديدة مع التأكيد.'));
      return;
    }
    setSubmittingRecovery(true);
    try {
      const res = await completeVaultPasswordReset(cleanEmail, recoveryCodeInput, recoveryNewPass);
      setVaultResetResult({ email: cleanEmail, newRecoveryCode: res.newRecoveryCode });
      setRecoveryNewPass('');
      setRecoveryConfirmPass('');
      showToast(
        t('Password reset instantly! You are now signed in.', 'تمت إعادة تعيين كلمة المرور فوراً! تم تسجيل دخولك.'),
        'success',
      );
      if (res.targetView !== 'student') {
        onNavigate(res.targetView);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'vault/expired') {
        setRecoveryError(t('That 24-hour recovery code has expired.', 'انتهت صلاحية رمز الاستعادة هذا.'));
      } else if (code === 'vault/not-found') {
        setRecoveryError(
          t(
            'No Personal Recovery Code is active for that email. Use the Email Reset Link tab instead.',
            'لا يوجد رمز استعادة نشط لهذا البريد. استخدم خيار إرسال رابط بالبريد الإلكتروني.',
          ),
        );
      } else if (code === 'vault/invalid-code') {
        setRecoveryError(
          t(
            'That recovery code does not match. Please double-check every letter and number.',
            'رمز الاستعادة غير مطابق. يرجى التحقق من جميع الحروف والأرقام.',
          ),
        );
      } else {
        setRecoveryError(
          err instanceof Error
            ? err.message
            : t('Could not reset password right now. Please try again.', 'تعذر إعادة تعيين كلمة المرور حالياً.'),
        );
      }
    } finally {
      setSubmittingRecovery(false);
    }
  };

  const handleStudentRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError('');
    const cleanEmail = recoveryEmail.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setRecoveryError(
        t(
          'Please enter the real email address registered with your student account (for example, name@newtonschools.sch.qa or your parent’s registered email).',
          'يرجى إدخال البريد الإلكتروني المسجل بحساب الطالب (مثل البريد المدرسي أو بريد ولي الأمر المسجل).',
        ),
      );
      return;
    }

    setSubmittingRecovery(true);
    try {
      const result = await sendAccountPasswordReset(cleanEmail, 'student');
      // Also queue in Admin Recovery Queue so The Witnesses (mind.format2@gmail.com) can follow up via Gmail if school filters block Firebase mail
      try {
        await addDoc(collection(db, 'password_reset_requests'), {
          accountType: 'student',
          identifier: cleanEmail.slice(0, 160),
          fullName: cleanEmail.split('@')[0].slice(0, 100) || 'Student',
          campusCode: 'NISWB',
          contactEmail: cleanEmail.slice(0, 160),
          note: 'Requested via Student Forgot Password screen — ready for The Witnesses (mind.format2@gmail.com) Gmail dispatch.',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking backup queue log
      }
      setResetSentInfo({
        email: cleanEmail,
        issuedAt: result.issuedAt,
        expiresAt: result.expiresAt,
      });
      showToast(
        t(
          'Reset request sent! Check your Inbox/Junk or use your Instant Recovery Code.',
          'تم إرسال طلب إعادة التعيين! تحقق من بريدك الوارد أو استخدم رمز الاستعادة الفوري.',
        ),
        'success',
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/user-not-found') {
        // Neutral confirmation prevents exposing which email addresses exist
        const now = Date.now();
        setResetSentInfo({
          email: cleanEmail,
          issuedAt: now,
          expiresAt: now + 24 * 60 * 60 * 1000,
        });
      } else if (code === 'auth/too-many-requests') {
        setRecoveryError(
          t(
            'Too many reset emails were requested for this address. Please wait 15–30 minutes before trying again.',
            'تم طلب عدد كبير من رسائل إعادة التعيين لهذا البريد. يرجى الانتظار 15–30 دقيقة ثم المحاولة مجدداً.',
          ),
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthProviderDisabled(true);
        setRecoveryError(
          t(
            'Email/Password sign-in is disabled in Firebase Authentication settings.',
            'تسجيل الدخول بالبريد وكلمة المرور غير مفعل في إعدادات Firebase.',
          ),
        );
      } else if (code === 'auth/invalid-email') {
        setRecoveryError(
          t('Please enter a valid email address.', 'يرجى إدخال بريد إلكتروني صحيح.'),
        );
      } else {
        setRecoveryError(
          t(
            `Could not send the reset email (${code || 'network error'}). Please try again in a moment.`,
            `تعذر إرسال رسالة إعادة التعيين (${code || 'خطأ في الشبكة'}). يرجى المحاولة بعد قليل.`,
          ),
        );
      }
    } finally {
      setSubmittingRecovery(false);
    }
  };

  const handleCompleteSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');
    setAuthProviderDisabled(false);
    if (!step1Valid || !step2Valid || !step3Valid || !step4Valid) return;

    setSubmitting(true);
    try {
      const createdUser = existingUser
        ? existingUser
        : await registerStudentAccount(cleanStudentEmail, password, pupilName);
      const effectiveEmail = existingUser
        ? (existingUser.email?.trim().toLowerCase() || cleanStudentEmail)
        : cleanStudentEmail;
      const serial = generateSerial(campusCode);

      // Handle Team Creation or Join
      let assignedTeamCode = '';
      if (teamMode === 'join') {
        const codeUpper = joinCode.trim().toUpperCase();
        const teamRef = doc(db, 'teams', codeUpper);
        const snap = await getDoc(teamRef);
        if (!snap.exists()) {
          throw new Error(
            t(
              `Team code ${codeUpper} was not found. Ask your teammate for the exact NWT-XXXX code.`,
              `رمز الفريق ${codeUpper} غير موجود. تأكد من الرمز مع زميلك.`,
            ),
          );
        }
        const tData = snap.data();
        const members = Array.isArray(tData.memberUids) ? (tData.memberUids as string[]) : [];
        const names = Array.isArray(tData.memberNames) ? (tData.memberNames as string[]) : [];
        if (members.length >= 3) {
          throw new Error(
            t(
              `Team ${codeUpper} already has the maximum of 3 students.`,
              `الفريق ${codeUpper} مكتمل بالفعل (الحد الأقصى 3 طلاب).`,
            ),
          );
        }
        await updateDoc(teamRef, {
          memberUids: [...members, createdUser.uid],
          memberNames: [...names, pupilName.trim().slice(0, 100)],
          updatedAt: serverTimestamp(),
        });
        assignedTeamCode = codeUpper;
      } else {
        const newCode = generateInviteCode();
        const defaultName =
          teamName.trim().slice(0, 80) || `${pupilName.trim().split(' ')[0]}'s Heritage Studio`;
        await setDoc(doc(db, 'teams', newCode), {
          inviteCode: newCode,
          name: defaultName,
          campusCode,
          questId,
          leaderUid: createdUser.uid,
          memberUids: [createdUser.uid],
          memberNames: [pupilName.trim().slice(0, 100)],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        assignedTeamCode = newCode;

        // Seed chosen starter tasks into the team's Kanban board
        const chosen = STARTER_TASKS.filter((item) => selectedTasks[item.id]);
        for (const taskItem of chosen) {
          await addDoc(collection(db, 'teams', newCode, 'tasks'), {
            title: (lang === 'ar' ? taskItem.titleAr : taskItem.title).slice(0, 120),
            description: '',
            status: 'todo',
            assigneeName: pupilName.trim().slice(0, 100),
            priority: taskItem.id === 't1' || taskItem.id === 't5' ? 'high' : 'normal',
            dueLabel: taskItem.dueLabel,
            createdBy: createdUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      // Issue official Witness ID record
      await addDoc(collection(db, 'witness_ids'), {
        serial,
        ownerUid: createdUser.uid,
        pupilName: pupilName.trim().slice(0, 100),
        yearGroup: yearGroup.trim().slice(0, 24),
        keyStage,
        campusCode,
        categoryNum,
        questId,
        parentName: parentName.trim().slice(0, 100),
        parentEmail: parentEmail.trim().slice(0, 160),
        parentPhone: parentPhone.trim().slice(0, 24),
        photoDataUrl: photoDataUrl.slice(0, 45000),
        consentAccepted: true,
        status: 'submitted',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Write Student Profile record
      const profileRecord: StudentProfileRecord = {
        uid: createdUser.uid,
        username: cleanUsername,
        ...(effectiveEmail && !effectiveEmail.endsWith(`@${STUDENT_EMAIL_DOMAIN}`)
          ? { registeredEmail: effectiveEmail.slice(0, 160) }
          : {}),
        pupilName: pupilName.trim().slice(0, 100),
        campusCode,
        keyStage,
        yearGroup: yearGroup.trim().slice(0, 24),
        categoryNum,
        questId,
        witnessSerial: serial,
        photoDataUrl: photoDataUrl.slice(0, 45000),
        parentName: parentName.trim().slice(0, 100),
        parentEmail: parentEmail.trim().slice(0, 160),
        parentPhone: parentPhone.trim().slice(0, 24),
        termsAccepted: true,
        parentConsentApproved: true,
        teamId: assignedTeamCode,
        milestones: [true, false, false, false, false],
        bio: bio.trim().slice(0, 300),
      };

      await setDoc(doc(db, 'student_profiles', createdUser.uid), {
        ...profileRecord,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Seal a zero-knowledge Personal Recovery Code when creating a brand-new password account
      let issuedRecoveryCode = '';
      if (!existingUser) {
        try {
          const sealed = await sealRecoveryVault({
            email: effectiveEmail,
            ownerUid: createdUser.uid,
            password,
            accountType: 'student',
            ttlHours: 0,
          });
          issuedRecoveryCode = sealed.recoveryCode;
        } catch {
          // Non-blocking fallback
        }
      }

      setStudentProfileLocal(profileRecord);
      setIssuedResult({
        email: effectiveEmail,
        username: cleanUsername,
        password: existingUser ? t('(Your existing password)', '(كلمة مرورك الحالية)') : password,
        recoveryCode: issuedRecoveryCode,
        serial,
        teamCode: assignedTeamCode,
        profile: profileRecord,
      });
      showToast(
        t('Student account and Witness ID created!', 'تم إنشاء حساب الطالب وبطاقة الشاهد بنجاح!'),
        'success',
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/operation-not-allowed') {
        setAuthProviderDisabled(true);
        setRegError(
          t(
            'Email/Password sign-in must be enabled in the Firebase Console before student accounts can be created.',
            'يجب تفعيل تسجيل الدخول بالبريد وكلمة المرور في وحدة تحكم Firebase قبل إنشاء حسابات الطلاب.',
          ),
        );
      } else if (code === 'auth/email-already-in-use') {
        setRegError(
          t(
            'That email address is already registered. Please sign in (or reset your password), or use the student’s own Newton school email if registering a sibling.',
            'هذا البريد الإلكتروني مسجل مسبقاً. يمكنك تسجيل الدخول أو إعادة تعيين كلمة المرور، أو استخدام بريد الطالب المدرسي عند تسجيل أكثر من أخ.',
          ),
        );
      } else if (code === 'auth/weak-password') {
        setRegError(t('Password must be at least 6 characters.', 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.'));
      } else if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.CREATE, 'student_profiles');
      } else {
        setRegError(err instanceof Error ? err.message : 'Registration failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Confirmation Screen after Registration
  if (issuedResult) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="bg-[#0F1D3A] text-white px-6 py-6 border-b-2 border-[#C99A2E] flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#EAD7A4] font-semibold">
                {t('Registration Confirmed · Save Your Login Details', 'تم تأكيد التسجيل · احتفظ ببيانات الدخول')}
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold mt-1">
                {t(`Welcome to The Witnesses, ${issuedResult.profile.pupilName}!`, `مرحباً بك في مسابقة الشهود، ${issuedResult.profile.pupilName}!`)}
              </h1>
            </div>
            <div className="w-14 h-14 rounded-xl bg-[#FDFBF7] border border-[#C99A2E] p-1.5 hidden sm:flex items-center justify-center shrink-0">
              <img
                src={LOGO_MARK}
                alt="The Witnesses Emblem"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
          </div>

          <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div className="bg-[#FBF6E8] border border-[#EAD7A4] rounded-xl p-5 space-y-3">
                <p className="text-xs font-semibold text-[#A87B0A]">
                  {t('Your Personal Student Login Credentials', 'بيانات الدخول الشخصية لبوابة الطالب')}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="sm:col-span-2">
                    <p className="text-xs text-slate-500">
                      {t('Registered Sign-In Email (also used for automated password resets)', 'البريد الإلكتروني لتسجيل الدخول (واستعادة كلمة المرور تلقائياً)')}
                    </p>
                    <p dir="ltr" className="font-mono text-base font-bold text-[#0F1D3A] break-all">
                      {issuedResult.email}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">{t('Portal Handle', 'اسم المستخدم')}</p>
                    <p dir="ltr" className="font-mono text-sm font-bold text-[#0F1D3A]">
                      @{issuedResult.username}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">{t('Password', 'كلمة المرور')}</p>
                    <p dir="ltr" className="font-mono text-base font-bold text-[#0F1D3A]">
                      {issuedResult.password}
                    </p>
                  </div>
                  {issuedResult.recoveryCode && (
                    <div className="sm:col-span-2 bg-white border border-[#C99A2E]/50 rounded-lg px-3.5 py-2.5">
                      <p className="text-[11px] font-semibold text-[#8C6508]">
                        {t(
                          'Personal Emergency Recovery Code (Instant Self-Service Password Reset)',
                          'رمز الاستعادة الشخصي (لإعادة تعيين كلمة المرور فوراً دون بريد)',
                        )}
                      </p>
                      <p dir="ltr" className="font-mono text-sm font-bold text-[#0F1D3A] tracking-wider mt-0.5">
                        {issuedResult.recoveryCode}
                      </p>
                    </div>
                  )}
                  <div>
                    <p className="text-xs text-slate-500">{t('Witness ID Serial', 'رقم بطاقة الشاهد')}</p>
                    <p dir="ltr" className="font-mono text-sm font-semibold text-[#0F1D3A]">
                      {issuedResult.serial}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">{t('Project Team Invite Code', 'رمز دعوة الفريق')}</p>
                    <p dir="ltr" className="font-mono text-sm font-semibold text-[#A87B0A]">
                      {issuedResult.teamCode}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onComplete}
                  className="inline-flex items-center gap-2 px-6 py-3 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                >
                  <span>{t('Open My Student Hub', 'الدخول إلى بوابتي الشخصية')}</span>
                  <ArrowRight className="w-4 h-4 text-[#EAD7A4] rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        `The Witnesses Student Login\nSign-In Email: ${issuedResult.email}\nUsername: @${issuedResult.username}\nPassword: ${issuedResult.password}${issuedResult.recoveryCode ? `\nPersonal Recovery Code: ${issuedResult.recoveryCode}` : ''}\nWitness ID: ${issuedResult.serial}\nTeam Code: ${issuedResult.teamCode}`,
                      );
                      setCopiedCreds(true);
                      showToast(t('Login details copied!', 'تم نسخ بيانات الدخول!'), 'success');
                    } catch {
                      // ignore
                    }
                  }}
                  className="inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
                >
                  {copiedCreds ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4 text-[#B8860B]" />}
                  <span>{copiedCreds ? t('Copied', 'تم النسخ') : t('Copy Credentials', 'نسخ البيانات')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-[#F4F7FB] cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>{t('Print Pass', 'طباعة البطاقة')}</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <WitnessIdCard
                serial={issuedResult.serial}
                pupilName={issuedResult.profile.pupilName}
                yearGroup={issuedResult.profile.yearGroup}
                keyStage={issuedResult.profile.keyStage}
                campusCode={issuedResult.profile.campusCode}
                categoryNum={issuedResult.profile.categoryNum}
                questId={issuedResult.profile.questId}
                photoDataUrl={issuedResult.profile.photoDataUrl}
                status="submitted"
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header & Mode Switcher */}
      <div className="border-b border-slate-200 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-wider text-[#A87B0A] mb-2">
            {t('Student Accounts · Years 1–11 (All 10 Campuses)', 'حسابات الطلاب · الصفوف 1–11 (الفروع العشرة)')}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F1D3A]">
            {t('Student Hub: Sign Up or Log In', 'بوابة الطالب: تسجيل جديد أو دخول')}
          </h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            {t(
              'Register for the competition with parent consent, upload your portrait, pick your quest & team, and receive your username and password for your personal project workspace.',
              'سجل في المسابقة بموافقة ولي الأمر، ارفع صورتك، اختر مهمتك وفريقك، واحصل على اسم مستخدم وكلمة مرور لمتابعة مشروعك والتواصل مع معلميك.',
            )}
          </p>
        </div>

        {existingUser ? (
          <div className="bg-[#FAF6EC] border border-[#C99A2E]/50 rounded-xl px-4 py-3 flex flex-wrap items-center gap-3 self-start">
            <div className="text-xs">
              <p className="font-semibold text-[#0F1D3A]">
                {t(`Signed in as ${existingUser.email || existingUser.displayName}`, `مسجل الدخول بحساب ${existingUser.email || existingUser.displayName}`)}
              </p>
              <p className="text-slate-600 mt-0.5">
                {t('Complete your competition profile below to enter your Student Hub.', 'أكمل ملفك في المسابقة أدناه لفتح بوابة الطالب.')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="px-3 py-1.5 text-xs font-semibold text-[#0F1D3A] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {t('Sign Out', 'تسجيل الخروج')}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 p-1 bg-[#F4F7FB] border border-slate-200 rounded-lg shrink-0 self-start">
            <button
              type="button"
              onClick={() => setMode('signup')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'signup' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600 hover:text-[#0F1D3A]'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>{t('New Student Register', 'تسجيل طالب جديد')}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('signin')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'signin' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600 hover:text-[#0F1D3A]'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>{t('Returning Student Log In', 'دخول طالب مسجل')}</span>
            </button>
          </div>
        )}
      </div>

      {/* Firebase Email/Password Enablement Helper Banner (shown if auth/operation-not-allowed occurs) */}
      {authProviderDisabled && (
        <div className="bg-[#FBF6E8] border border-[#C99A2E] rounded-xl p-5 space-y-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#A87B0A] shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p className="text-sm font-bold text-[#0F1D3A]">
                {t(
                  'One-Time Admin Setup Required: Enable Email/Password in Firebase Console',
                  'خطوة إعداد واحدة مطلوبة: تفعيل Email/Password في وحدة تحكم Firebase',
                )}
              </p>
              <p className="text-xs text-slate-700 leading-relaxed">
                {t(
                  '1. Open Firebase Authentication Providers using the button below. 2. Click "Add new provider" → "Email/Password". 3. Toggle Enable ON and click Save. Then retry Student Sign Up immediately.',
                  '1. افتح صفحة مزودي المصادقة في Firebase عبر الزر أدناه. 2. اختر Email/Password ثم فعّل الخيار واضغط حفظ. بعدها سيعمل تسجيل الطلاب فوراً.',
                )}
              </p>
              <a
                href={FIREBASE_AUTH_PROVIDERS_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 mt-1 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52]"
              >
                <span>{t('Open Firebase Auth Providers', 'فتح إعدادات Firebase Auth')}</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#EAD7A4]" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MODE A: STUDENT LOGIN & PASSWORD RECOVERY */}
      {mode === 'signin' && (
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <EditorialImage
              src={COMPETITION_VISUALS.trackProgramming}
              alt={t(
                'Two Newton Group students collaborating at a laptop on their Qatar heritage computing project',
                'طالبان من مدارس نيوتن يتعاونان على الحاسوب المحمول في مشروعهما التقني حول تراث قطر',
              )}
              aspectClass="aspect-[4/3]"
              overlayKicker={t('Student Workspace · 2026–2027', 'مساحة عمل الطالب · 2026–2027')}
              overlayTitle={t('Welcome Back, Digital Archivist', 'أهلاً بعودتك أيها المؤرخ الرقمي')}
            />
            <div className="p-6 flex-1 flex flex-col justify-between gap-4 bg-[#FAF7EF]">
              <p className="text-xs text-slate-700 leading-relaxed">
                {t(
                  'Pick up right where you left off—track your 5-Step Quest Roadmap, coordinate with teammates, message your Computing teacher, and print your official Witness ID pass.',
                  'تابع رحلتك من حيث توقفت: راجع خارطة مهمتك ذات الخطوات الخمس، نسّق مع فريقك، تواصل مع معلم الحوسبة، واطبع بطاقة الشاهد الرسمية.',
                )}
              </p>
              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#C99A2E]/30 text-center">
                <div>
                  <p className="font-serif text-base font-bold text-[#0F1D3A]">54</p>
                  <p className="text-[11px] text-slate-600">{t('Quests', 'مهمة')}</p>
                </div>
                <div>
                  <p className="font-serif text-base font-bold text-[#0F1D3A]">10</p>
                  <p className="text-[11px] text-slate-600">{t('Campuses', 'فروع')}</p>
                </div>
                <div>
                  <p className="font-serif text-base font-bold text-[#0F1D3A]">3</p>
                  <p className="text-[11px] text-slate-600">{t('Witnesses', 'معالم')}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          {!recoveryOpen ? (
            <>
              <div>
                <h2 className="font-serif text-2xl font-bold text-[#0F1D3A]">
                  {t('Log In to Your Student Account', 'تسجيل الدخول إلى حساب الطالب')}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  {t(
                    'Enter your registered email address (or legacy username) and password to open your Student Hub.',
                    'أدخل بريدك الإلكتروني المسجل (أو اسم المستخدم القديم) وكلمة المرور للدخول إلى بوابة الطالب.',
                  )}
                </p>
              </div>

              <form onSubmit={(e) => void handleStudentLogin(e)} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                    {t('Registered Email Address (or Username)', 'البريد الإلكتروني المسجل (أو اسم المستخدم)')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    placeholder="student@newtonschools.sch.qa"
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-[#0F1D3A]">
                      {t('Password', 'كلمة المرور')}
                    </label>
                    <button
                      type="button"
                      onClick={openStudentRecovery}
                      className="text-xs font-semibold text-[#A87B0A] hover:text-[#0F1D3A] underline underline-offset-2 cursor-pointer"
                    >
                      {t('Forgot password?', 'نسيت كلمة المرور؟')}
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showLoginPass ? 'text' : 'password'}
                      dir="ltr"
                      value={loginPass}
                      onChange={(e) => setLoginPass(e.target.value)}
                      placeholder="••••••••"
                      className="w-full ps-3.5 pe-10 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPass((v) => !v)}
                      className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F1D3A] cursor-pointer"
                      aria-label={showLoginPass ? 'Hide password' : 'Show password'}
                    >
                      {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {loginError && (
                  <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3 space-y-2">
                    <p>{loginError}</p>
                    <button
                      type="button"
                      onClick={openStudentRecovery}
                      className="inline-flex items-center gap-1.5 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] underline underline-offset-2 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>
                        {t(
                          'Reset my password automatically by email',
                          'إعادة تعيين كلمة المرور تلقائياً عبر البريد الإلكتروني',
                        )}
                      </span>
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4 text-[#EAD7A4]" />
                  <span>
                    {signingIn ? t('Logging in...', 'جارٍ الدخول...') : t('Log In to Student Hub', 'تسجيل الدخول إلى بوابة الطالب')}
                  </span>
                </button>
              </form>

              <p className="text-xs text-slate-500 text-center pt-2 border-t border-slate-100">
                {t('New to the competition?', 'طالب جديد في المسابقة؟')}{' '}
                <button
                  type="button"
                  onClick={() => setMode('signup')}
                  className="font-semibold text-[#0F1D3A] underline underline-offset-4 cursor-pointer"
                >
                  {t('Register here', 'سجل الآن')}
                </button>
              </p>
            </>
          ) : vaultResetResult ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                  <p className="font-bold text-sm text-[#0F1D3A]">
                    {t('Password Updated Instantly!', 'تم تحديث كلمة المرور فوراً!')}
                  </p>
                  <p>
                    {t(
                      `Your password for ${vaultResetResult.email} has been changed and you are already signed in.`,
                      `تم تغيير كلمة المرور للحساب ${vaultResetResult.email} وتم تسجيل دخولك بنجاح.`,
                    )}
                  </p>
                </div>
              </div>
              <div className="bg-[#FAF6EC] border border-[#C99A2E]/60 rounded-xl p-4 space-y-1.5 text-xs">
                <p className="font-semibold text-[#8C6508]">
                  {t('Your Fresh Personal Recovery Code (Old Code Retired)', 'رمز الاستعادة الشخصي الجديد (تم إبطال الرمز القديم)')}
                </p>
                <p dir="ltr" className="font-mono text-sm font-bold text-[#0F1D3A] tracking-wider">
                  {vaultResetResult.newRecoveryCode}
                </p>
              </div>
              <button
                type="button"
                onClick={onComplete}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
              >
                <span>{t('Open My Student Hub', 'الدخول إلى بوابتي')}</span>
                <ArrowRight className="w-4 h-4 text-[#EAD7A4] rtl:rotate-180" />
              </button>
            </div>
          ) : resetSentInfo ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                  <p className="font-bold text-sm text-[#0F1D3A]">
                    {t('Automated Reset Link Emailed', 'تم إرسال رابط إعادة التعيين تلقائياً')}
                  </p>
                  <p>
                    {t(
                      `If an account is registered with ${resetSentInfo.email}, an automated email containing your personal password reset link has been sent right away — no admin approval is needed.`,
                      `إذا كان هناك حساب مسجل بالبريد ${resetSentInfo.email}، فقد تم إرسال بريد تلقائي يحتوي على رابط إعادة تعيين كلمة المرور فوراً دون الحاجة للرجوع للإدارة.`,
                    )}
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-900 pt-1">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {t(
                        'Open the link from your inbox (check Junk/Spam too). The link expires automatically once used or timed out.',
                        'افتح الرابط من بريدك (وتحقق من مجلد الرسائل غير المرغوب فيها). تنتهي صلاحية الرابط تلقائياً بعد الاستخدام أو انتهاء المهلة.',
                      )}
                    </span>
                  </p>
                </div>
              </div>

              <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-3.5 text-[11px] text-slate-600 space-y-1.5 leading-relaxed">
                <p className="font-semibold text-[#0F1D3A]">
                  {t('Email delayed or blocked by a school filter?', 'هل تأخر البريد أو حظره فلتر المدرسة؟')}
                </p>
                <ul className="list-disc ps-4 space-y-1">
                  <li>
                    {t(
                      `Search your Inbox and Spam / Junk folder for ${FIREBASE_DEFAULT_SENDER}.`,
                      `ابحث في البريد الوارد ومجلد الرسائل غير المرغوب فيها عن ${FIREBASE_DEFAULT_SENDER}.`,
                    )}
                  </li>
                  <li>
                    {t(
                      'Have your Personal Recovery Code (NWT-XXXX-XXXX-XXXX) from registration? Switch to "Use Recovery Code" below to reset your password instantaneously with zero email required.',
                      'هل لديك رمز الاستعادة الشخصي من بطاقة التسجيل؟ انتقل إلى خيار «استخدام رمز الاستعادة» لإعادة التعيين فوراً دون انتظار البريد.',
                    )}
                  </li>
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setResetSentInfo(null);
                    setRecoveryTab('code');
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] border border-[#C99A2E] bg-[#FAF6EC] rounded-lg hover:bg-[#F3E9CE] cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#8C6508]" />
                  <span>{t('Use Recovery Code Instead', 'استخدام رمز الاستعادة')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryOpen(false);
                    setResetSentInfo(null);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                  <span>{t('Back to Student Login', 'العودة لتسجيل الدخول')}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <button
                  type="button"
                  onClick={() => setRecoveryOpen(false)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0F1D3A] mb-2 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                  <span>{t('Back to Student Login', 'العودة لتسجيل الدخول')}</span>
                </button>
                <h2 className="font-serif text-2xl font-bold text-[#0F1D3A]">
                  {t('Reset Student Password Automatically', 'إعادة تعيين كلمة مرور الطالب تلقائياً')}
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {t(
                    'Reset your password straight away by email or instantaneously using your Personal Recovery Code — no admin needed.',
                    'أعد تعيين كلمة المرور فوراً عبر البريد الإلكتروني أو مباشرة باستخدام رمز الاستعادة الشخصي دون الرجوع للإدارة.',
                  )}
                </p>
              </div>

              {/* Dual Self-Service Method Switcher */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F7FB] border border-slate-200 rounded-lg text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryTab('email');
                    setRecoveryError('');
                  }}
                  className={`py-2 px-2.5 rounded-md transition-colors cursor-pointer ${
                    recoveryTab === 'email' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600 hover:text-[#0F1D3A]'
                  }`}
                >
                  {t('1. Email Reset Link', '1. رابط بالبريد')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryTab('code');
                    setRecoveryError('');
                  }}
                  className={`py-2 px-2.5 rounded-md transition-colors cursor-pointer ${
                    recoveryTab === 'code' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600 hover:text-[#0F1D3A]'
                  }`}
                >
                  {t('2. Instant Recovery Code', '2. رمز الاستعادة الفوري')}
                </button>
              </div>

              {recoveryTab === 'email' ? (
                <form onSubmit={(e) => void handleStudentRecoverySubmit(e)} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                      {t('Registered Email Address *', 'البريد الإلكتروني المسجل *')}
                    </label>
                    <input
                      type="email"
                      dir="ltr"
                      required
                      value={recoveryEmail}
                      onChange={(e) => setRecoveryEmail(e.target.value)}
                      placeholder="student@newtonschools.sch.qa"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  {recoveryError && (
                    <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
                      {recoveryError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submittingRecovery}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                  >
                    <Mail className="w-4 h-4 text-[#EAD7A4]" />
                    <span>
                      {submittingRecovery
                        ? t('Sending reset link...', 'جارٍ إرسال الرابط...')
                        : t('Email Me a Password Reset Link', 'أرسل لي رابط إعادة التعيين')}
                    </span>
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleStudentVaultReset(e)} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                      {t('Registered Email Address *', 'البريد الإلكتروني المسجل *')}
                    </label>
                    <input
                      type="email"
                      dir="ltr"
                      required
                      value={recoveryEmail}
                      onChange={(e) => setRecoveryEmail(e.target.value)}
                      placeholder="student@newtonschools.sch.qa"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                      {t('Personal Recovery Code *', 'رمز الاستعادة الشخصي *')}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      required
                      value={recoveryCodeInput}
                      onChange={(e) => setRecoveryCodeInput(e.target.value.toUpperCase())}
                      placeholder="NWT-XXXX-XXXX-XXXX"
                      className="w-full px-3.5 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('New Password *', 'كلمة المرور الجديدة *')}
                      </label>
                      <input
                        type="password"
                        dir="ltr"
                        required
                        minLength={6}
                        value={recoveryNewPass}
                        onChange={(e) => setRecoveryNewPass(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Confirm Password *', 'تأكيد كلمة المرور *')}
                      </label>
                      <input
                        type="password"
                        dir="ltr"
                        required
                        minLength={6}
                        value={recoveryConfirmPass}
                        onChange={(e) => setRecoveryConfirmPass(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  {recoveryError && (
                    <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
                      {recoveryError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submittingRecovery}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4 text-[#EAD7A4]" />
                    <span>
                      {submittingRecovery
                        ? t('Resetting password...', 'جارٍ تحديث كلمة المرور...')
                        : t('Reset Password Instantly', 'تحديث كلمة المرور فوراً')}
                    </span>
                  </button>
                </form>
              )}

              <p className="text-[11px] text-slate-500 flex items-start gap-1.5 leading-relaxed pt-1">
                <Clock className="w-3.5 h-3.5 text-[#A87B0A] shrink-0 mt-0.5" />
                <span>
                  {t(
                    '100% automated self-service · Recovery codes are single-use and automatically rotated for security.',
                    'خدمة ذاتية تلقائية 100% · تُستخدم رموز الاستعادة لمرة واحدة ويتم تجديدها تلقائياً للأمان.',
                  )}
                </span>
              </p>
            </div>
          )}
          </div>
        </div>
      )}

      {/* MODE B: 4-STEP STUDENT SIGN-UP WIZARD */}
      {mode === 'signup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* 4-Step Progress Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold">
              {[
                { n: 1 as const, label: t('1. Terms & Consent', '1. الشروط والموافقة') },
                { n: 2 as const, label: t('2. Student & Photo', '2. البيانات والصورة') },
                { n: 3 as const, label: t('3. Quest & Tasks', '3. المهمة والفريق') },
                { n: 4 as const, label: t('4. Login Account', '4. اسم المستخدم') },
              ].map((s) => (
                <button
                  key={s.n}
                  type="button"
                  onClick={() => {
                    if (s.n === 1) setStep(1);
                    else if (s.n === 2 && step1Valid) setStep(2);
                    else if (s.n === 3 && step1Valid && step2Valid) setStep(3);
                    else if (s.n === 4 && step1Valid && step2Valid && step3Valid) {
                      if (!username) setUsername(suggestUsername(pupilName, campusCode));
                      if (!studentEmail && parentEmail.trim()) setStudentEmail(parentEmail.trim().toLowerCase());
                      setStep(4);
                    }
                  }}
                  className={`py-3.5 px-2 text-center border-b-2 transition-colors cursor-pointer ${
                    step === s.n
                      ? 'border-[#B8860B] text-[#0F1D3A] bg-white'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              {/* STEP 1: TERMS & PARENT CONSENT */}
              {step === 1 && (
                <>
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      {t('Competition Terms, Conditions & Parent Consent', 'الشروط والأحكام وموافقة ولي الأمر')}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">
                      {t(
                        'Review all 5 safeguarding clauses with your parent or guardian and confirm consent below.',
                        'اقرأ بنود السلامة الخمسة مع ولي أمرك وأكد الموافقة أدناه للمتابعة.',
                      )}
                    </p>
                  </div>

                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
                    {CONSENT_CLAUSES.map((clause, idx) => (
                      <label
                        key={clause.id}
                        className="flex items-start gap-3.5 p-4 hover:bg-[#F8FAFC] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(checkedClauses[clause.id])}
                          onChange={(e) =>
                            setCheckedClauses((prev) => ({ ...prev, [clause.id]: e.target.checked }))
                          }
                          className="mt-1 w-4 h-4 accent-[#0F1D3A] shrink-0 cursor-pointer"
                        />
                        <div className="space-y-0.5">
                          <p className="text-sm font-semibold text-[#0F1D3A]">
                            {idx + 1}. {lang === 'ar' ? clause.titleAr : clause.title}
                          </p>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {lang === 'ar' ? clause.bodyAr : clause.body}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Parent / Guardian Name *', 'اسم ولي الأمر الكامل *')}
                      </label>
                      <input
                        type="text"
                        value={parentName}
                        onChange={(e) => setParentName(e.target.value)}
                        placeholder={t('Full name', 'الاسم الكامل')}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Parent Email *', 'بريد ولي الأمر *')}
                      </label>
                      <input
                        type="email"
                        dir="ltr"
                        value={parentEmail}
                        onChange={(e) => setParentEmail(e.target.value)}
                        placeholder="parent@example.qa"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Qatar Mobile (+974) *', 'جوال ولي الأمر (+974) *')}
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        value={parentPhone}
                        onChange={(e) => setParentPhone(e.target.value)}
                        placeholder="+974 5555 1234"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-3">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={termsAccepted}
                        onChange={(e) => setTermsAccepted(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#0F1D3A] shrink-0 cursor-pointer"
                      />
                      <span className="text-xs font-medium text-[#0F1D3A]">
                        {t(
                          'Student Agreement: I agree to the Newton Group Computing Competition Terms & Conditions, respectful team collaboration etiquette, and Responsible AI rules (student-led work with transparent AI disclosure in my Reflection Logbook).',
                          'تعهد الطالب: أوافق على شروط وأحكام مسابقة نيوتن للحوسبة وآداب العمل الجماعي وضوابط الاستخدام المسؤول للذكاء الاصطناعي (عمل بقيادة الطالب مع الإفصاح الشفاف في سجل التأمل).',
                        )}
                      </span>
                    </label>
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={parentApproved}
                        onChange={(e) => setParentApproved(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#0F1D3A] shrink-0 cursor-pointer"
                      />
                      <span className="text-xs font-semibold text-[#0F1D3A]">
                        {t(
                          'Parent Approval: I am the parent/legal guardian and I approve my child’s competition registration, Witness ID issuance, and supervised Student Hub account.',
                          'موافقة ولي الأمر: أقر بصفتي ولي أمر الطالب بالموافقة على التسجيل وإصدار بطاقة الشاهد وإنشاء حساب الطالب في البوابة.',
                        )}
                      </span>
                    </label>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={!step1Valid}
                      onClick={() => setStep(2)}
                      className="px-6 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-40 cursor-pointer"
                    >
                      {t('Next: Student Details & Portrait', 'التالي: بيانات الطالب والصورة')}
                    </button>
                  </div>
                </>
              )}

              {/* STEP 2: FULL STUDENT PROFILE & PHOTO */}
              {step === 2 && (
                <>
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      {t('Student Profile & Passport Portrait', 'الملف الشخصي للطالب والصورة')}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">
                      {t(
                        'Your portrait appears on your personal Student Hub profile and official laminated Witness ID.',
                        'تظهر صورتك في ملفك الشخصي بالبوابة وعلى بطاقة الشاهد المغلفة الرسمية.',
                      )}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Student Full Name *', 'اسم الطالب الكامل *')}
                      </label>
                      <input
                        type="text"
                        value={pupilName}
                        onChange={(e) => setPupilName(e.target.value)}
                        placeholder={t('e.g. Rashid Al-Kuwari', 'مثال: راشد الكواري')}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Newton Campus *', 'فرع مدرسة نيوتن *')}
                      </label>
                      <select
                        value={campusCode}
                        onChange={(e) => setCampusCode(e.target.value)}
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
                        {t('Key Stage *', 'المرحلة الدراسية *')}
                      </label>
                      <select
                        value={keyStage}
                        onChange={(e) => handleKeyStageChange(e.target.value as KeyStage)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="KS1">KS1 (Years 1–2)</option>
                        <option value="KS2">KS2 (Years 3–6)</option>
                        <option value="KS3">KS3 (Years 7–9)</option>
                        <option value="KS4">KS4 (Years 10–11)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Year Group *', 'الصف الدراسي *')}
                      </label>
                      <select
                        value={yearGroup}
                        onChange={(e) => setYearGroup(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {YEAR_OPTIONS[keyStage].map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                      {t('Short Bio & Computing Interests (Optional)', 'نبذة قصيرة واهتماماتك التقنية (اختياري)')}
                    </label>
                    <textarea
                      rows={2}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder={t(
                        'e.g. I enjoy Scratch games, digital art, and Qatari maritime history.',
                        'مثال: أهوى برمجة ألعاب Scratch والتصميم الرقمي وتاريخ الغوص القطري.',
                      )}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-[#0F1D3A]">
                        {t('Upload Your Picture (Passport Ratio)', 'ارفع صورتك الشخصية')}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {t('Automatically cropped & optimised for your profile and Witness ID.', 'يتم قص الصورة وضبط حجمها تلقائياً لملفك وبطاقة الشاهد.')}
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F1D3A] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5 text-[#B8860B]" />
                      <span>{photoDataUrl ? t('Change Picture', 'تغيير الصورة') : t('Upload Picture', 'رفع صورة')}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handlePhotoChange(e)}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-xs font-semibold text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
                    >
                      {t('Back', 'رجوع')}
                    </button>
                    <button
                      type="button"
                      disabled={!step2Valid}
                      onClick={() => setStep(3)}
                      className="px-6 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-40 cursor-pointer"
                    >
                      {t('Next: Quest, Team & Tasks', 'التالي: المهمة والفريق')}
                    </button>
                  </div>
                </>
              )}

              {/* STEP 3: QUEST, TEAM MODE & STARTER TASKS */}
              {step === 3 && (
                <>
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      {t('Sign Up for Your Quest, Team & Tasks', 'اختيار المهمة والفريق والمهام الأولية')}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">
                      {t(
                        'Work solo or collaborate in a small team of up to 3 students with a shared Kanban board and live chat.',
                        'اعمل بشكل فردي أو تعاون مع فريق صغير (حتى 3 طلاب) عبر لوحة المهام المشتركة والدردشة الفورية.',
                      )}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Category *', 'الفئة *')}
                      </label>
                      <select
                        value={categoryNum}
                        onChange={(e) => handleCategoryChange(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {stageCategories.map((c) => (
                          <option key={c.num} value={c.num}>
                            {lang === 'ar' ? c.labelAr : c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Heritage Quest *', 'المهمة التراثية *')}
                      </label>
                      <select
                        value={questId}
                        onChange={(e) => setQuestId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {categoryQuests.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.id} — {getLocalizedQuest(q, lang).title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Team Choice */}
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F1D3A]">
                        <Users className="w-4 h-4 text-[#B8860B]" />
                        {t('Project Workspace Mode (Solo or Team up to 3)', 'نمط مساحة العمل (فردي أو فريق حتى 3)')}
                      </span>
                      <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() => setTeamMode('create')}
                          className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                            teamMode === 'create'
                              ? 'bg-[#0F1D3A] text-white'
                              : 'text-slate-600 hover:text-[#0F1D3A]'
                          }`}
                        >
                          {t('Create Workspace', 'إنشاء مساحة جديدة')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setTeamMode('join')}
                          className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                            teamMode === 'join'
                              ? 'bg-[#0F1D3A] text-white'
                              : 'text-slate-600 hover:text-[#0F1D3A]'
                          }`}
                        >
                          {t('Join by Code', 'انضمام برمز فريق')}
                        </button>
                      </div>
                    </div>

                    {teamMode === 'create' ? (
                      <div>
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                          {t('Project / Team Name (Optional — you can invite up to 2 classmates later)', 'اسم المشروع أو الفريق (اختياري)')}
                        </label>
                        <input
                          type="text"
                          value={teamName}
                          onChange={(e) => setTeamName(e.target.value)}
                          placeholder={t('e.g. Desert Rose Coders', 'مثال: مبدعو وردة الصحراء')}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                          {t('Teammate’s Invite Code (e.g. NWT-4829) *', 'رمز دعوة الفريق من زميلك (مثال: NWT-4829) *')}
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={joinCode}
                          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                          placeholder="NWT-XXXX"
                          className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    )}
                  </div>

                  {/* Starter Tasks Checklist (for new workspace) */}
                  {teamMode === 'create' && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[#0F1D3A]">
                        {t('Sign Up for Starter Project Tasks (added to your Kanban board)', 'اختر المهام الأولية لإضافتها للوحة مشروعك')}
                      </p>
                      <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
                        {STARTER_TASKS.map((task) => (
                          <label
                            key={task.id}
                            className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedTasks[task.id])}
                                onChange={(e) =>
                                  setSelectedTasks((prev) => ({
                                    ...prev,
                                    [task.id]: e.target.checked,
                                  }))
                                }
                                className="w-4 h-4 accent-[#0F1D3A] cursor-pointer"
                              />
                              <span className="text-xs font-medium text-slate-800">
                                {lang === 'ar' ? task.titleAr : task.title}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] text-slate-500 shrink-0">
                              {task.dueLabel}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="text-xs font-semibold text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
                    >
                      {t('Back', 'رجوع')}
                    </button>
                    <button
                      type="button"
                      disabled={!step3Valid}
                      onClick={() => {
                        if (!username) setUsername(suggestUsername(pupilName, campusCode));
                        if (!studentEmail && parentEmail.trim()) setStudentEmail(parentEmail.trim().toLowerCase());
                        setStep(4);
                      }}
                      className="px-6 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-40 cursor-pointer"
                    >
                      {t('Next: Set Email & Password', 'التالي: البريد الإلكتروني وكلمة المرور')}
                    </button>
                  </div>
                </>
              )}

              {/* STEP 4: REGISTERED EMAIL, USERNAME & PASSWORD CREDENTIALS */}
              {step === 4 && (
                <form onSubmit={(e) => void handleCompleteSignup(e)} className="space-y-5">
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      {t('Set Your Personal Login Credentials', 'تحديد بيانات الدخول الشخصية')}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">
                      {t(
                        'Your registered email lets you sign in anytime and reset your password automatically by email without contacting an administrator.',
                        'يتيح لك بريدك الإلكتروني المسجل تسجيل الدخول في أي وقت وإعادة تعيين كلمة المرور تلقائياً عبر البريد دون الرجوع للإدارة.',
                      )}
                    </p>
                  </div>

                  {!existingUser && (
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Registered Email Address (Student or Parent Email) *', 'البريد الإلكتروني المسجل (بريد الطالب أو ولي الأمر) *')}
                      </label>
                      <input
                        type="email"
                        dir="ltr"
                        required
                        value={studentEmail}
                        onChange={(e) => setStudentEmail(e.target.value)}
                        placeholder="student@newtonschools.sch.qa"
                        className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">
                        {t(
                          'Automated password reset links will be sent directly to this email address.',
                          'سيتم إرسال روابط إعادة تعيين كلمة المرور تلقائياً إلى هذا البريد الإلكتروني.',
                        )}
                      </p>
                    </div>
                  )}

                  <div className={`grid grid-cols-1 ${existingUser ? '' : 'sm:grid-cols-2'} gap-4`}>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Portal Display Handle *', 'اسم المستخدم للعرض *')}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="rashid.niswb"
                        className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">
                        {t('Lowercase letters, numbers, dots or hyphens.', 'أحرف إنجليزية صغيرة أو أرقام أو نقاط.')}
                      </p>
                    </div>

                    {!existingUser && (
                      <div>
                        <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                          {t('Password (min 6 chars) *', 'كلمة المرور (6 أحرف فأكثر) *')}
                        </label>
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <input
                              type={showRegPass ? 'text' : 'password'}
                              dir="ltr"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              className="w-full ps-3 pe-9 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() => setShowRegPass((v) => !v)}
                              className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F1D3A] cursor-pointer"
                            >
                              {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPassword(generateStrongPassword())}
                            title={t('Generate password', 'توليد كلمة مرور')}
                            className="px-3 py-2 border border-slate-300 rounded-lg text-[#0F1D3A] hover:bg-[#F4F7FB] cursor-pointer"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {regError && (
                    <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
                      {regError}
                    </p>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="text-xs font-semibold text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
                    >
                      {t('Back', 'رجوع')}
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || !step4Valid}
                      className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-40 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#EAD7A4]" />
                      <span>
                        {submitting
                          ? t('Creating Account & Witness ID...', 'جارٍ إنشاء الحساب وبطاقة الشاهد...')
                          : t('Complete Registration & Issue Credentials', 'إتمام التسجيل وإصدار الحساب')}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Right Live Preview Column */}
          <div className="lg:col-span-4 space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#A87B0A]">
                {t('Live Witness ID Preview', 'معاينة بطاقة الشاهد')}
              </p>
              <WitnessIdCard
                serial="WIT-2027-PREVIEW"
                pupilName={pupilName}
                yearGroup={yearGroup}
                keyStage={keyStage}
                campusCode={campusCode}
                categoryNum={categoryNum}
                questId={questId}
                photoDataUrl={photoDataUrl}
                status="submitted"
              />
            </div>

            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
              <EditorialImage
                src={COMPETITION_VISUALS.familyFieldwork}
                alt={t(
                  'Family and students exploring Qatar museum galleries with Witness ID lanyards',
                  'أسرة وطلاب يستكشفون قاعات متاحف قطر وهم يرتدون شرائط بطاقة الشاهد',
                )}
                aspectClass="aspect-[16/9]"
                overlayKicker={t('Family Heritage Visits', 'الزيارات العائلية للمعالم')}
                overlayTitle={t('Your Witness ID Unlocks Guided Research', 'بطاقة الشاهد رفيقتك في البحث الميداني')}
              />
            </div>

            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-5 space-y-2.5 text-xs text-slate-600">
              <p className="font-semibold text-[#0F1D3A]">
                {t('Included in Your Student Account:', 'ماذا يشمل حسابك الشخصي؟')}
              </p>
              <ul className="space-y-1.5">
                {[
                  t('Official serialized Witness ID & print pass', 'بطاقة شاهد رسمية برقم تسلسلي فريد'),
                  t('Dual Competition & Personal Project Timelines', 'جدول زمني مزدوج للمسابقة ومشروعك'),
                  t('Team workspace (up to 3) with Kanban board & live chat', 'مساحة فريق (حتى 3) مع لوحة مهام ودردشة فورية'),
                  t('Direct Student-to-Teacher guidance inbox', 'بريد مباشر لمراسلة معلمي الحوسبة'),
                  t('Achievement badges & printable digital certificate', 'شارات إنجاز وشهادة مشاركة رقمية للطباعة'),
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#B8860B] shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
