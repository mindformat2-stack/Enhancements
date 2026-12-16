import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  verifyPasswordResetCode,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  createWorkspaceConsentProvider,
  db,
  getStaffProvisionerAuth,
  getWorkspaceTokenAuth,
  googleProvider,
} from '../lib/firebase';
import {
  clearDriveAccessToken,
  getDriveAccessToken,
  setDriveAccessToken,
} from '../lib/googleDrive';
import {
  lookupVaultOwnerUid,
  sealRecoveryVault,
  unsealRecoveryVault,
  type VaultAccountType,
} from '../lib/recoveryVault';
import firebaseConfig from '../../firebase-applet-config.json';
import type { StudentProfileRecord } from '../types/portal';

export const BOOTSTRAP_ADMIN_EMAIL = 'mind.format2@gmail.com';
export const OFFICIAL_MICROSOFT_EMAIL = 'computingcompetition@newtonschools.sch.qa';
export const STUDENT_EMAIL_DOMAIN = 'students.witnesses.newton.qa';
export const FIREBASE_AUTH_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;
export const FIREBASE_AUTH_USERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/users`;
export const FIREBASE_AUTH_TEMPLATES_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/emails`;
export const FIREBASE_DEFAULT_SENDER = `noreply@${firebaseConfig.authDomain}`;

export function usernameToStudentEmail(username: string): string {
  const normalized = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  if (normalized.includes('@')) return normalized;
  return `${normalized}@${STUDENT_EMAIL_DOMAIN}`;
}

export type UserHomeView = 'admin' | 'teacher' | 'judge' | 'student';

export interface SignInResult {
  user: User;
  targetView: UserHomeView;
  hasStudentProfile: boolean;
  isFaculty: boolean;
  facultyRole?: 'admin' | 'teacher' | 'judge';
}

export interface FacultyProfile {
  uid: string;
  email: string;
  displayName: string;
  campusCode: string;
  role: 'admin' | 'judge' | 'teacher';
  status?: 'active' | 'suspended' | 'archived';
  assignedCategories?: number[];
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  profilesLoading: boolean;
  homeView: UserHomeView;
  isFaculty: boolean;
  isFacultyAdmin: boolean;
  isTeacher: boolean;
  isJudge: boolean;
  facultyProfile: FacultyProfile | null;
  studentProfile: StudentProfileRecord | null;
  signingIn: boolean;
  driveConnected: boolean;
  driveAccessToken: string | null;
  signInWithGoogle: () => Promise<string | null>;
  connectGoogleDrive: () => Promise<string | null>;
  signInStaffAccount: (email: string, password: string) => Promise<SignInResult>;
  provisionStaffAccount: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<{ uid: string; email: string }>;
  recoverExistingStaffUid: (
    email: string,
    password?: string,
  ) => Promise<{ uid: string; method: 'vault' | 'credentials' } | null>;
  sendAccountPasswordReset: (
    email: string,
    accountType?: 'student' | 'staff',
  ) => Promise<{ issuedAt: number; expiresAt: number }>;
  verifyResetActionCode: (oobCode: string) => Promise<string>;
  completePasswordReset: (oobCode: string, newPassword: string) => Promise<void>;
  completeVaultPasswordReset: (
    email: string,
    recoveryCode: string,
    newPassword: string,
  ) => Promise<{ newRecoveryCode: string; accountType: VaultAccountType; targetView: UserHomeView }>;
  rotateRecoveryCode: (
    currentPassword: string,
    accountType?: VaultAccountType,
  ) => Promise<{ recoveryCode: string }>;
  linkRealEmail: (currentPassword: string, newEmail: string) => Promise<void>;
  changeOwnPassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<{ newRecoveryCode?: string }>;
  hasPasswordProvider: boolean;
  registerStudentAccount: (
    emailOrUsername: string,
    password: string,
    displayName: string,
  ) => Promise<User>;
  signInStudentAccount: (emailOrUsername: string, password: string) => Promise<SignInResult>;
  logout: () => Promise<void>;
  refreshProfiles: () => Promise<void>;
  setStudentProfileLocal: (profile: StudentProfileRecord | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [facultyProfile, setFacultyProfile] = useState<FacultyProfile | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfileRecord | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [driveAccessToken, setDriveTokenState] = useState<string | null>(() => getDriveAccessToken());

  const hydrateProfiles = async (
    currentUser: User | null,
  ): Promise<{
    studentProfile: StudentProfileRecord | null;
    facultyProfile: FacultyProfile | null;
    isFaculty: boolean;
    targetView: UserHomeView;
  }> => {
    if (!currentUser) {
      setFacultyProfile(null);
      setStudentProfile(null);
      clearDriveAccessToken();
      setDriveTokenState(null);
      return {
        studentProfile: null,
        facultyProfile: null,
        isFaculty: false,
        targetView: 'student',
      };
    }

    setProfilesLoading(true);
    let resolvedStudent: StudentProfileRecord | null = null;
    let resolvedFaculty: FacultyProfile | null = null;

    try {
      // 1. Check Admin-provisioned faculty record (bound strictly to Firebase Auth UID)
      const isBootstrap = Boolean(
        currentUser.emailVerified &&
          currentUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL,
      );

      try {
        const snap = await getDoc(doc(db, 'faculty', currentUser.uid));
        if (snap.exists()) {
          const d = snap.data();
          const status = (d.status as 'active' | 'suspended' | 'archived' | undefined) ?? 'active';
          if ((status !== 'suspended' && status !== 'archived') || isBootstrap) {
            resolvedFaculty = {
              uid: currentUser.uid,
              email: String(d.email ?? currentUser.email ?? ''),
              displayName: String(d.displayName ?? currentUser.displayName ?? 'Newton Staff'),
              campusCode: String(d.campusCode ?? 'NISWB'),
              role: isBootstrap ? 'admin' : ((d.role as 'admin' | 'judge' | 'teacher') ?? 'teacher'),
              status,
              assignedCategories: Array.isArray(d.assignedCategories)
                ? (d.assignedCategories as number[])
                : undefined,
            };
          }
        }
      } catch {
        // Non-faculty user falls through
      }

      if (!resolvedFaculty && isBootstrap) {
        resolvedFaculty = {
          uid: currentUser.uid,
          email: currentUser.email ?? BOOTSTRAP_ADMIN_EMAIL,
          displayName: currentUser.displayName ?? 'Competition Administrator',
          campusCode: 'NISWB',
          role: 'admin',
          status: 'active',
        };
      }

      // 2. Check student profile (works for both Email/Username and Google accounts)
      try {
        const stuSnap = await getDoc(doc(db, 'student_profiles', currentUser.uid));
        if (stuSnap.exists()) {
          resolvedStudent = stuSnap.data() as StudentProfileRecord;
        } else if (!resolvedFaculty) {
          // Auto-recover student profile if the student previously registered via Witness ID Studio
          try {
            const widSnap = await getDocs(
              query(
                collection(db, 'witness_ids'),
                where('ownerUid', '==', currentUser.uid),
                limit(1),
              ),
            );
            if (!widSnap.empty) {
              const w = widSnap.docs[0].data();
              const emailLower = (currentUser.email ?? '').trim().toLowerCase();
              const baseHandle = (
                emailLower.split('@')[0] ||
                String(w.pupilName ?? 'student')
              )
                .toLowerCase()
                .replace(/[^a-z0-9._-]/g, '')
                .slice(0, 32);
              const cleanHandle = baseHandle.length >= 3 ? baseHandle : `stu.${currentUser.uid.slice(0, 6).toLowerCase()}`;
              const recovered: StudentProfileRecord = {
                uid: currentUser.uid,
                username: cleanHandle,
                ...(emailLower.includes('@') && !emailLower.endsWith(`@${STUDENT_EMAIL_DOMAIN}`)
                  ? { registeredEmail: emailLower.slice(0, 160) }
                  : {}),
                pupilName: String(w.pupilName ?? currentUser.displayName ?? 'Student').slice(0, 100),
                campusCode: String(w.campusCode ?? 'NISWB'),
                keyStage: (String(w.keyStage ?? 'KS2') as StudentProfileRecord['keyStage']),
                yearGroup: String(w.yearGroup ?? 'Year 5').slice(0, 24),
                categoryNum: Number(w.categoryNum ?? 3),
                questId: String(w.questId ?? 'C3-QNL1'),
                witnessSerial: String(w.serial ?? `WIT-2027-REC${Math.floor(1000 + Math.random() * 9000)}`),
                photoDataUrl: String(w.photoDataUrl ?? '').slice(0, 45000),
                parentName: String(w.parentName ?? 'Parent / Guardian').slice(0, 100),
                parentEmail: String(w.parentEmail ?? emailLower ?? 'parent@newtonschools.sch.qa').slice(0, 160),
                parentPhone: String(w.parentPhone ?? '+974 00000000').slice(0, 24),
                termsAccepted: true,
                parentConsentApproved: true,
                teamId: '',
                milestones: [true, false, false, false, false],
                bio: '',
              };
              try {
                await setDoc(doc(db, 'student_profiles', currentUser.uid), {
                  ...recovered,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              } catch {
                // Use recovered local profile even if rule check rejects edge field
              }
              resolvedStudent = recovered;
            }
          } catch {
            // No prior witness_ids record
          }
        }
      } catch {
        resolvedStudent = null;
      }

      setFacultyProfile(resolvedFaculty);
      setStudentProfile(resolvedStudent);

      const userIsFaculty = Boolean(
        resolvedFaculty &&
          resolvedFaculty.status !== 'suspended' &&
          resolvedFaculty.status !== 'archived',
      );
      const targetView: UserHomeView = userIsFaculty
        ? resolvedFaculty?.role === 'admin'
          ? 'admin'
          : resolvedFaculty?.role === 'judge'
            ? 'judge'
            : 'teacher'
        : 'student';

      return {
        studentProfile: resolvedStudent,
        facultyProfile: resolvedFaculty,
        isFaculty: userIsFaculty,
        targetView,
      };
    } finally {
      setProfilesLoading(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        clearDriveAccessToken();
        setDriveTokenState(null);
      }
      await hydrateProfiles(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = async (): Promise<string | null> => {
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setUser(cred.user);
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      const token = oauthCred?.accessToken ?? null;
      if (token) {
        setDriveAccessToken(token);
        setDriveTokenState(token);
      }
      await hydrateProfiles(cred.user);
      return token;
    } finally {
      setSigningIn(false);
    }
  };

  const connectGoogleDrive = async (): Promise<string | null> => {
    setSigningIn(true);
    try {
      const provider = createWorkspaceConsentProvider();
      const current = auth.currentUser;
      const isPasswordOnlySession =
        Boolean(current) &&
        !current?.providerData?.some((p) => p.providerId === 'google.com');

      if (isPasswordOnlySession) {
        const wsAuth = getWorkspaceTokenAuth();
        const cred = await signInWithPopup(wsAuth, provider);
        const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
        const token = oauthCred?.accessToken ?? null;
        if (token) {
          setDriveAccessToken(token);
          setDriveTokenState(token);
        }
        return token;
      }

      const cred = await signInWithPopup(auth, provider);
      setUser(cred.user);
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      const token = oauthCred?.accessToken ?? null;
      if (token) {
        setDriveAccessToken(token);
        setDriveTokenState(token);
      }
      await hydrateProfiles(cred.user);
      return token;
    } finally {
      setSigningIn(false);
    }
  };

  const signInStaffAccount = async (email: string, password: string): Promise<SignInResult> => {
    setSigningIn(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      setUser(cred.user);
      const hydrated = await hydrateProfiles(cred.user);
      return {
        user: cred.user,
        targetView: hydrated.targetView,
        hasStudentProfile: Boolean(hydrated.studentProfile),
        isFaculty: hydrated.isFaculty,
        facultyRole: hydrated.facultyProfile?.role,
      };
    } finally {
      setSigningIn(false);
    }
  };

  const provisionStaffAccount = async (
    email: string,
    password: string,
    displayName: string,
  ): Promise<{ uid: string; email: string }> => {
    const secondaryAuth = getStaffProvisionerAuth();
    const cleanEmail = email.trim().toLowerCase();
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
    try {
      await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 100) });
      // Do NOT fire sendEmailVerification here: sending verification + password reset back-to-back
      // trips Firebase Auth's per-recipient anti-spam limiter and can silently drop the reset email.
      return { uid: cred.user.uid, email: cleanEmail };
    } finally {
      await signOut(secondaryAuth);
    }
  };

  const recoverExistingStaffUid = async (
    email: string,
    password?: string,
  ): Promise<{ uid: string; method: 'vault' | 'credentials' } | null> => {
    const cleanEmail = email.trim().toLowerCase();
    // 1. Check encrypted recovery vault first (works even without knowing their old password)
    const vaultUid = await lookupVaultOwnerUid(cleanEmail);
    if (vaultUid) {
      return { uid: vaultUid, method: 'vault' };
    }
    // 2. Fallback: if the admin supplied the account's current password, verify via isolated secondaryAuth
    if (password && password.length >= 6) {
      const secondaryAuth = getStaffProvisionerAuth();
      try {
        const cred = await signInWithEmailAndPassword(secondaryAuth, cleanEmail, password);
        const uid = cred.user.uid;
        await signOut(secondaryAuth);
        return { uid, method: 'credentials' };
      } catch {
        try {
          await signOut(secondaryAuth);
        } catch {
          // ignore
        }
      }
    }
    return null;
  };

  const sendAccountPasswordReset = async (
    email: string,
    _accountType: 'student' | 'staff' = 'staff',
  ): Promise<{ issuedAt: number; expiresAt: number }> => {
    const cleanEmail = email.trim().toLowerCase();
    const issuedAt = Date.now();
    const expiresAt = issuedAt + 24 * 60 * 60 * 1000;
    // Match the active interface language and send the cleanest bare Firebase reset email
    // (omitting custom run.app redirect URLs improves deliverability through Microsoft 365 & Gmail spam filters).
    auth.languageCode = document.documentElement.lang === 'ar' ? 'ar' : 'en';
    await sendPasswordResetEmail(auth, cleanEmail);
    return { issuedAt, expiresAt };
  };

  const verifyResetActionCode = async (oobCode: string): Promise<string> => {
    return verifyPasswordResetCode(auth, oobCode.trim());
  };

  const completePasswordReset = async (oobCode: string, newPassword: string): Promise<void> => {
    if (newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters long.');
    }
    await confirmPasswordReset(auth, oobCode.trim(), newPassword);
  };

  const completeVaultPasswordReset = async (
    email: string,
    recoveryCode: string,
    newPassword: string,
  ): Promise<{ newRecoveryCode: string; accountType: VaultAccountType; targetView: UserHomeView }> => {
    if (newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters long.');
    }
    const cleanEmail = email.trim().toLowerCase();
    const unsealed = await unsealRecoveryVault(cleanEmail, recoveryCode);
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, unsealed.currentPassword);
    setUser(cred.user);
    await updatePassword(cred.user, newPassword);
    // Immediately rotate the vault with a brand-new persistent personal recovery code
    // so the used code / 24-hour link can never be replayed.
    const rotated = await sealRecoveryVault({
      email: cleanEmail,
      ownerUid: cred.user.uid,
      password: newPassword,
      accountType: unsealed.accountType,
      ttlHours: 0,
    });
    const hydrated = await hydrateProfiles(cred.user);
    return {
      newRecoveryCode: rotated.recoveryCode,
      accountType: unsealed.accountType,
      targetView: hydrated.targetView,
    };
  };

  const rotateRecoveryCode = async (
    currentPassword: string,
    accountType?: VaultAccountType,
  ): Promise<{ recoveryCode: string }> => {
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.email) {
      throw new Error('No signed-in password account found.');
    }
    const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
    await reauthenticateWithCredential(currentUser, credential);
    const resolvedType: VaultAccountType =
      accountType ?? (facultyProfile ? 'staff' : 'student');
    const sealed = await sealRecoveryVault({
      email: currentUser.email,
      ownerUid: currentUser.uid,
      password: currentPassword,
      accountType: resolvedType,
      ttlHours: 0,
    });
    return { recoveryCode: sealed.recoveryCode };
  };

  const linkRealEmail = async (currentPassword: string, newEmail: string): Promise<void> => {
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.email) {
      throw new Error('No signed-in password account found.');
    }
    const cleanNewEmail = newEmail.trim().toLowerCase();
    if (!cleanNewEmail.includes('@') || cleanNewEmail.endsWith(`@${STUDENT_EMAIL_DOMAIN}`)) {
      throw new Error('Please enter a valid personal or school email address.');
    }
    const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
    await reauthenticateWithCredential(currentUser, credential);
    await verifyBeforeUpdateEmail(currentUser, cleanNewEmail);
  };

  const changeOwnPassword = async (
    currentPassword: string,
    newPassword: string,
  ): Promise<{ newRecoveryCode?: string }> => {
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.email) {
      throw new Error('No signed-in password account found.');
    }
    if (newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters long.');
    }
    const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
    await reauthenticateWithCredential(currentUser, credential);
    await updatePassword(currentUser, newPassword);
    try {
      const sealed = await sealRecoveryVault({
        email: currentUser.email,
        ownerUid: currentUser.uid,
        password: newPassword,
        accountType: facultyProfile ? 'staff' : 'student',
        ttlHours: 0,
      });
      return { newRecoveryCode: sealed.recoveryCode };
    } catch {
      return {};
    }
  };

  const registerStudentAccount = async (
    emailOrUsername: string,
    password: string,
    displayName: string,
  ): Promise<User> => {
    setSigningIn(true);
    try {
      const trimmed = emailOrUsername.trim().toLowerCase();
      const email = trimmed.includes('@') ? trimmed : usernameToStudentEmail(trimmed);
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 100) });
      setUser(cred.user);
      return cred.user;
    } finally {
      setSigningIn(false);
    }
  };

  const signInStudentAccount = async (
    emailOrUsername: string,
    password: string,
  ): Promise<SignInResult> => {
    setSigningIn(true);
    try {
      const trimmed = emailOrUsername.trim().toLowerCase();
      const email = trimmed.includes('@') ? trimmed : usernameToStudentEmail(trimmed);
      const cred = await signInWithEmailAndPassword(auth, email, password);
      setUser(cred.user);
      const hydrated = await hydrateProfiles(cred.user);
      return {
        user: cred.user,
        targetView: hydrated.targetView,
        hasStudentProfile: Boolean(hydrated.studentProfile),
        isFaculty: hydrated.isFaculty,
        facultyRole: hydrated.facultyProfile?.role,
      };
    } finally {
      setSigningIn(false);
    }
  };

  const logout = async () => {
    await signOut(auth);
    try {
      await signOut(getWorkspaceTokenAuth());
    } catch {
      // Secondary workspace auth may not be signed in
    }
    clearDriveAccessToken();
    setDriveTokenState(null);
    setFacultyProfile(null);
    setStudentProfile(null);
  };

  const refreshProfiles = async () => {
    await hydrateProfiles(auth.currentUser);
  };

  const isBootstrap = Boolean(user?.emailVerified && user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL);
  const isFaculty =
    isBootstrap ||
    Boolean(
      facultyProfile &&
        facultyProfile.status !== 'suspended' &&
        facultyProfile.status !== 'archived',
    );
  const isFacultyAdmin = isBootstrap || facultyProfile?.role === 'admin';
  const isTeacher = isFaculty && (facultyProfile?.role === 'teacher' || isFacultyAdmin);
  const isJudge = isFaculty && (facultyProfile?.role === 'judge' || isFacultyAdmin);
  const homeView: UserHomeView = isFacultyAdmin
    ? 'admin'
    : facultyProfile?.role === 'judge'
      ? 'judge'
      : facultyProfile?.role === 'teacher'
        ? 'teacher'
        : 'student';
  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password'),
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        profilesLoading,
        homeView,
        isFaculty,
        isFacultyAdmin,
        isTeacher,
        isJudge,
        facultyProfile,
        studentProfile,
        signingIn,
        driveConnected: Boolean(driveAccessToken),
        driveAccessToken,
        signInWithGoogle,
        connectGoogleDrive,
        signInStaffAccount,
        provisionStaffAccount,
        recoverExistingStaffUid,
        sendAccountPasswordReset,
        verifyResetActionCode,
        completePasswordReset,
        completeVaultPasswordReset,
        rotateRecoveryCode,
        linkRealEmail,
        changeOwnPassword,
        hasPasswordProvider,
        registerStudentAccount,
        signInStudentAccount,
        logout,
        refreshProfiles,
        setStudentProfileLocal: setStudentProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
