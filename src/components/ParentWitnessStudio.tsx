import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FileCheck2,
  FileSignature,
  FolderOpen,
  HelpCircle,
  IdCard,
  LogIn,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  ZoomIn,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CATEGORIES,
  CONSENT_CLAUSES,
  FAQS,
  NEWTON_SCHOOLS,
  QUESTS,
  type KeyStage,
} from '../data/competitionData';
import { getLocalizedQuest } from '../data/questTranslationsAr';
import { useLanguage } from '../i18n/translations';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from './Toast';
import { WitnessIdCard } from './WitnessIdCard';
import { CeremonyConsentStudio } from './CeremonyConsentStudio';
import { OfficialDocumentShell } from './OfficialDocumentShell';
import { PreSubmissionChecker } from './PreSubmissionChecker';
import { AiDisclosureBuilder } from './AiDisclosureBuilder';
import { ConfirmDialog } from './ConfirmDialog';
import { EditorialImage } from './EditorialImage';
import { COMPETITION_VISUALS } from '../lib/brandAssets';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ensureStudentSubmissionFolder,
  getMainCategoryForQuest,
  getStudentSubmissionFolderPathLabel,
  uploadFileToGoogleDrive,
} from '../lib/googleDrive';
import type {
  DriveVaultConfig,
  PortalView,
  SubmissionRecord,
  WitnessIdRecord,
  WitnessStatus,
} from '../types/portal';

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB pre-upload guard

function isValidHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname.includes('.') &&
      parsed.hostname.length >= 4
    );
  } catch {
    return false;
  }
}

function formatDohaTimestamp(date: Date = new Date()): string {
  try {
    return (
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Qatar',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(date) + ' GMT+3 (Doha)'
    );
  } catch {
    return `${date.toISOString()} (GMT+3)`;
  }
}

interface SubmissionReceiptInfo {
  referenceId: string;
  dohaTimestamp: string;
  witnessSerial: string;
  pupilName: string;
  campusCode: string;
  questId: string;
  standardFilename: string;
  projectUrl: string;
}

type ParentTab = 'apply' | 'track' | 'consent' | 'submit' | 'faq';

interface ParentWitnessStudioProps {
  embeddedInHub?: boolean;
  initialTab?: ParentTab;
  onNavigate?: (view: PortalView) => void;
}

const YEAR_OPTIONS: Record<KeyStage, string[]> = {
  KS1: ['Year 1', 'Year 2'],
  KS2: ['Year 3', 'Year 4', 'Year 5', 'Year 6'],
  KS3: ['Year 7', 'Year 8', 'Year 9'],
  KS4: ['Year 10', 'Year 11'],
};

function generateWitnessSerial(campusCode: string): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  const tag = campusCode.slice(0, 3).toUpperCase();
  return `WIT-2027-${tag}${rand}`;
}

async function renderCroppedPortrait(
  src: string,
  zoom = 1,
  offsetX = 0,
  offsetY = 0,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Selected file is not a valid image.'));
    img.onload = () => {
      const targetW = 180;
      const targetH = 220;
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas unavailable.'));

      const baseScale = Math.max(targetW / img.width, targetH / img.height);
      const scale = baseScale * zoom;
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (targetW - drawW) / 2 + (offsetX / 100) * targetW;
      const dy = (targetH - drawH) / 2 + (offsetY / 100) * targetH;

      ctx.fillStyle = '#EEF2F7';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, dx, dy, drawW, drawH);

      let quality = 0.8;
      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      while (dataUrl.length > 42000 && quality > 0.35) {
        quality -= 0.08;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      resolve(dataUrl);
    };
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

export function ParentWitnessStudio({
  embeddedInHub = false,
  initialTab = 'track',
  onNavigate,
}: ParentWitnessStudioProps = {}) {
  const { lang, t } = useLanguage();
  const {
    user,
    studentProfile,
    isFaculty,
    authReady,
    signingIn,
    signInWithGoogle,
    driveAccessToken,
    connectGoogleDrive,
  } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<ParentTab>(embeddedInHub ? initialTab : 'apply');

  // Stepper state (1 -> 2 -> 3) & Edit/Resubmit mode
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [editingRecord, setEditingRecord] = useState<WitnessIdRecord | null>(null);
  const [checkedClauses, setCheckedClauses] = useState<Record<string, boolean>>({});
  const [parentName, setParentName] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [parentPhone, setParentPhone] = useState('+974 ');

  const [pupilName, setPupilName] = useState('');
  const [campusCode, setCampusCode] = useState('NISWB');
  const [keyStage, setKeyStage] = useState<KeyStage>('KS2');
  const [yearGroup, setYearGroup] = useState('Year 5');
  const [categoryNum, setCategoryNum] = useState(3);
  const [questId, setQuestId] = useState('C3-QNL1');
  const [rawPhotoSrc, setRawPhotoSrc] = useState('');
  const [photoZoom, setPhotoZoom] = useState(1);
  const [photoOffsetX, setPhotoOffsetX] = useState(0);
  const [photoOffsetY, setPhotoOffsetY] = useState(0);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [submittingId, setSubmittingId] = useState(false);

  // Cloud lists for logged-in family
  const [myWitnessIds, setMyWitnessIds] = useState<WitnessIdRecord[]>([]);
  const [mySubmissions, setMySubmissions] = useState<SubmissionRecord[]>([]);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [serialFilter, setSerialFilter] = useState('');
  const [printTarget, setPrintTarget] = useState<WitnessIdRecord | null>(null);
  const [driveVault, setDriveVault] = useState<DriveVaultConfig | null>(null);

  // Project submission form
  const [subSerial, setSubSerial] = useState('');
  const [subPupil, setSubPupil] = useState('');
  const [subProjectTitle, setSubProjectTitle] = useState('');
  const [subCampus, setSubCampus] = useState('NISWB');
  const [subQuestId, setSubQuestId] = useState('C3-QNL1');
  const [subProjectUrl, setSubProjectUrl] = useState('');
  const [subDriveFileId, setSubDriveFileId] = useState('');
  const [subWalkthroughUrl, setSubWalkthroughUrl] = useState('');
  const [subLogbookSummary, setSubLogbookSummary] = useState('');
  const [submittingProject, setSubmittingProject] = useState(false);
  const [pendingDriveFile, setPendingDriveFile] = useState<File | null>(null);
  const [uploadingToDrive, setUploadingToDrive] = useState(false);
  const [fileSizeError, setFileSizeError] = useState('');
  const [submissionReceipt, setSubmissionReceipt] = useState<SubmissionReceiptInfo | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  const duplicateSubmission = useMemo(() => {
    const cleanSerial = subSerial.trim().toUpperCase();
    return mySubmissions.find(
      (s) =>
        (cleanSerial && s.witnessSerial.toUpperCase() === cleanSerial) ||
        (s.questId === subQuestId &&
          subPupil.trim().length >= 2 &&
          s.pupilName.trim().toLowerCase() === subPupil.trim().toLowerCase()),
    );
  }, [mySubmissions, subSerial, subQuestId, subPupil]);

  const selectedSubQuest = useMemo(
    () => QUESTS.find((item) => item.id === subQuestId) ?? QUESTS[0],
    [subQuestId],
  );
  const isProgrammingSubmission =
    selectedSubQuest.catNum === 5 ||
    selectedSubQuest.catNum === 7 ||
    selectedSubQuest.catNum === 9;
  const studentSubmissionFolderPath = useMemo(
    () => getStudentSubmissionFolderPathLabel(subCampus, subQuestId),
    [subCampus, subQuestId],
  );
  const cachedSubmissionFolderUrl = useMemo(() => {
    const campusEntry = driveVault?.campusFolders?.[subCampus];
    const { skillCategory, keyStage: ks } = getMainCategoryForQuest(subQuestId);
    const skillCatEntry = campusEntry?.skillCategories?.[skillCategory];
    const ksEntry = skillCatEntry?.keyStages?.[ks];
    return ksEntry?.folderUrl || skillCatEntry?.folderUrl || campusEntry?.folderUrl || '';
  }, [driveVault, subCampus, subQuestId]);

  // FAQ state
  const [faqQuery, setFaqQuery] = useState('');
  const [openFaqId, setOpenFaqId] = useState<number | null>(1);

  // Pre-fill student & parent fields from signed-in Student Profile or Google account
  useEffect(() => {
    if (studentProfile) {
      setPupilName((prev) => prev || studentProfile.pupilName || '');
      setCampusCode(studentProfile.campusCode || 'NISWB');
      setKeyStage(studentProfile.keyStage || 'KS2');
      setYearGroup(studentProfile.yearGroup || 'Year 5');
      setCategoryNum(studentProfile.categoryNum || 3);
      setQuestId(studentProfile.questId || 'C3-QNL1');
      setParentName((prev) => prev || studentProfile.parentName || '');
      setParentEmail((prev) => prev || studentProfile.parentEmail || '');
      setParentPhone((prev) =>
        prev && prev.trim() !== '+974' ? prev : studentProfile.parentPhone || '+974 ',
      );
      if (studentProfile.photoDataUrl) {
        setPhotoDataUrl((prev) => prev || studentProfile.photoDataUrl);
      }
      setSubSerial((prev) => prev || studentProfile.witnessSerial || '');
      setSubPupil((prev) => prev || studentProfile.pupilName || '');
      setSubCampus(studentProfile.campusCode || 'NISWB');
      setSubQuestId(studentProfile.questId || 'C3-QNL1');
    } else if (user) {
      setParentEmail((prev) => prev || user.email || '');
      setParentName((prev) => prev || user.displayName || '');
    }
  }, [studentProfile, user]);

  // Subscribe to family's own Witness IDs & Submissions
  useEffect(() => {
    if (!authReady || !user) {
      setMyWitnessIds([]);
      setMySubmissions([]);
      return;
    }

    setLoadingCloud(true);
    const wQuery = query(
      collection(db, 'witness_ids'),
      where('ownerUid', '==', user.uid),
      limit(25),
    );
    const unsubW = onSnapshot(
      wQuery,
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WitnessIdRecord, 'id'>),
        }));
        setMyWitnessIds(rows);
        setLoadingCloud(false);
      },
      (err) => {
        setLoadingCloud(false);
        handleFirestoreError(err, OperationType.LIST, 'witness_ids');
      },
    );

    const sQuery = query(
      collection(db, 'submissions'),
      where('ownerUid', '==', user.uid),
      limit(25),
    );
    const unsubS = onSnapshot(
      sQuery,
      (snap) => {
        setMySubmissions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubmissionRecord, 'id'>) })),
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'submissions');
      },
    );

    void getDoc(doc(db, 'config', 'drive_vault'))
      .then((snap) => {
        if (snap.exists()) {
          setDriveVault(snap.data() as DriveVaultConfig);
        }
      })
      .catch(() => {
        // Optional Drive vault config
      });

    return () => {
      unsubW();
      unsubS();
    };
  }, [authReady, user]);

  // Keep category & quest synchronized when keyStage changes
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
    parentName.trim().length >= 2 &&
    parentEmail.trim().includes('@') &&
    parentPhone.trim().length >= 7;

  const step2Valid = pupilName.trim().length >= 2 && Boolean(questId);

  // Re-render passport portrait smoothly when zoom/framing sliders adjust
  useEffect(() => {
    if (!rawPhotoSrc) return;
    let cancelled = false;
    void renderCroppedPortrait(rawPhotoSrc, photoZoom, photoOffsetX, photoOffsetY)
      .then((out) => {
        if (!cancelled) setPhotoDataUrl(out);
      })
      .catch(() => {
        // Ignore transient render error
      });
    return () => {
      cancelled = true;
    };
  }, [rawPhotoSrc, photoZoom, photoOffsetX, photoOffsetY]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await readFileAsDataUrl(file);
      setRawPhotoSrc(raw);
      setPhotoZoom(1);
      setPhotoOffsetX(0);
      setPhotoOffsetY(0);
      const compressed = await renderCroppedPortrait(raw, 1, 0, 0);
      setPhotoDataUrl(compressed);
      showToast(
        t('Portrait loaded — adjust zoom or position below for crisp lamination.', 'تم تحميل الصورة — يمكنك ضبط التكبير والموضع أدناه لطباعة واضحة.'),
        'success',
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('Image upload failed.', 'فشل رفع الصورة.'),
        'error',
      );
    }
  };

  const handleStartEditWitnessId = (w: WitnessIdRecord) => {
    setEditingRecord(w);
    setCheckedClauses(Object.fromEntries(CONSENT_CLAUSES.map((c) => [c.id, true])));
    setParentName(w.parentName);
    setParentEmail(w.parentEmail);
    setParentPhone(w.parentPhone);
    setPupilName(w.pupilName);
    setCampusCode(w.campusCode);
    setKeyStage(w.keyStage);
    setYearGroup(w.yearGroup);
    setCategoryNum(w.categoryNum);
    setQuestId(w.questId);
    setRawPhotoSrc('');
    setPhotoZoom(1);
    setPhotoOffsetX(0);
    setPhotoOffsetY(0);
    setPhotoDataUrl(w.photoDataUrl || '');
    setStep(2);
    setActiveTab('apply');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditingRecord(null);
    setPupilName('');
    setRawPhotoSrc('');
    setPhotoDataUrl('');
    setStep(1);
  };

  const handlePrintSingleCard = (w: WitnessIdRecord) => {
    setPrintTarget(w);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const handleSubmitWitnessId = async () => {
    if (!user) {
      showToast(
        t('Please sign in with Google to submit your Witness ID application.', 'يرجى تسجيل الدخول بحساب جوجل لإرسال طلب بطاقة الشاهد.'),
        'info',
      );
      return;
    }
    if (!step1Valid || !step2Valid) {
      showToast(t('Please complete all required consent and pupil fields.', 'يرجى استكمال جميع الحقول المطلوبة.'), 'error');
      return;
    }

    setSubmittingId(true);
    try {
      if (editingRecord) {
        await updateDoc(doc(db, 'witness_ids', editingRecord.id), {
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
          status: 'submitted',
          updatedAt: serverTimestamp(),
        });
        showToast(
          t(
            `Witness ID ${editingRecord.serial} updated and resubmitted for faculty approval.`,
            `تم تحديث بطاقة الشاهد ${editingRecord.serial} وإعادة إرسالها للاعتماد.`,
          ),
          'success',
        );
        setEditingRecord(null);
      } else {
        const serial = generateWitnessSerial(campusCode);
        await addDoc(collection(db, 'witness_ids'), {
          serial,
          ownerUid: user.uid,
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
        showToast(
          t(
            `Witness ID ${serial} registered! Added to NIS-WESTBAY approval & print queue.`,
            `تم تسجيل بطاقة الشاهد ${serial} بنجاح وإضافتها لقائمة الاعتماد والطباعة.`,
          ),
          'success',
        );
      }

      setPupilName('');
      setRawPhotoSrc('');
      setPhotoDataUrl('');
      setStep(1);
      setActiveTab('track');
    } catch (err) {
      handleFirestoreError(err, editingRecord ? OperationType.UPDATE : OperationType.CREATE, 'witness_ids');
    } finally {
      setSubmittingId(false);
    }
  };

  const computedSubmissionFilename = useMemo(() => {
    const q = QUESTS.find((item) => item.id === subQuestId) ?? QUESTS[0];
    const cat = CATEGORIES.find((c) => c.num === q.catNum);
    const cleanPupil = (subPupil.trim() || 'PupilName')
      .replace(/[^a-zA-Z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '_');
    const ext = q.catName === 'Programming' ? '.zip' : '.pdf';
    return `${subCampus}_${q.ks}_Cat${q.catNum}_${cat?.fnVal ?? 'Project'}_${q.code}_${cleanPupil}${ext}`;
  }, [subCampus, subQuestId, subPupil]);

  const handlePrefillFromWitnessId = (w: WitnessIdRecord) => {
    setSubSerial(w.serial);
    setSubPupil(w.pupilName);
    setSubCampus(w.campusCode);
    setSubQuestId(w.questId);
  };

  const handleConfirmDirectDriveUpload = async () => {
    if (!pendingDriveFile) return;
    setUploadingToDrive(true);
    try {
      const token = driveAccessToken || (await connectGoogleDrive());
      if (!token) {
        showToast(
          t(
            'Google Drive permission was not granted. You can still paste any shareable project link below.',
            'لم يتم منح إذن جوجل درايف. لا يزال بإمكانك لصق رابط المشروع أدناه.',
          ),
          'info',
        );
        return;
      }
      const targetFolder = await ensureStudentSubmissionFolder(
        token,
        driveVault,
        subCampus,
        subQuestId,
      );
      const extMatch = pendingDriveFile.name.match(/\.[a-zA-Z0-9]+$/);
      const safeFilename = `${computedSubmissionFilename.replace(/\.[a-zA-Z0-9]+$/, '')}${extMatch ? extMatch[0] : ''}`;
      const uploaded = await uploadFileToGoogleDrive(token, pendingDriveFile, safeFilename, {
        parentFolderId: targetFolder.folderId,
        shareAnyoneReader: true,
      });
      setSubProjectUrl(uploaded.webViewLink);
      setSubDriveFileId(uploaded.id);
      if (!subProjectTitle.trim()) {
        setSubProjectTitle(pendingDriveFile.name.replace(/\.[^.]+$/, ''));
      }
      showToast(
        t(
          `Uploaded cleanly into ${targetFolder.pathLabel} and linked automatically!`,
          'تم رفع ملف المشروع في مجلد الفئة والمرحلة الدراسية المخصص وربطه تلقائياً!',
        ),
        'success',
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : t('Could not upload file to Google Drive.', 'تعذر رفع الملف إلى جوجل درايف.'),
        'error',
      );
    } finally {
      setUploadingToDrive(false);
      setPendingDriveFile(null);
    }
  };

  const handleCopyReceipt = async (receipt: SubmissionReceiptInfo) => {
    const text = [
      'THE WITNESSES — 5TH ANNUAL NEWTON GROUP COMPUTING COMPETITION',
      'OFFICIAL PROJECT SUBMISSION RECEIPT',
      `Firestore Reference ID: ${receipt.referenceId}`,
      `Doha Timestamp: ${receipt.dohaTimestamp}`,
      `Witness Serial: ${receipt.witnessSerial}`,
      `Pupil: ${receipt.pupilName} (${receipt.campusCode})`,
      `Quest: ${receipt.questId}`,
      `Standard Filename: ${receipt.standardFilename}`,
      `Project URL: ${receipt.projectUrl}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReceipt(true);
      showToast(t('Official receipt copied to clipboard.', 'تم نسخ إيصال التسليم الرسمي.'), 'success');
      window.setTimeout(() => setCopiedReceipt(false), 2000);
    } catch {
      showToast(t('Unable to copy receipt automatically.', 'تعذر نسخ الإيصال تلقائياً.'), 'info');
    }
  };

  const handleSubmitProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast(t('Please sign in to upload your project submission.', 'يرجى تسجيل الدخول لرفع المشروع.'), 'info');
      return;
    }
    const serialClean = subSerial.trim().toUpperCase();
    if (!/^WIT-2027-[A-Z0-9-]+$/.test(serialClean)) {
      showToast(
        t('Enter a valid Witness ID serial (e.g. WIT-2027-NIS1234).', 'أدخل رقماً تسلسلياً صحيحاً لبطاقة الشاهد (مثال: WIT-2027-NIS1234).'),
        'error',
      );
      return;
    }
    if (!isValidHttpUrl(subProjectUrl)) {
      showToast(
        t(
          'Enter a valid project URL starting with http:// or https:// (e.g. https://drive.google.com/...).',
          'أدخل رابط مشروع صحيحاً يبدأ بـ http:// أو https:// (مثال: https://drive.google.com/...).',
        ),
        'error',
      );
      return;
    }
    if (subLogbookSummary.trim().length < 10) {
      showToast(
        t('Provide at least a brief Reflection Logbook summary (10+ characters).', 'أدخل ملخصاً موجزاً لسجل التأمل (10 أحرف على الأقل).'),
        'error',
      );
      return;
    }

    const q = QUESTS.find((item) => item.id === subQuestId) ?? QUESTS[0];
    const requiresWalkthrough = q.catNum === 5 || q.catNum === 7 || q.catNum === 9;
    if (requiresWalkthrough && !isValidHttpUrl(subWalkthroughUrl)) {
      showToast(
        t(
          'Programming Categories 5, 7, and 9 require a valid http(s):// 2–3 minute walkthrough video link.',
          'تتطلب فئات البرمجة 5 و7 و9 رابط فيديو شرح صحيحاً يبدأ بـ http:// أو https:// (2–3 دقائق).',
        ),
        'error',
      );
      return;
    }
    setSubmittingProject(true);
    try {
      const cleanProjectUrl = subProjectUrl.trim().slice(0, 500);
      const cleanFilename = computedSubmissionFilename.slice(0, 180);
      const cleanPupil = subPupil.trim().slice(0, 100);
      const payload: Record<string, unknown> = {
        ownerUid: user.uid,
        witnessSerial: serialClean,
        pupilName: cleanPupil,
        campusCode: subCampus,
        keyStage: q.ks,
        categoryNum: q.catNum,
        questId: q.id,
        standardFilename: cleanFilename,
        projectUrl: cleanProjectUrl,
        walkthroughUrl: requiresWalkthrough ? subWalkthroughUrl.trim().slice(0, 500) : '',
        logbookSummary: subLogbookSummary.trim().slice(0, 2000),
        moderationStatus: 'pending',
        moderatorNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (subProjectTitle.trim()) {
        payload.projectTitle = subProjectTitle.trim().slice(0, 140);
      }
      if (subDriveFileId.trim()) {
        payload.driveFileId = subDriveFileId.trim().slice(0, 140);
      }
      const docRef = await addDoc(collection(db, 'submissions'), payload);
      setSubmissionReceipt({
        referenceId: docRef.id,
        dohaTimestamp: formatDohaTimestamp(new Date()),
        witnessSerial: serialClean,
        pupilName: cleanPupil,
        campusCode: subCampus,
        questId: q.id,
        standardFilename: cleanFilename,
        projectUrl: cleanProjectUrl,
      });
      showToast(
        t(
          `Project submitted! Official Receipt Reference: ${docRef.id}`,
          `تم تسليم المشروع بنجاح! رقم المرجع الرسمي: ${docRef.id}`,
        ),
        'success',
      );
      setSubProjectTitle('');
      setSubProjectUrl('');
      setSubDriveFileId('');
      setSubWalkthroughUrl('');
      setSubLogbookSummary('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'submissions');
    } finally {
      setSubmittingProject(false);
    }
  };

  const filteredWitnessIds = useMemo(() => {
    const q = serialFilter.trim().toLowerCase();
    if (!q) return myWitnessIds;
    return myWitnessIds.filter(
      (w) => w.serial.toLowerCase().includes(q) || w.pupilName.toLowerCase().includes(q),
    );
  }, [myWitnessIds, serialFilter]);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return FAQS;
    return FAQS.filter(
      (f) =>
        f.q.toLowerCase().includes(q) ||
        f.a.toLowerCase().includes(q) ||
        f.qAr.includes(faqQuery.trim()) ||
        f.aAr.includes(faqQuery.trim()),
    );
  }, [faqQuery]);

  const statusSteps: { key: WitnessStatus; label: string }[] = [
    { key: 'submitted', label: t('Submitted', 'تم الإرسال') },
    { key: 'verified', label: t('Approved', 'تم الاعتماد') },
    { key: 'printed', label: t('Printed', 'تمت الطباعة') },
    { key: 'dispatched', label: t('Dispatched', 'أُرسلت للفرع') },
  ];

  const tabs: { id: ParentTab; label: string; icon: React.ReactNode }[] = [
    { id: 'apply', label: editingRecord ? t('Edit & Resubmit ID', 'تعديل وإعادة الإرسال') : t('Apply for Witness ID', 'طلب بطاقة الشاهد'), icon: <IdCard className="w-4 h-4" /> },
    { id: 'track', label: t('My Witness ID & Print', 'بطاقة الشاهد والطباعة'), icon: <Clock className="w-4 h-4" /> },
    ...(!embeddedInHub && (studentProfile?.ceremonyInvited || isFaculty)
      ? [{ id: 'consent' as const, label: t('Ceremony Consent', 'موافقة الحفل'), icon: <FileSignature className="w-4 h-4" /> }]
      : []),
    { id: 'submit', label: t('Submit Project', 'تسليم المشروع'), icon: <Upload className="w-4 h-4" /> },
    { id: 'faq', label: t('14-Question FAQ', 'الأسئلة الشائعة (14)'), icon: <HelpCircle className="w-4 h-4" /> },
  ];

  // Standalone route shows Student Hub notice PLUS the full searchable 14 Official FAQs publicly (no login required)
  if (!embeddedInHub && !studentProfile && !isFaculty) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 min-h-[240px]">
            <EditorialImage
              src={COMPETITION_VISUALS.familyFieldwork}
              alt={t(
                'Parents and children wearing maroon Witness ID lanyards exploring a museum gallery in Doha together',
                'أولياء الأمور والطلاب يرتدون شرائط بطاقة الشاهد أثناء زيارتهم الميدانية لأحد متاحف الدوحة',
              )}
              aspectClass="aspect-[4/3] lg:aspect-auto lg:h-full"
              overlayKicker={t('Family Fieldwork & Official Pass', 'الزيارات العائلية والبطاقة الرسمية')}
              overlayTitle={t('Explore Qatar’s Landmarks Together', 'استكشفوا معالم قطر معاً')}
            />
          </div>

          <div className="lg:col-span-7 p-7 sm:p-10 space-y-5 flex flex-col justify-center">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#A87B0A]">
              {t('Account-Protected Student Operations', 'خدمات الطلاب المحمية بالحساب')}
            </p>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F1D3A]">
              {t(
                'Witness ID Studio & Project Submissions Move to Student Hub',
                'مركز بطاقة الشاهد وتسليم المشاريع أصبح داخل بوابة الطالب',
              )}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {t(
                'To keep applicant records verified and let every student manage their Witness ID pass, 5-Step Quest Roadmap, official documents, and final project upload in one secure place, please register or sign in through the Student Hub.',
                'لضمان التحقق من طلبات بطاقة الشاهد وتمكين كل طالب من إدارة بطاقته وخارطة مهمته ومستنداته الرسمية وتسليم مشروعه النهائي في مكان واحد آمن، يرجى التسجيل أو تسجيل الدخول عبر بوابة الطالب.',
              )}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate?.('student')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4 text-[#EAD7A4]" />
                <span>{t('Go to Student Hub (Log In / Sign Up)', 'الانتقال إلى بوابة الطالب (دخول / تسجيل)')}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('resources')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-[#F4F7FB] transition-colors cursor-pointer"
              >
                <span>{t('Browse Official Packs', 'استعراض الأدلة الرسمية')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Public 14 Official FAQs — Always Open Without Login */}
        <section
          aria-labelledby="public-official-faqs-heading"
          className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <p className="text-xs font-semibold tracking-wider uppercase text-[#A87B0A]">
                {t('Public Family & Student Help Centre · No Login Required', 'مركز مساعدة الأسر والطلاب · متاح للجميع دون تسجيل دخول')}
              </p>
              <h2
                id="public-official-faqs-heading"
                className="font-serif text-2xl sm:text-3xl font-bold text-[#0F1D3A] mt-1"
              >
                {t('14 Official Competition FAQs', 'الأسئلة الشائعة الرسمية للمسابقة (14 سؤالاً)')}
              </h2>
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={faqQuery}
                onChange={(e) => setFaqQuery(e.target.value)}
                placeholder={t(
                  'Search all 14 FAQs (AI, teams, lanyard, video)...',
                  'ابحث في الأسئلة الـ14 (الذكاء الاصطناعي، الفرق، البطاقة)...',
                )}
                className="w-full ps-9 pe-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>
          </div>

          {filteredFaqs.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              {t('No matching FAQs found. Try another keyword.', 'لم يتم العثور على أسئلة مطابقة. جرّب كلمة بحث أخرى.')}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white overflow-hidden">
              {filteredFaqs.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div key={faq.id}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-start hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-[#0F1D3A] leading-snug">
                        <span className="font-mono text-xs text-[#A87B0A] me-2 tabular-nums">
                          {String(faq.id).padStart(2, '0')}.
                        </span>
                        {lang === 'ar' ? faq.qAr : faq.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#0F1D3A]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-5 text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3 bg-[#F8FAFC]/50">
                        <CheckCircle2 className="w-4 h-4 text-[#B8860B] inline me-2 -mt-0.5" />
                        {lang === 'ar' ? faq.aAr : faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  const activePrintCard = printTarget ?? myWitnessIds[0] ?? null;

  return (
    <div className="w-full">
      {/* Dedicated Single-Card A4 Fold-Over Print Sheet — Official Newton House Style */}
      {activePrintCard && activeTab !== 'consent' && (
        <div className="hidden print-only">
          <OfficialDocumentShell
            title="Official Witness ID Fold-Over Lanyard Sheet"
            subtitle="Trim along the outer crop guides, fold along the central dashed line, and laminate for official heritage visits and the NIA-LUSAIL Grand Finale."
            categoryLabel="Official Identification & Safeguarding Pass"
            documentCode={`NGCC-2027-ID-${activePrintCard.serial}`}
            audienceLabel={`${activePrintCard.campusCode} · ${activePrintCard.yearGroup}`}
            verificationNote={
              activePrintCard.status === 'verified' ||
              activePrintCard.status === 'printed' ||
              activePrintCard.status === 'dispatched'
                ? 'Faculty Approved'
                : undefined
            }
            metaStrip={[
              { label: 'Pupil Full Name', value: activePrintCard.pupilName },
              { label: 'Witness Serial', value: activePrintCard.serial, mono: true },
              { label: 'Newton Campus', value: `${activePrintCard.campusCode} (${activePrintCard.keyStage})` },
              { label: 'Chosen Quest', value: activePrintCard.questId, mono: true },
            ]}
          >
            <div className="max-w-[740px] mx-auto py-3">
              <WitnessIdCard
                serial={activePrintCard.serial}
                pupilName={activePrintCard.pupilName}
                yearGroup={activePrintCard.yearGroup}
                keyStage={activePrintCard.keyStage}
                campusCode={activePrintCard.campusCode}
                categoryNum={activePrintCard.categoryNum}
                questId={activePrintCard.questId}
                photoDataUrl={activePrintCard.photoDataUrl}
                parentName={activePrintCard.parentName}
                parentPhone={activePrintCard.parentPhone}
                status={activePrintCard.status}
                reviewedBy={activePrintCard.reviewedBy}
                batchLabel={activePrintCard.batchLabel}
                side="duplex"
                showCropMarks
                showLanyardSlot
                compact
              />
            </div>
          </OfficialDocumentShell>
        </div>
      )}

      <div className={`${activeTab === 'consent' ? '' : 'no-print'} ${embeddedInHub ? 'space-y-6' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8'}`}>
      {/* Header */}
      <div className={`no-print ${embeddedInHub ? 'bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4' : 'border-b border-slate-200 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-6'}`}>
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-wider text-[#A87B0A] mb-1">
            {embeddedInHub
              ? t('Verified Student Account · Witness ID & Final Upload', 'حساب الطالب الموثّق · بطاقة الشاهد والتسليم النهائي')
              : t('For Students & Families · Secure Cloud Portal', 'للطلاب والأسر · بوابة سحابية آمنة')}
          </p>
          <h2 className={`font-serif font-bold text-[#0F1D3A] ${embeddedInHub ? 'text-xl sm:text-2xl' : 'text-3xl sm:text-4xl'}`}>
            {t('Witness ID Studio & Project Submissions', 'مركز بطاقة الشاهد وتسليم المشاريع')}
          </h2>
          {!embeddedInHub && (
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              {t(
                'Complete safeguarding consent, upload a portrait for your laminated Witness ID pass, track dispatch to campus, and submit finished portfolios securely.',
                'أكمل موافقة ولي الأمر، ارفع صورة الطالب لإصدار بطاقة الشاهد المغلفة، تابع حالة التوصيل للفرع، وسلّم المشروع النهائي بأمان.',
              )}
            </p>
          )}
        </div>

        {/* Clean 4-Tab Sub-Journey Switcher */}
        <div className="flex items-center gap-1 p-1 bg-[#F4F7FB] border border-slate-200 rounded-lg overflow-x-auto shrink-0">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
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
      </div>

      {/* Sign-In Notice Banner for Cloud Tabs (apply/track/submit) */}
      {!user && activeTab !== 'faq' && (
        <div className="bg-[#FBF6E8] border border-[#EAD7A4] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#0F1D3A]">
              {t('Sign in with Google to protect your child’s privacy', 'سجل الدخول بحساب جوجل لحماية خصوصية بيانات طفلك')}
            </p>
            <p className="text-xs text-slate-700 leading-relaxed">
              {t(
                'Witness ID applications and portrait photos are strictly isolated to your family account and verified Newton Computing faculty.',
                'بيانات بطاقة الشاهد وصور الطلاب محمية بالكامل ولا يمكن الاطلاع عليها إلا من حسابك ومعلمي الحوسبة المعتمدين في نيوتن.',
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void signInWithGoogle()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] shrink-0 whitespace-nowrap cursor-pointer"
          >
            <LogIn className="w-4 h-4 text-[#EAD7A4]" />
            <span>{t('Sign In with Google', 'الدخول عبر جوجل')}</span>
          </button>
        </div>
      )}

      {/* TAB 1: APPLY FOR WITNESS ID (3-Step Stepper) */}
      {activeTab === 'apply' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Stepper Main Form */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Stepper Progress Bar */}
            <div className="grid grid-cols-3 border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold">
              {[
                { n: 1 as const, label: t('1. Parental Consent', '1. موافقة ولي الأمر') },
                { n: 2 as const, label: t('2. Pupil & Portrait', '2. بيانات الطالب والصورة') },
                { n: 3 as const, label: t('3. Review & Submit', '3. المراجعة والإرسال') },
              ].map((s) => (
                <button
                  key={s.n}
                  type="button"
                  onClick={() => {
                    if (s.n === 1) setStep(1);
                    else if (s.n === 2 && step1Valid) setStep(2);
                    else if (s.n === 3 && step1Valid && step2Valid) setStep(3);
                  }}
                  className={`py-3.5 px-3 text-center border-b-2 transition-colors cursor-pointer ${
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
              {editingRecord && (
                <div className="p-4 rounded-xl bg-[#FBF6E8] border border-[#C99A2E]/50 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#0F1D3A]">
                      {t('Editing Witness ID:', 'تعديل بطاقة الشاهد:')} <span className="font-mono">{editingRecord.serial}</span>
                    </p>
                    {editingRecord.reviewNote && (
                      <p className="text-rose-800 mt-1">
                        <strong>{t('Faculty Revision Request:', 'ملاحظة المعلم المطلوبة:')}</strong> {editingRecord.reviewNote}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold hover:text-[#0F1D3A] cursor-pointer"
                  >
                    {t('Cancel Edit', 'إلغاء التعديل')}
                  </button>
                </div>
              )}

              {step === 1 && (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                        {t('Safeguarding & Competition Agreement', 'اتفاقية السلامة والمشاركة')}
                      </h2>
                      <p className="text-xs text-slate-600 mt-1">
                        {t(
                          'Please read and tick all 5 safeguarding clauses and enter parent contact details to proceed.',
                          'يرجى قراءة البنود الخمسة والموافقة عليها وإدخال بيانات التواصل لولي الأمر للمتابعة.',
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCheckedClauses(
                          allClausesChecked
                            ? {}
                            : Object.fromEntries(CONSENT_CLAUSES.map((c) => [c.id, true])),
                        )
                      }
                      className="text-xs font-semibold text-[#0F1D3A] underline underline-offset-4 hover:text-[#B8860B] cursor-pointer shrink-0"
                    >
                      {allClausesChecked
                        ? t('Uncheck All', 'إلغاء تحديد الكل')
                        : t('Agree to All 5 Clauses', 'الموافقة على جميع البنود (5)')}
                    </button>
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
                            setCheckedClauses((prev) => ({
                              ...prev,
                              [clause.id]: e.target.checked,
                            }))
                          }
                          className="mt-1 w-4 h-4 accent-[#0F1D3A] shrink-0 cursor-pointer"
                        />
                        <div className="space-y-1">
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

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Parent Full Name *', 'اسم ولي الأمر الكامل *')}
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
                        {t('Parent Email *', 'البريد الإلكتروني *')}
                      </label>
                      <input
                        type="email"
                        value={parentEmail}
                        onChange={(e) => setParentEmail(e.target.value)}
                        placeholder="parent@example.com"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Qatar Mobile (+974) *', 'رقم الجوال القطري (+974) *')}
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

                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      disabled={!step1Valid}
                      onClick={() => setStep(2)}
                      className="px-6 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      {t('Continue to Pupil Details', 'المتابعة إلى بيانات الطالب')}
                    </button>
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      {t('Pupil Details, Quest & Passport Portrait', 'بيانات الطالب والمهمة والصورة الشخصية')}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">
                      {t(
                        'Uploaded photos are cropped automatically to passport dimensions for crisp lanyard lamination.',
                        'يتم قص الصورة تلقائياً بمقاس جواز السفر لضمان جودة طباعة وتغليف بطاقة الشاهد.',
                      )}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Pupil Full Name *', 'اسم الطالب الكامل *')}
                      </label>
                      <input
                        type="text"
                        value={pupilName}
                        onChange={(e) => setPupilName(e.target.value)}
                        placeholder={t('As registered at Newton school', 'الاسم المسجل في المدرسة')}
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

                    <div>
                      <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                        {t('Competition Category *', 'فئة المسابقة *')}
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
                        {t('Selected Quest *', 'المهمة المختارة *')}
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

                  {/* Interactive Passport Photo Framing Studio */}
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold text-[#0F1D3A]">
                          {t('Pupil Passport Portrait Studio (Recommended for Lamination)', 'استوديو صورة الطالب الشخصية (للتغليف والطباعة)')}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {t('JPG or PNG · Frame face clearly against a bright background; auto-cropped to 3:4 passport ratio.', 'صيغة JPG أو PNG · وجّه الوجه بوضوح مع خلفية فاتحة؛ يتم القص تلقائياً بمقاس جواز السفر.')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {photoDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setRawPhotoSrc('');
                              setPhotoDataUrl('');
                              setPhotoZoom(1);
                              setPhotoOffsetX(0);
                              setPhotoOffsetY(0);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{t('Remove', 'إزالة')}</span>
                          </button>
                        )}
                        <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F1D3A] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-[#B8860B]" />
                          <span>
                            {photoDataUrl
                              ? t('Replace Photo', 'تغيير الصورة')
                              : t('Upload Photo', 'رفع صورة')}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handlePhotoUpload(e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    {rawPhotoSrc && (
                      <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                        <div>
                          <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 mb-1">
                            <span className="inline-flex items-center gap-1">
                              <ZoomIn className="w-3 h-3 text-[#B8860B]" />
                              {t('Zoom', 'التكبير')}
                            </span>
                            <span className="font-mono tabular-nums">{photoZoom.toFixed(1)}×</span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={2.2}
                            step={0.05}
                            value={photoZoom}
                            onChange={(e) => setPhotoZoom(Number(e.target.value))}
                            className="w-full accent-[#0F1D3A] cursor-pointer"
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 mb-1">
                            <span>{t('Horizontal Shift', 'الإزاحة الأفقية')}</span>
                            <span className="font-mono tabular-nums">{photoOffsetX}%</span>
                          </div>
                          <input
                            type="range"
                            min={-35}
                            max={35}
                            step={1}
                            value={photoOffsetX}
                            onChange={(e) => setPhotoOffsetX(Number(e.target.value))}
                            className="w-full accent-[#0F1D3A] cursor-pointer"
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 mb-1">
                            <span>{t('Vertical Shift', 'الإزاحة الرأسية')}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setPhotoZoom(1);
                                setPhotoOffsetX(0);
                                setPhotoOffsetY(0);
                              }}
                              className="inline-flex items-center gap-1 text-[#0F1D3A] hover:text-[#B8860B] cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>{t('Reset', 'إعادة')}</span>
                            </button>
                          </div>
                          <input
                            type="range"
                            min={-35}
                            max={35}
                            step={1}
                            value={photoOffsetY}
                            onChange={(e) => setPhotoOffsetY(Number(e.target.value))}
                            className="w-full accent-[#0F1D3A] cursor-pointer"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
                    >
                      {t('Back', 'رجوع')}
                    </button>
                    <button
                      type="button"
                      disabled={!step2Valid}
                      onClick={() => setStep(3)}
                      className="px-6 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-40 cursor-pointer"
                    >
                      {t('Inspect Front & Back Card', 'معاينة وجهي بطاقة الشاهد')}
                    </button>
                  </div>
                </>
              )}

              {step === 3 && (
                <>
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                      {editingRecord
                        ? t('Confirm Updated Details & Resubmit', 'تأكيد البيانات المحدثة وإعادة الإرسال')
                        : t('Inspect Print Proof & Register Witness ID', 'معاينة نسخة الطباعة وتسجيل بطاقة الشاهد')}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">
                      {t(
                        'Verify both faces of your child’s lanyard pass below. Once submitted, NIS-WESTBAY reviews, approves, laminates, and dispatches it directly to campus.',
                        'راجع وجهي البطاقة أدناه بدقة. فور الإرسال تقوم مدرسة نيوتن الخليج الغربي بمراجعة الطلب واعتماده وطباعته وتغليفه وإرساله للفرع.',
                      )}
                    </p>
                  </div>

                  {/* Full Duplex Front + Back Print Proof */}
                  <div className="overflow-x-auto pb-2">
                    <div className="min-w-[600px]">
                      <WitnessIdCard
                        serial={editingRecord?.serial ?? 'WIT-2027-PREVIEW'}
                        pupilName={pupilName}
                        yearGroup={yearGroup}
                        keyStage={keyStage}
                        campusCode={campusCode}
                        categoryNum={categoryNum}
                        questId={questId}
                        photoDataUrl={photoDataUrl}
                        parentName={parentName}
                        parentPhone={parentPhone}
                        status="submitted"
                        side="duplex"
                        showLanyardSlot
                        compact
                      />
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm bg-[#F8FAFC] border border-slate-200 rounded-xl p-5">
                    <div>
                      <dt className="text-xs text-slate-500">{t('Pupil', 'الطالب')}</dt>
                      <dd className="font-semibold text-[#0F1D3A]">{pupilName}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">{t('Campus & Year', 'الفرع والصف')}</dt>
                      <dd className="font-semibold text-[#0F1D3A]">
                        {campusCode} · {keyStage} ({yearGroup})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">{t('Assigned Quest', 'المهمة')}</dt>
                      <dd className="font-semibold text-[#0F1D3A]">
                        Cat {categoryNum} · {questId}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">{t('Emergency Guardian', 'ولي الأمر للطوارئ')}</dt>
                      <dd className="font-semibold text-[#0F1D3A] truncate">
                        {parentName} · {parentPhone}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
                    >
                      {t('Edit Details', 'تعديل البيانات')}
                    </button>
                    {user ? (
                      <button
                        type="button"
                        disabled={submittingId}
                        onClick={() => void handleSubmitWitnessId()}
                        className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4 text-[#EAD7A4]" />
                        <span>
                          {submittingId
                            ? t('Saving...', 'جارٍ الحفظ...')
                            : editingRecord
                              ? t('Save & Resubmit for Approval', 'حفظ وإعادة الإرسال للاعتماد')
                              : t('Submit Witness ID Application', 'إرسال طلب بطاقة الشاهد')}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void signInWithGoogle()}
                        className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                      >
                        <LogIn className="w-4 h-4 text-[#EAD7A4]" />
                        <span>{t('Sign In with Google to Submit', 'سجل الدخول للإرسال')}</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Live Interactive Front/Back Card Preview Sidebar */}
          <div className="lg:col-span-4 space-y-4">
            <p className="text-xs font-semibold text-[#A87B0A]">
              {t('Live Double-Sided Lanyard Preview', 'معاينة حية لوجهي بطاقة الشاهد')}
            </p>
            <WitnessIdCard
              serial={editingRecord?.serial ?? 'WIT-2027-PREVIEW'}
              pupilName={pupilName}
              yearGroup={yearGroup}
              keyStage={keyStage}
              campusCode={campusCode}
              categoryNum={categoryNum}
              questId={questId}
              photoDataUrl={photoDataUrl}
              parentName={parentName}
              parentPhone={parentPhone}
              status="submitted"
              interactiveFlip
              showLanyardSlot
            />
            <p className="text-xs text-slate-500 leading-relaxed">
              {t(
                'Use the Front / Back toggle above to verify both the portrait pass and emergency guardian contact printed on the reverse.',
                'استخدم زر التبديل أعلاه لمراجعة وجه البطاقة وبيانات ولي الأمر للطوارئ على الجهة الخلفية.',
              )}
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: TRACK WITNESS ID STATUS */}
      {activeTab === 'track' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="relative max-w-sm w-full">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={serialFilter}
                onChange={(e) => setSerialFilter(e.target.value)}
                placeholder={t('Filter by serial or pupil name...', 'ابحث بالرقم التسلسلي أو اسم الطالب...')}
                className="w-full ps-9 pe-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('apply')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] self-start cursor-pointer"
            >
              {t('Register Another Child', 'تسجيل طالب آخر')}
            </button>
          </div>

          {loadingCloud ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[1, 2].map((i) => (
                <div key={i} className="h-56 bg-slate-100 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : filteredWitnessIds.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <p className="font-serif text-xl font-bold text-[#0F1D3A]">
                {t('No Witness IDs registered under this account yet', 'لا توجد بطاقات شاهد مسجلة على هذا الحساب بعد')}
              </p>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                {t(
                  'Complete the 3-step Witness ID registration form to generate your child’s official serial and track campus delivery.',
                  'أكمل نموذج التسجيل من 3 خطوات لإصدار الرقم التسلسلي ومتابعة الطباعة والتوصيل للفرع.',
                )}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('apply')}
                className="mt-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg cursor-pointer"
              >
                {t('Start Witness ID Application', 'بدء طلب بطاقة الشاهد')}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {filteredWitnessIds.map((w) => {
                const isRevision = w.status === 'revision_requested';
                const currentIdx = isRevision
                  ? 0
                  : statusSteps.findIndex((s) => s.key === w.status);
                const canEdit = w.status === 'submitted' || w.status === 'revision_requested';
                return (
                  <div
                    key={w.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-5"
                  >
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
                      compact
                    />

                    {/* Revision Request Callout */}
                    {isRevision && (
                      <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start justify-between gap-3 text-xs">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-semibold text-rose-900">
                              {t('Faculty Requested an Update Before Printing', 'طلب المعلم تعديلاً قبل اعتماد الطباعة')}
                            </p>
                            <p className="text-rose-800 mt-0.5">
                              {w.reviewNote || t('Please check the pupil portrait or registration details and resubmit.', 'يرجى مراجعة صورة الطالب أو بياناته وإعادة الإرسال.')}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleStartEditWitnessId(w)}
                          className="px-3 py-1.5 rounded-lg bg-rose-700 text-white font-semibold hover:bg-rose-800 shrink-0 cursor-pointer"
                        >
                          {t('Fix & Resubmit', 'تعديل وإرسال')}
                        </button>
                      </div>
                    )}

                    {/* Approval / Print Metadata */}
                    {(w.reviewedBy || w.batchLabel) && !isRevision && (
                      <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                        {w.reviewedBy && (
                          <span>
                            {t('Approved by:', 'اعتمدها:')} <strong className="text-[#0F1D3A]">{w.reviewedBy}</strong>
                          </span>
                        )}
                        {w.batchLabel && (
                          <span className="font-mono text-[#8C6508]">
                            {t('Print Run:', 'دفعة الطباعة:')} {w.batchLabel}
                          </span>
                        )}
                      </div>
                    )}

                    {/* 4-Stage Approval & Dispatch Tracker */}
                    <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100">
                      {statusSteps.map((st, idx) => {
                        const reached = !isRevision && idx <= currentIdx;
                        return (
                          <div key={st.key} className="space-y-1">
                            <div
                              className={`h-1.5 rounded-full ${
                                isRevision && idx === 0
                                  ? 'bg-rose-600'
                                  : reached
                                    ? 'bg-[#0F1D3A]'
                                    : 'bg-slate-200'
                              }`}
                            />
                            <p
                              className={`text-[11px] font-medium ${
                                reached ? 'text-[#0F1D3A]' : 'text-slate-400'
                              }`}
                            >
                              {st.label}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => {
                            handlePrefillFromWitnessId(w);
                            setActiveTab('submit');
                          }}
                          className="font-semibold text-[#0F1D3A] hover:text-[#A87B0A] cursor-pointer"
                        >
                          {t('Submit Project', 'تسليم المشروع')}
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleStartEditWitnessId(w)}
                            className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{t('Edit', 'تعديل')}</span>
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePrintSingleCard(w)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-[#0F1D3A] font-semibold hover:bg-[#F4F7FB] cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#B8860B]" />
                        <span>{t('Print Fold-Over Pass', 'طباعة البطاقة (وجهين)')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SUBMIT FINISHED PROJECT */}
      {activeTab === 'submit' && (
        <div className="space-y-6">
          {/* Official Printable / Copyable Submission Receipt Card */}
          {submissionReceipt && (
            <div className="bg-[#FAF6EC] border-2 border-[#C99A2E] rounded-2xl p-6 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#C99A2E]/35 pb-4">
                <div className="space-y-1">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>{t('Official Competition Submission Receipt', 'إيصال التسليم الرسمي للمشروع')}</span>
                  </p>
                  <h3 className="font-serif text-xl font-bold text-[#0F1D3A]">
                    {t(
                      'Submission Recorded — Save or Print Your Receipt',
                      'تم تسجيل مشروعك بنجاح — احفظ أو اطبع الإيصال الرسمي',
                    )}
                  </h3>
                </div>
                <div className="no-print flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyReceipt(submissionReceipt)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedReceipt ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#A87B0A]" />
                    )}
                    <span>{copiedReceipt ? t('Receipt Copied', 'تم نسخ الإيصال') : t('Copy Receipt', 'نسخ الإيصال')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#EAD7A4]" />
                    <span>{t('Print Receipt', 'طباعة الإيصال')}</span>
                  </button>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <dt className="text-[10.5px] font-semibold text-slate-500">
                    {t('Firestore Reference ID', 'الرقم المرجعي للتسليم')}
                  </dt>
                  <dd dir="ltr" className="font-mono font-bold text-[#0F1D3A] break-all mt-1">
                    {submissionReceipt.referenceId}
                  </dd>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <dt className="text-[10.5px] font-semibold text-slate-500">
                    {t('Doha Timestamp (GMT+3)', 'توقيت الدوحة الرسمي (GMT+3)')}
                  </dt>
                  <dd dir="ltr" className="font-mono font-semibold text-[#0F1D3A] mt-1 tabular-nums">
                    {submissionReceipt.dohaTimestamp}
                  </dd>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <dt className="text-[10.5px] font-semibold text-slate-500">
                    {t('Witness Serial & Pupil', 'رقم الشاهد والطالب')}
                  </dt>
                  <dd className="font-semibold text-[#0F1D3A] mt-1 leading-snug break-words">
                    <span className="font-mono text-[#8C6508]">{submissionReceipt.witnessSerial}</span> ·{' '}
                    {submissionReceipt.pupilName} ({submissionReceipt.campusCode})
                  </dd>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <dt className="text-[10.5px] font-semibold text-slate-500">
                    {t('Standardised Filename', 'اسم الملف القياسي')}
                  </dt>
                  <dd dir="ltr" className="font-mono text-[11px] font-semibold text-[#0F1D3A] break-all mt-1">
                    {submissionReceipt.standardFilename}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={(e) => void handleSubmitProject(e)}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5"
          >
            <div>
              <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                {t('Upload Finished Project & Reflection Summary', 'تسليم المشروع النهائي وملخص سجل التأمل')}
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                {t(
                  'Submit your cloud-hosted portfolio link (Google Drive, Scratch, Replit, GitHub, Canva) before 8 April 2027 (23:59 GMT+3).',
                  'أدخل رابط المشروع النهائي قبل الموعد النهائي 8 أبريل 2027 الساعة 23:59 بتوقيت الدوحة.',
                )}
              </p>
            </div>

            {/* Duplicate-Submission Warning Notice */}
            {duplicateSubmission && (
              <div
                role="alert"
                className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-950"
              >
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">
                    {t(
                      `Duplicate Submission Notice — Entry Already Logged (${duplicateSubmission.questId})`,
                      `تنبيه تكرار التسليم — تم تسجيل مشروع سابقاً (${duplicateSubmission.questId})`,
                    )}
                  </p>
                  <p className="leading-relaxed">
                    {t(
                      `A submission for ${duplicateSubmission.witnessSerial} (${duplicateSubmission.pupilName}) is already on file (Ref: ${duplicateSubmission.id}). Only submit again if your Computing teacher asked for an updated revision.`,
                      `يوجد بالفعل تسليم مسجل لبطاقة ${duplicateSubmission.witnessSerial} (${duplicateSubmission.pupilName}) بالمرجع (${duplicateSubmission.id}). يُرجى عدم إعادة الإرسال إلا إذا طلب معلم الحوسبة نسخة معدّلة.`,
                    )}
                  </p>
                </div>
              </div>
            )}

            {myWitnessIds.length > 0 && (
              <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5 space-y-2">
                <p className="text-xs font-semibold text-[#0F1D3A]">
                  {t('Quick-fill from your registered Witness IDs:', 'تعبئة سريعة من بطاقات الشاهد المسجلة:')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {myWitnessIds.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handlePrefillFromWitnessId(w)}
                      className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md hover:border-[#B8860B] text-[#0F1D3A] cursor-pointer"
                    >
                      {w.serial} · {w.pupilName}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Witness ID Serial *', 'الرقم التسلسلي لبطاقة الشاهد *')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={subSerial}
                  onChange={(e) => setSubSerial(e.target.value)}
                  placeholder="WIT-2027-NIS1234"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Pupil Full Name *', 'اسم الطالب الكامل *')}
                </label>
                <input
                  type="text"
                  value={subPupil}
                  onChange={(e) => setSubPupil(e.target.value)}
                  placeholder={t('Pupil name', 'اسم الطالب')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                  {t('Newton Campus *', 'فرع مدرسة نيوتن *')}
                </label>
                <select
                  value={subCampus}
                  onChange={(e) => setSubCampus(e.target.value)}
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
                  {t('Quest *', 'المهمة *')}
                </label>
                <select
                  value={subQuestId}
                  onChange={(e) => setSubQuestId(e.target.value)}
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

            <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5 space-y-2">
              <p className="text-[11px] font-semibold text-slate-500">
                {t('Auto-Generated Official Filename', 'اسم الملف القياسي المولد تلقائياً')}
              </p>
              <p dir="ltr" className="font-mono text-xs font-semibold text-[#0F1D3A] break-all">
                {computedSubmissionFilename}
              </p>
              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 inline-flex items-center gap-1.5 min-w-0">
                  <FolderOpen className="w-3.5 h-3.5 text-[#B8860B] shrink-0" />
                  <span className="break-words leading-snug" title={studentSubmissionFolderPath}>
                    {t('Upload Folder:', 'مجلد الرفع المخصص:')} {studentSubmissionFolderPath}
                  </span>
                </span>
                {cachedSubmissionFolderUrl && (
                  <a
                    href={cachedSubmissionFolderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] shrink-0"
                  >
                    <span>{t('Open Key Stage Folder', 'فتح مجلد المرحلة')}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                {t('Project Title (Shown to Teachers & Judges)', 'عنوان المشروع (يظهر للمعلمين ولجنة التحكيم)')}
              </label>
              <input
                type="text"
                value={subProjectTitle}
                onChange={(e) => setSubProjectTitle(e.target.value)}
                placeholder={t('e.g. Pearl Diver Virtual Museum', 'مثال: المتحف الافتراضي للغوص على اللؤلؤ')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#0F1D3A]">
                  {t('Project Deliverable Link (Google Drive / Scratch / Code / Canva) *', 'رابط المشروع النهائي *')}
                </label>
                {user && (
                  <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md border border-[#C99A2E]/60 bg-[#FDFBF5] text-[11px] font-semibold text-[#0F1D3A] hover:bg-[#F7F1E1] cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#B8860B]" />
                    <span>
                      {uploadingToDrive
                        ? t('Uploading to Google Drive...', 'جارٍ الرفع إلى جوجل درايف...')
                        : t('Upload File to Google Drive (Max 100 MB)', 'رفع ملف إلى جوجل درايف (حد أقصى 100 م.ب)')}
                    </span>
                    <input
                      type="file"
                      className="hidden"
                      disabled={uploadingToDrive}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        setFileSizeError('');
                        if (f) {
                          if (f.size > MAX_UPLOAD_BYTES) {
                            const sizeMb = (f.size / (1024 * 1024)).toFixed(1);
                            const errMsg = t(
                              `File "${f.name}" is ${sizeMb} MB, which exceeds the 100 MB direct-upload limit. Please upload it directly to your Google Drive folder and paste the https:// link below.`,
                              `حجم الملف "${f.name}" هو ${sizeMb} ميجابايت، ويتجاوز الحد الأقصى للرفع المباشر (100 ميجابايت). يرجى رفعه مباشرة في جوجل درايف ولصق رابط https:// أدناه.`,
                            );
                            setFileSizeError(errMsg);
                            showToast(errMsg, 'error');
                          } else {
                            setPendingDriveFile(f);
                          }
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
              {fileSizeError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5 leading-relaxed">
                  {fileSizeError}
                </p>
              )}
              <input
                type="url"
                dir="ltr"
                value={subProjectUrl}
                onChange={(e) => setSubProjectUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className={`w-full px-3 py-2 text-sm border rounded-lg ${
                  subProjectUrl.trim() && !isValidHttpUrl(subProjectUrl)
                    ? 'border-rose-400 bg-rose-50/40'
                    : 'border-slate-300'
                }`}
              />
              {subProjectUrl.trim() && !isValidHttpUrl(subProjectUrl) && (
                <p className="text-[11px] text-rose-700">
                  {t(
                    'Please enter a complete web link starting with http:// or https://',
                    'يرجى إدخال رابط ويب مكتمل يبدأ بـ http:// أو https://',
                  )}
                </p>
              )}
            </div>

            {isProgrammingSubmission && (
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F1D3A]">
                  {t(
                    '2–3 Min Walkthrough Video Link (Required for Programming Cats 5, 7, 9) *',
                    'رابط فيديو الشرح لمدة 2–3 دقائق (إلزامي لفئات البرمجة 5 و7 و9) *',
                  )}
                </label>
                <input
                  type="url"
                  dir="ltr"
                  required
                  value={subWalkthroughUrl}
                  onChange={(e) => setSubWalkthroughUrl(e.target.value)}
                  placeholder="https://..."
                  className={`w-full px-3 py-2 text-sm border rounded-lg ${
                    subWalkthroughUrl.trim() && !isValidHttpUrl(subWalkthroughUrl)
                      ? 'border-rose-400 bg-rose-50/40'
                      : 'border-slate-300'
                  }`}
                />
                {subWalkthroughUrl.trim() && !isValidHttpUrl(subWalkthroughUrl) && (
                  <p className="text-[11px] text-rose-700">
                    {t(
                      'Walkthrough link must start with http:// or https://',
                      'يجب أن يبدأ رابط فيديو الشرح بـ http:// أو https://',
                    )}
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                {t('Reflection Logbook & Bibliography Summary (15 Marks) *', 'ملخص سجل التأمل والمصادر (15 درجة) *')}
              </label>
              <textarea
                rows={4}
                value={subLogbookSummary}
                onChange={(e) => setSubLogbookSummary(e.target.value)}
                placeholder={t(
                  'Summarise your heritage field observations, tools used, debugging improvements, and key citations...',
                  'لخّص ملاحظاتك الميدانية والأدوات المستخدمة والتحسينات التقنية وأهم المراجع...',
                )}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            {/* Embedded Responsible AI Disclosure Builder with 1-Click Insert into Logbook */}
            <AiDisclosureBuilder
              questId={subQuestId}
              compact
              onInsertIntoLogbook={(statement) =>
                setSubLogbookSummary((prev) => (prev.trim() ? `${prev.trim()}\n\n${statement}` : statement))
              }
            />

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={submittingProject || !user}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-4 h-4 text-[#EAD7A4]" />
                <span>
                  {submittingProject
                    ? t('Submitting...', 'جارٍ الإرسال...')
                    : t('Submit Final Project', 'تسليم المشروع النهائي')}
                </span>
              </button>
            </div>
          </form>

          {/* Pre-Submission Quality & AI Transparency Audit + Submitted Portfolios List */}
          <div className="lg:col-span-5 space-y-5">
            <PreSubmissionChecker
              questId={subQuestId}
              witnessSerial={subSerial}
              standardFilename={computedSubmissionFilename}
              projectUrl={subProjectUrl}
              walkthroughUrl={subWalkthroughUrl}
              logbookSummary={subLogbookSummary}
              onInsertAiStatement={(statement) =>
                setSubLogbookSummary((prev) => (prev.trim() ? `${prev.trim()}\n\n${statement}` : statement))
              }
            />
            <div className="space-y-4">
              <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                {t('Your Submitted Projects', 'مشاريعك المسلمة')}
              </h3>
            {mySubmissions.length === 0 ? (
              <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
                {t(
                  'Submitted portfolios and campus pre-moderation feedback will appear here immediately.',
                  'ستظهر هنا المشاريع المسلمة وملاحظات المراجعة الأولية من معلم الفرع.',
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {mySubmissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="bg-white border border-slate-200 rounded-xl p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#A87B0A]">
                        {sub.witnessSerial}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          sub.moderationStatus === 'approved'
                            ? 'text-emerald-700'
                            : sub.moderationStatus === 'revision_requested'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                        }`}
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        {sub.moderationStatus === 'approved'
                          ? t('Approved for Judging', 'معتمد للتحكيم')
                          : sub.moderationStatus === 'revision_requested'
                            ? t('Revision Requested', 'مطلوب تعديل')
                            : t('Pending Moderation', 'بانتظار المراجعة')}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#0F1D3A]">
                      {sub.pupilName} · {sub.questId}
                    </p>
                    <p dir="ltr" className="font-mono text-[11px] text-slate-500 break-all">
                      {sub.standardFilename}
                    </p>
                    {sub.moderatorNotes && (
                      <p className="text-xs text-slate-700 bg-[#F8FAFC] border border-slate-200 rounded-lg p-2.5">
                        <span className="font-semibold text-[#0F1D3A]">
                          {t('Teacher Note: ', 'ملاحظة المعلم: ')}
                        </span>
                        {sub.moderatorNotes}
                      </p>
                    )}
                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setSubmissionReceipt({
                            referenceId: sub.id,
                            dohaTimestamp: formatDohaTimestamp(
                              sub.createdAt &&
                                typeof sub.createdAt === 'object' &&
                                'toDate' in (sub.createdAt as Record<string, unknown>)
                                ? (sub.createdAt as { toDate: () => Date }).toDate()
                                : new Date(),
                            ),
                            witnessSerial: sub.witnessSerial,
                            pupilName: sub.pupilName,
                            campusCode: sub.campusCode,
                            questId: sub.questId,
                            standardFilename: sub.standardFilename,
                            projectUrl: sub.projectUrl,
                          })
                        }
                        className="text-[11px] font-semibold text-[#0F1D3A] hover:text-[#A87B0A] underline underline-offset-2 cursor-pointer"
                      >
                        {t('View Official Receipt', 'عرض الإيصال الرسمي')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            </div>
          </div>
          </div>
        </div>
      )}

      {/* TAB: CEREMONY PARENTAL CONSENT FORM & PRINT */}
      {activeTab === 'consent' && (
        <CeremonyConsentStudio mode="parent" />
      )}

      {/* TAB 4: 14-QUESTION COMPETITION FAQ */}
      {activeTab === 'faq' && (
        <div className="no-print max-w-4xl space-y-6">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder={t(
                'Search FAQs (e.g. AI policy, teams, lanyard, programming)...',
                'ابحث في الأسئلة الشائعة (مثل الذكاء الاصطناعي، الفرق، البطاقة)...',
              )}
              className="w-full ps-9 pe-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            />
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white overflow-hidden">
            {filteredFaqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-start hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                  >
                    <span className="text-sm font-semibold text-[#0F1D3A]">
                      <span className="font-mono text-xs text-[#A87B0A] me-2 tabular-nums">
                        {String(faq.id).padStart(2, '0')}.
                      </span>
                      {lang === 'ar' ? faq.qAr : faq.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180 text-[#0F1D3A]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3 bg-[#F8FAFC]/50">
                      <CheckCircle2 className="w-4 h-4 text-[#B8860B] inline me-2 -mt-0.5" />
                      {lang === 'ar' ? faq.aAr : faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDriveFile)}
        title={t('Upload Project File to Google Drive?', 'رفع ملف المشروع إلى جوجل درايف؟')}
        description={
          pendingDriveFile
            ? t(
                `This will upload "${pendingDriveFile.name}" directly into "${studentSubmissionFolderPath}" on Google Drive and create a shareable link for your school teacher and competition judges. Continue?`,
                `سيتم رفع الملف "${pendingDriveFile.name}" داخل المجلد المخصص "${studentSubmissionFolderPath}" في جوجل درايف وإنشاء رابط مشاركة لمعلم الفرع ولجنة التحكيم. هل تود المتابعة؟`,
              )
            : ''
        }
        confirmLabel={t('Upload to Google Drive', 'رفع إلى جوجل درايف')}
        busy={uploadingToDrive}
        onConfirm={() => void handleConfirmDirectDriveUpload()}
        onCancel={() => setPendingDriveFile(null)}
      />
    </div>
  );
}
