import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // Crockford Base32 (no 0/O/1/I/L confusion)
const PBKDF2_ITERATIONS = 250_000;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export type VaultAccountType = 'student' | 'staff';

export interface RecoveryVaultDoc {
  ownerUid: string;
  accountType: VaultAccountType;
  ciphertext: string;
  iv: string;
  salt: string;
  expiresAtMs: number; // 0 means persistent personal recovery code; > 0 means strict expiry timestamp
  version: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function normalizeRecoveryCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * Generates a high-entropy 12-character personal recovery code formatted as NWT-XXXX-XXXX-XXXX
 * (60 bits of cryptographic randomness via Web Crypto).
 */
export function generateRecoveryCode(): string {
  const raw = new Uint8Array(12);
  crypto.getRandomValues(raw);
  let chars = '';
  for (let i = 0; i < raw.length; i++) {
    chars += RECOVERY_ALPHABET[raw[i] % RECOVERY_ALPHABET.length];
  }
  return `NWT-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/**
 * Computes a deterministic SHA-256 hex digest of the normalised email address so the
 * Firestore document ID never stores or leaks the user's email address.
 */
export async function computeEmailLookupHash(email: string): Promise<string> {
  const clean = email.trim().toLowerCase();
  const data = new TextEncoder().encode(`witnesses-recovery-v1:${clean}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(hashBuffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveVaultKey(recoveryCode: string, salt: Uint8Array): Promise<CryptoKey> {
  const cleanCode = normalizeRecoveryCode(recoveryCode);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(cleanCode),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Encrypts the account credential client-side with PBKDF2-SHA256 + AES-256-GCM and stores
 * only opaque ciphertext, random salt, and random IV in Firestore.
 * Plaintext passwords never leave the browser.
 */
export async function sealRecoveryVault(params: {
  email: string;
  ownerUid: string;
  password: string;
  recoveryCode?: string;
  accountType: VaultAccountType;
  ttlHours?: number; // omit or 0 for persistent personal recovery key; pass 24 for a 24-hour link
}): Promise<{ recoveryCode: string; expiresAtMs: number }> {
  const recoveryCode = params.recoveryCode || generateRecoveryCode();
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveVaultKey(recoveryCode, salt);
  const plaintext = new TextEncoder().encode(params.password);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    plaintext,
  );

  const expiresAtMs =
    params.ttlHours && params.ttlHours > 0
      ? Date.now() + params.ttlHours * 60 * 60 * 1000
      : 0;

  const emailHash = await computeEmailLookupHash(params.email);
  await setDoc(doc(db, 'recovery_vaults', emailHash), {
    ownerUid: params.ownerUid,
    accountType: params.accountType,
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
    salt: bytesToBase64(salt),
    expiresAtMs,
    version: 1,
    updatedAt: serverTimestamp(),
  });

  return { recoveryCode, expiresAtMs };
}

export async function peekRecoveryVault(email: string): Promise<{
  exists: boolean;
  expired: boolean;
  expiresAtMs: number;
  accountType: VaultAccountType;
}> {
  const emailHash = await computeEmailLookupHash(email);
  const snap = await getDoc(doc(db, 'recovery_vaults', emailHash));
  if (!snap.exists()) {
    return { exists: false, expired: false, expiresAtMs: 0, accountType: 'student' };
  }
  const data = snap.data() as RecoveryVaultDoc;
  const expiresAtMs = Number(data.expiresAtMs || 0);
  const expired = expiresAtMs > 0 && Date.now() > expiresAtMs;
  return {
    exists: true,
    expired,
    expiresAtMs,
    accountType: data.accountType === 'staff' ? 'staff' : 'student',
  };
}

/**
 * Looks up the existing Firebase Auth UID associated with an email address from
 * its encrypted recovery vault record (if sealed previously), enabling clean
 * re-activation when an admin re-adds a previously deleted teacher or judge.
 */
export async function lookupVaultOwnerUid(email: string): Promise<string | null> {
  try {
    const emailHash = await computeEmailLookupHash(email);
    const snap = await getDoc(doc(db, 'recovery_vaults', emailHash));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<RecoveryVaultDoc>;
    return typeof data.ownerUid === 'string' && data.ownerUid.length >= 4 ? data.ownerUid : null;
  } catch {
    return null;
  }
}

/**
 * Unseals the recovery vault strictly in browser memory using the supplied recovery code.
 * Throws a coded Error ('vault/not-found' | 'vault/expired' | 'vault/invalid-code') on failure.
 */
export async function unsealRecoveryVault(
  email: string,
  recoveryCode: string,
): Promise<{ currentPassword: string; ownerUid: string; accountType: VaultAccountType }> {
  const emailHash = await computeEmailLookupHash(email);
  const snap = await getDoc(doc(db, 'recovery_vaults', emailHash));
  if (!snap.exists()) {
    const err = new Error('No self-service recovery key is set up for this email address yet.');
    (err as Error & { code: string }).code = 'vault/not-found';
    throw err;
  }

  const data = snap.data() as RecoveryVaultDoc;
  const expiresAtMs = Number(data.expiresAtMs || 0);
  if (expiresAtMs > 0 && Date.now() > expiresAtMs) {
    const err = new Error('This 24-hour recovery link has expired.');
    (err as Error & { code: string }).code = 'vault/expired';
    throw err;
  }

  try {
    const salt = base64ToBytes(data.salt);
    const iv = base64ToBytes(data.iv);
    const ciphertext = base64ToBytes(data.ciphertext);
    const key = await deriveVaultKey(recoveryCode, salt);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      key,
      ciphertext.buffer as ArrayBuffer,
    );
    const currentPassword = new TextDecoder().decode(decrypted);
    return {
      currentPassword,
      ownerUid: data.ownerUid,
      accountType: data.accountType === 'staff' ? 'staff' : 'student',
    };
  } catch {
    const err = new Error('That recovery code does not match this account. Please check it carefully.');
    (err as Error & { code: string }).code = 'vault/invalid-code';
    throw err;
  }
}

export async function clearRecoveryVault(email: string): Promise<void> {
  const emailHash = await computeEmailLookupHash(email);
  await deleteDoc(doc(db, 'recovery_vaults', emailHash));
}

export function buildVaultResetLink(email: string, recoveryCode: string): string {
  const url = new URL(window.location.origin);
  url.searchParams.set('mode', 'vaultReset');
  url.searchParams.set('email', email.trim().toLowerCase());
  url.searchParams.set('code', recoveryCode.trim().toUpperCase());
  return url.toString();
}

export function get24HourExpiryMs(): number {
  return Date.now() + TWENTY_FOUR_HOURS_MS;
}
