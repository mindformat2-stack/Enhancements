import {
  NEWTON_SCHOOLS,
  OFFICIAL_RESOURCES,
  QUESTS,
  type KeyStage,
} from '../data/competitionData';
import type {
  DriveCampusFolderRef,
  DriveFolderRef,
  DriveSkillCategoryFolderRef,
  DriveVaultConfig,
} from '../types/portal';

// In-memory cache ONLY (never stored in localStorage or sessionStorage).
let cachedDriveAccessToken: string | null = null;

export function setDriveAccessToken(token: string | null) {
  cachedDriveAccessToken = token;
}

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function clearDriveAccessToken() {
  cachedDriveAccessToken = null;
}

export interface DriveFileResult {
  id: string;
  name: string;
  webViewLink: string;
  mimeType: string;
  size?: string;
}

export interface DriveProvisionProgress {
  completed: number;
  total: number;
  currentLabel: string;
}

export type MainSkillCategory = 'Graphic Design' | 'Presentation' | 'Programming';

/**
 * Official 3 Main Categories -> Key Stages structure inside every Newton school folder:
 *  - Graphic Design -> KS1 (Years 1–2), KS2 (Years 3–6)
 *  - Presentation   -> KS1 (Years 1–2), KS2 (Years 3–6), KS3 (Years 7–9), KS4 (Years 10–11)
 *  - Programming    -> KS2 (Years 3–6), KS3 (Years 7–9), KS4 (Years 10–11)
 */
export const MAIN_SKILL_CATEGORY_TREE: Array<{
  category: MainSkillCategory;
  keyStages: KeyStage[];
}> = [
  { category: 'Graphic Design', keyStages: ['KS1', 'KS2'] },
  { category: 'Presentation', keyStages: ['KS1', 'KS2', 'KS3', 'KS4'] },
  { category: 'Programming', keyStages: ['KS2', 'KS3', 'KS4'] },
];

const KEY_STAGE_FOLDER_LABELS: Record<KeyStage, string> = {
  KS1: 'KS1 (Years 1–2)',
  KS2: 'KS2 (Years 3–6)',
  KS3: 'KS3 (Years 7–9)',
  KS4: 'KS4 (Years 10–11)',
};

/**
 * Single master Google Drive folder that houses every competition document,
 * pack, school submission subfolder, and report in one easy-to-follow place.
 */
export const MASTER_DRIVE_FOLDER_NAME = 'The Witnesses 2027 — Computing Competition';

const LEGACY_ROOT_VAULT_NAMES = [
  'The Witnesses 2027 — Newton Computing Competition Vault',
];

export const FOLDER_TEACHER = '01 — Teacher Packs & Handbooks';
export const FOLDER_STUDENT = '02 — Student Guides & Resources';
export const FOLDER_PARENT = '03 — Parent & Family Packs';
export const FOLDER_PROJECTS = '04 — Student Project Submissions';
export const FOLDER_REPORTS = '05 — Competition Reports & Exports';

const TOP_LEVEL_SECTION_FOLDERS = [
  FOLDER_TEACHER,
  FOLDER_STUDENT,
  FOLDER_PARENT,
  FOLDER_PROJECTS,
  FOLDER_REPORTS,
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function driveJsonFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {},
  attempt = 0,
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers || {}),
    },
  });
  if ((res.status === 429 || res.status >= 500) && attempt < 3) {
    await sleep(450 * Math.pow(2, attempt));
    return driveJsonFetch<T>(url, accessToken, init, attempt + 1);
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Drive request failed (${res.status}): ${errText || res.statusText}`);
  }
  if (res.status === 204) {
    return {} as T;
  }
  return (await res.json()) as T;
}

function escapeDriveQueryString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function extractGoogleDriveFileId(url: string): string | null {
  const match = url.match(/\/(?:document|spreadsheets|presentation|file)\/d\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) return match[1];
  const idParam = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return idParam?.[1] || null;
}

export function getSchoolFolderName(campusCode: string): string {
  const school = NEWTON_SCHOOLS.find((s) => s.code === campusCode);
  return school ? school.name : campusCode;
}

export function getKeyStageFolderName(ks: KeyStage): string {
  return KEY_STAGE_FOLDER_LABELS[ks] || ks;
}

export function getMainCategoryForQuest(questId: string): {
  skillCategory: MainSkillCategory;
  keyStage: KeyStage;
} {
  const quest = QUESTS.find((q) => q.id === questId) ?? QUESTS[0];
  const rawName = quest.catName;
  const skillCategory: MainSkillCategory =
    rawName === 'Programming'
      ? 'Programming'
      : rawName === 'Presentation'
        ? 'Presentation'
        : 'Graphic Design';
  return { skillCategory, keyStage: quest.ks };
}

export function getStudentSubmissionFolderPathLabel(campusCode: string, questId: string): string {
  const schoolName = getSchoolFolderName(campusCode);
  const { skillCategory, keyStage } = getMainCategoryForQuest(questId);
  return `${MASTER_DRIVE_FOLDER_NAME} / ${FOLDER_PROJECTS} / ${schoolName} / ${skillCategory} / ${getKeyStageFolderName(keyStage)}`;
}

export async function createDriveFolder(
  accessToken: string,
  folderName: string,
  parentFolderId?: string,
): Promise<{ id: string; webViewLink: string }> {
  const metadata: Record<string, unknown> = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentFolderId) {
    metadata.parents = [parentFolderId];
  }

  const created = await driveJsonFetch<{ id: string; webViewLink?: string }>(
    'https://www.googleapis.com/drive/v3/files?fields=id,webViewLink',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    },
  );

  return {
    id: created.id,
    webViewLink: created.webViewLink || `https://drive.google.com/drive/folders/${created.id}`,
  };
}

async function renameDriveItem(
  accessToken: string,
  fileId: string,
  newName: string,
): Promise<{ id: string; webViewLink: string }> {
  const updated = await driveJsonFetch<{ id: string; webViewLink?: string }>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,webViewLink`,
    accessToken,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName }),
    },
  );
  return {
    id: updated.id,
    webViewLink: updated.webViewLink || `https://drive.google.com/drive/folders/${updated.id}`,
  };
}

async function moveDriveItemToParent(
  accessToken: string,
  fileId: string,
  newParentId: string,
  previousParents?: string[],
): Promise<void> {
  let removeParents = previousParents?.filter((p) => p !== newParentId) ?? [];
  if (!previousParents) {
    try {
      const info = await driveJsonFetch<{ parents?: string[] }>(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=parents`,
        accessToken,
      );
      removeParents = (info.parents || []).filter((p) => p !== newParentId);
    } catch {
      removeParents = [];
    }
  }
  const params = new URLSearchParams({ addParents: newParentId });
  if (removeParents.length > 0) {
    params.set('removeParents', removeParents.join(','));
  }
  await driveJsonFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    accessToken,
    { method: 'PATCH' },
  );
}

/**
 * Idempotent folder helper: finds an existing non-trashed folder with the exact name
 * inside `parentFolderId` (or Drive root) before creating a new one, preventing duplicates.
 */
export async function ensureDriveFolder(
  accessToken: string,
  folderName: string,
  parentFolderId?: string,
): Promise<DriveFolderRef> {
  const escaped = escapeDriveQueryString(folderName);
  const parentClause = parentFolderId
    ? `'${escapeDriveQueryString(parentFolderId)}' in parents and `
    : `'root' in parents and `;
  const q = encodeURIComponent(
    `${parentClause}name = '${escaped}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );

  try {
    const existing = await driveJsonFetch<{
      files?: Array<{ id: string; webViewLink?: string }>;
    }>(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,webViewLink)&pageSize=1`,
      accessToken,
    );
    const match = existing.files?.[0];
    if (match?.id) {
      return {
        folderId: match.id,
        folderUrl: match.webViewLink || `https://drive.google.com/drive/folders/${match.id}`,
      };
    }
  } catch {
    // Fall through to creation if search fails on restricted parent
  }

  const created = await createDriveFolder(accessToken, folderName, parentFolderId);
  return {
    folderId: created.id,
    folderUrl: created.webViewLink,
  };
}

/**
 * Ensures the ONE single master folder ("The Witnesses 2027 — Computing Competition")
 * exists in My Drive root. If an older vault folder already exists (from an earlier run),
 * it reuses and renames it in place so all folders remain consolidated in ONE place.
 */
export async function ensureMasterCompetitionFolder(
  accessToken: string,
  existingRootFolderId?: string,
): Promise<DriveFolderRef> {
  // 1. Reuse existing saved root folder if it still exists and isn't trashed
  if (existingRootFolderId) {
    try {
      const meta = await driveJsonFetch<{
        id: string;
        name?: string;
        trashed?: boolean;
        webViewLink?: string;
      }>(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existingRootFolderId)}?fields=id,name,trashed,webViewLink`,
        accessToken,
      );
      if (meta.id && !meta.trashed) {
        if (meta.name !== MASTER_DRIVE_FOLDER_NAME) {
          const renamed = await renameDriveItem(accessToken, meta.id, MASTER_DRIVE_FOLDER_NAME);
          return { folderId: renamed.id, folderUrl: renamed.webViewLink };
        }
        return {
          folderId: meta.id,
          folderUrl: meta.webViewLink || `https://drive.google.com/drive/folders/${meta.id}`,
        };
      }
    } catch {
      // Saved folder was deleted or inaccessible — search Drive root next
    }
  }

  // 2. Check if the master folder already exists in Drive root
  const findInRoot = async (name: string): Promise<DriveFolderRef | null> => {
    const q = encodeURIComponent(
      `'root' in parents and name = '${escapeDriveQueryString(name)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    );
    try {
      const res = await driveJsonFetch<{
        files?: Array<{ id: string; webViewLink?: string }>;
      }>(
        `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,webViewLink)&pageSize=1`,
        accessToken,
      );
      const match = res.files?.[0];
      if (match?.id) {
        return {
          folderId: match.id,
          folderUrl: match.webViewLink || `https://drive.google.com/drive/folders/${match.id}`,
        };
      }
    } catch {
      // ignore
    }
    return null;
  };

  const currentMaster = await findInRoot(MASTER_DRIVE_FOLDER_NAME);
  if (currentMaster) {
    return currentMaster;
  }

  // 3. Check for any legacy root folder name and rename it in place to prevent duplicates
  for (const legacyName of LEGACY_ROOT_VAULT_NAMES) {
    const legacy = await findInRoot(legacyName);
    if (legacy) {
      const renamed = await renameDriveItem(
        accessToken,
        legacy.folderId,
        MASTER_DRIVE_FOLDER_NAME,
      );
      return { folderId: renamed.id, folderUrl: renamed.webViewLink };
    }
  }

  // 4. Create the single master folder cleanly
  const created = await createDriveFolder(accessToken, MASTER_DRIVE_FOLDER_NAME);
  return {
    folderId: created.id,
    folderUrl: created.webViewLink,
  };
}

/**
 * Pulls any loose competition section folders sitting directly in My Drive root
 * (outside the master folder) straight into the ONE master folder.
 */
async function consolidateLooseFoldersIntoMaster(
  accessToken: string,
  masterFolderId: string,
): Promise<void> {
  try {
    const nameClauses = TOP_LEVEL_SECTION_FOLDERS.map(
      (n) => `name = '${escapeDriveQueryString(n)}'`,
    ).join(' or ');
    const q = encodeURIComponent(
      `'root' in parents and (${nameClauses}) and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    );
    const res = await driveJsonFetch<{
      files?: Array<{ id: string; name: string; parents?: string[] }>;
    }>(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,parents)&pageSize=20`,
      accessToken,
    );
    for (const folder of res.files || []) {
      if (folder.id && folder.id !== masterFolderId) {
        try {
          await moveDriveItemToParent(accessToken, folder.id, masterFolderId, folder.parents);
        } catch {
          // Non-fatal if user lacks move permission on an item
        }
      }
    }
  } catch {
    // Non-fatal
  }
}

/**
 * Ensures a Google Drive shortcut exists inside `parentFolderId` pointing to `targetFileId`,
 * so all Official Competition Google Docs & Sheets are accessible inside the ONE master folder.
 */
async function ensureDriveShortcut(
  accessToken: string,
  targetFileId: string,
  shortcutName: string,
  parentFolderId: string,
): Promise<void> {
  const escaped = escapeDriveQueryString(shortcutName);
  const q = encodeURIComponent(
    `'${escapeDriveQueryString(parentFolderId)}' in parents and name = '${escaped}' and trashed = false`,
  );
  try {
    const existing = await driveJsonFetch<{ files?: Array<{ id: string }> }>(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&pageSize=1`,
      accessToken,
    );
    if (existing.files && existing.files.length > 0) {
      return;
    }
  } catch {
    // Continue to create shortcut
  }

  try {
    await driveJsonFetch(
      'https://www.googleapis.com/drive/v3/files?fields=id',
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: shortcutName,
          mimeType: 'application/vnd.google-apps.shortcut',
          parents: [parentFolderId],
          shortcutDetails: {
            targetId: targetFileId,
          },
        }),
      },
    );
  } catch {
    // Non-fatal if shortcut creation is restricted for a specific target file
  }
}

export async function setDriveAnyoneReaderPermission(
  accessToken: string,
  fileId: string,
): Promise<void> {
  await driveJsonFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    },
  );
}

/**
 * Uploads any browser File or Blob directly to Google Drive using multipart upload.
 */
export async function uploadFileToGoogleDrive(
  accessToken: string,
  file: Blob,
  fileName: string,
  options?: {
    parentFolderId?: string;
    mimeType?: string;
    shareAnyoneReader?: boolean;
  },
): Promise<DriveFileResult> {
  const mimeType = options?.mimeType || file.type || 'application/octet-stream';
  const metadata: Record<string, unknown> = {
    name: fileName,
    mimeType,
  };
  if (options?.parentFolderId) {
    metadata.parents = [options.parentFolderId];
  }

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file, fileName);

  const uploaded = await driveJsonFetch<DriveFileResult>(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,mimeType,size',
    accessToken,
    {
      method: 'POST',
      body: form,
    },
  );

  if (options?.shareAnyoneReader) {
    try {
      await setDriveAnyoneReaderPermission(accessToken, uploaded.id);
    } catch {
      // Some Workspace domains restrict public sharing; keep the uploaded file link intact.
    }
  }

  return {
    ...uploaded,
    webViewLink: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
  };
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  await driveJsonFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    {
      method: 'DELETE',
    },
  );
}

export async function listDriveFolderFiles(
  accessToken: string,
  folderId: string,
): Promise<DriveFileResult[]> {
  const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const data = await driveJsonFetch<{ files?: DriveFileResult[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink,mimeType,size)&orderBy=modifiedTime desc&pageSize=40`,
    accessToken,
  );
  return data.files ?? [];
}

/**
 * Concurrency-bounded parallel runner to keep Google Drive API fast and within quotas.
 */
async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx]);
    }
  });
  await Promise.all(runners);
}

/**
 * Ensures the proper audience folder exists inside the ONE master competition folder:
 *  - TEACHER -> 01 — Teacher Packs & Handbooks
 *  - STUDENT -> 02 — Student Guides & Resources
 *  - PARENT  -> 03 — Parent & Family Packs
 */
export async function ensureAudienceResourceFolder(
  accessToken: string,
  vault: DriveVaultConfig | null,
  audience: 'TEACHER' | 'STUDENT' | 'PARENT',
): Promise<{ folderId: string; folderUrl: string; folderLabel: string }> {
  if (audience === 'TEACHER' && vault?.teacherFolderId) {
    return {
      folderId: vault.teacherFolderId,
      folderUrl: vault.teacherFolderUrl,
      folderLabel: FOLDER_TEACHER,
    };
  }
  if (audience === 'STUDENT' && vault?.studentFolderId) {
    return {
      folderId: vault.studentFolderId,
      folderUrl: vault.studentFolderUrl,
      folderLabel: FOLDER_STUDENT,
    };
  }
  if (audience === 'PARENT' && vault?.parentFolderId) {
    return {
      folderId: vault.parentFolderId,
      folderUrl: vault.parentFolderUrl || `https://drive.google.com/drive/folders/${vault.parentFolderId}`,
      folderLabel: FOLDER_PARENT,
    };
  }

  const root = await ensureMasterCompetitionFolder(accessToken, vault?.rootFolderId);

  const targetName =
    audience === 'TEACHER'
      ? FOLDER_TEACHER
      : audience === 'STUDENT'
        ? FOLDER_STUDENT
        : FOLDER_PARENT;

  const folder = await ensureDriveFolder(accessToken, targetName, root.folderId);
  return {
    folderId: folder.folderId,
    folderUrl: folder.folderUrl,
    folderLabel: targetName,
  };
}

/**
 * Ensures Executive Reports & Exports ALWAYS land inside the ONE master folder:
 *   The Witnesses 2027 — Computing Competition / 05 — Competition Reports & Exports
 */
export async function ensureReportsFolder(
  accessToken: string,
  vault: DriveVaultConfig | null,
): Promise<DriveFolderRef> {
  if (vault?.reportsFolderId) {
    return {
      folderId: vault.reportsFolderId,
      folderUrl: vault.reportsFolderUrl,
    };
  }
  const root = await ensureMasterCompetitionFolder(accessToken, vault?.rootFolderId);
  return ensureDriveFolder(accessToken, FOLDER_REPORTS, root.folderId);
}

/**
 * Guarantees the exact organised upload path for any student project inside the ONE master folder:
 *   The Witnesses 2027 — Computing Competition / 04 — Student Project Submissions / [Full School Name] / [Graphic Design | Presentation | Programming] / [KS1..KS4]
 */
export async function ensureStudentSubmissionFolder(
  accessToken: string,
  vault: DriveVaultConfig | null,
  campusCode: string,
  questId: string,
): Promise<{ folderId: string; folderUrl: string; pathLabel: string }> {
  const schoolName = getSchoolFolderName(campusCode);
  const { skillCategory, keyStage } = getMainCategoryForQuest(questId);
  const ksFolderName = getKeyStageFolderName(keyStage);
  const pathLabel = getStudentSubmissionFolderPathLabel(campusCode, questId);

  const existingSchool = vault?.campusFolders?.[campusCode];
  const existingSkillCat = existingSchool?.skillCategories?.[skillCategory];
  const existingKs = existingSkillCat?.keyStages?.[keyStage];

  // Fast path: full School -> Main Category -> Key Stage folder already cached
  if (existingKs?.folderId) {
    return {
      folderId: existingKs.folderId,
      folderUrl: existingKs.folderUrl,
      pathLabel,
    };
  }

  // Resolve School folder inside the ONE master folder
  let schoolFolderId = existingSchool?.folderId;
  if (!schoolFolderId) {
    const projectsRootId = vault?.projectsFolderId
      ? vault.projectsFolderId
      : (
          await ensureDriveFolder(
            accessToken,
            FOLDER_PROJECTS,
            (await ensureMasterCompetitionFolder(accessToken, vault?.rootFolderId)).folderId,
          )
        ).folderId;
    const schoolFolder = await ensureDriveFolder(accessToken, schoolName, projectsRootId);
    schoolFolderId = schoolFolder.folderId;
  }

  // Resolve Main Category folder inside School folder (Graphic Design / Presentation / Programming)
  let skillCatFolderId = existingSkillCat?.folderId;
  if (!skillCatFolderId) {
    try {
      const catFolder = await ensureDriveFolder(accessToken, skillCategory, schoolFolderId);
      skillCatFolderId = catFolder.folderId;
    } catch {
      // If a student account cannot write inside the Admin's Drive folder,
      // mirror the exact same Master Folder / 04 — Student Project Submissions / School / Category / Key Stage tree in their own Drive.
      const personalRoot = await ensureMasterCompetitionFolder(accessToken);
      const personalProjects = await ensureDriveFolder(
        accessToken,
        FOLDER_PROJECTS,
        personalRoot.folderId,
      );
      const personalSchool = await ensureDriveFolder(
        accessToken,
        schoolName,
        personalProjects.folderId,
      );
      const personalCat = await ensureDriveFolder(
        accessToken,
        skillCategory,
        personalSchool.folderId,
      );
      const personalKs = await ensureDriveFolder(accessToken, ksFolderName, personalCat.folderId);
      return {
        folderId: personalKs.folderId,
        folderUrl: personalKs.folderUrl,
        pathLabel,
      };
    }
  }

  // Resolve Key Stage folder inside Main Category folder
  const ksFolder = await ensureDriveFolder(accessToken, ksFolderName, skillCatFolderId);
  return {
    folderId: ksFolder.folderId,
    folderUrl: ksFolder.folderUrl,
    pathLabel,
  };
}

/**
 * Provisions & consolidates EVERYTHING into ONE single master folder in Google Drive:
 *
 *  The Witnesses 2027 — Computing Competition
 *    ├── 01 — Teacher Packs & Handbooks        (+ shortcuts to Official Packs 01 & 06)
 *    ├── 02 — Student Guides & Resources       (+ shortcuts to Official Packs 02 & 04)
 *    ├── 03 — Parent & Family Packs            (+ shortcuts to Official Packs 03 & 05)
 *    ├── 04 — Student Project Submissions
 *    │     └── [All 10 Newton Schools]
 *    │           ├── Graphic Design  -> KS1 (Years 1–2), KS2 (Years 3–6)
 *    │           ├── Presentation    -> KS1 (Years 1–2), KS2 (Years 3–6), KS3 (Years 7–9), KS4 (Years 10–11)
 *    │           └── Programming     -> KS2 (Years 3–6), KS3 (Years 7–9), KS4 (Years 10–11)
 *    └── 05 — Competition Reports & Exports
 */
export async function setupCompetitionDriveVault(
  accessToken: string,
  adminUid: string,
  onProgress?: (progress: DriveProvisionProgress) => void,
  existingVault?: DriveVaultConfig | null,
): Promise<Omit<DriveVaultConfig, 'updatedAt'>> {
  const ksCountPerSchool = MAIN_SKILL_CATEGORY_TREE.reduce((sum, m) => sum + m.keyStages.length, 0);
  const totalSteps =
    6 +
    OFFICIAL_RESOURCES.length +
    NEWTON_SCHOOLS.length * (1 + MAIN_SKILL_CATEGORY_TREE.length + ksCountPerSchool);
  let completed = 0;
  const tick = (label: string) => {
    completed++;
    onProgress?.({ completed, total: totalSteps, currentLabel: label });
  };

  // 1. Ensure ONE single master folder (reusing/renaming any prior vault folder to avoid duplicates)
  const root = await ensureMasterCompetitionFolder(accessToken, existingVault?.rootFolderId);
  tick(MASTER_DRIVE_FOLDER_NAME);

  // Pull any loose top-level competition folders straight inside the ONE master folder
  await consolidateLooseFoldersIntoMaster(accessToken, root.folderId);

  // 2. Ensure all 5 numbered sections inside the ONE master folder
  const [teacherFolder, studentFolder, parentFolder, projectsFolder, reportsFolder] =
    await Promise.all([
      ensureDriveFolder(accessToken, FOLDER_TEACHER, root.folderId).then((f) => {
        tick(FOLDER_TEACHER);
        return f;
      }),
      ensureDriveFolder(accessToken, FOLDER_STUDENT, root.folderId).then((f) => {
        tick(FOLDER_STUDENT);
        return f;
      }),
      ensureDriveFolder(accessToken, FOLDER_PARENT, root.folderId).then((f) => {
        tick(FOLDER_PARENT);
        return f;
      }),
      ensureDriveFolder(accessToken, FOLDER_PROJECTS, root.folderId).then((f) => {
        tick(FOLDER_PROJECTS);
        return f;
      }),
      ensureDriveFolder(accessToken, FOLDER_REPORTS, root.folderId).then((f) => {
        tick(FOLDER_REPORTS);
        return f;
      }),
    ]);

  // 3. Link all 6 Official Competition Packs inside Folders 01, 02, and 03 as Drive shortcuts
  await runWithConcurrency(OFFICIAL_RESOURCES, 3, async (res) => {
    const targetId = extractGoogleDriveFileId(res.driveUrl);
    const parentId =
      res.audience === 'TEACHER'
        ? teacherFolder.folderId
        : res.audience === 'STUDENT'
          ? studentFolder.folderId
          : parentFolder.folderId;
    if (targetId) {
      await ensureDriveShortcut(accessToken, targetId, res.title, parentId);
    }
    tick(`Linked: ${res.title}`);
  });

  // Share the public guide folders read-only if permitted by domain policy
  try {
    await Promise.all([
      setDriveAnyoneReaderPermission(accessToken, studentFolder.folderId),
      setDriveAnyoneReaderPermission(accessToken, teacherFolder.folderId),
      setDriveAnyoneReaderPermission(accessToken, parentFolder.folderId),
    ]);
  } catch {
    // Domain policy may restrict anyone-with-link sharing; folders remain valid for direct sharing.
  }

  const campusFolders: Record<string, DriveCampusFolderRef> = {};

  // 4. Ensure all 10 School folders inside 04 — Student Project Submissions
  await runWithConcurrency(NEWTON_SCHOOLS, 5, async (school) => {
    const schoolFolder = await ensureDriveFolder(accessToken, school.name, projectsFolder.folderId);
    campusFolders[school.code] = {
      folderId: schoolFolder.folderId,
      folderUrl: schoolFolder.folderUrl,
      skillCategories: {},
    };
    tick(school.name);
  });

  // 5. Ensure the 3 Main Category folders inside every School folder
  const schoolMainCatPairs = NEWTON_SCHOOLS.flatMap((school) =>
    MAIN_SKILL_CATEGORY_TREE.map((m) => ({ school, ...m })),
  );

  await runWithConcurrency(schoolMainCatPairs, 5, async ({ school, category }) => {
    const parentId = campusFolders[school.code].folderId;
    const catFolder = await ensureDriveFolder(accessToken, category, parentId);
    if (!campusFolders[school.code].skillCategories) {
      campusFolders[school.code].skillCategories = {};
    }
    campusFolders[school.code].skillCategories![category] = {
      folderId: catFolder.folderId,
      folderUrl: catFolder.folderUrl,
      keyStages: {},
    };
    tick(`${school.name} · ${category}`);
  });

  // 6. Ensure Key Stage subfolders inside each of the 3 Main Category folders
  const schoolKsPairs = NEWTON_SCHOOLS.flatMap((school) =>
    MAIN_SKILL_CATEGORY_TREE.flatMap((m) =>
      m.keyStages.map((ks) => ({ school, category: m.category, ks })),
    ),
  );

  await runWithConcurrency(schoolKsPairs, 6, async ({ school, category, ks }) => {
    const skillCatEntry = campusFolders[school.code].skillCategories?.[category];
    if (!skillCatEntry) return;
    const ksFolder = await ensureDriveFolder(
      accessToken,
      getKeyStageFolderName(ks),
      skillCatEntry.folderId,
    );
    if (!skillCatEntry.keyStages) {
      skillCatEntry.keyStages = {};
    }
    skillCatEntry.keyStages[ks] = ksFolder;
    tick(`${school.name} · ${category} · ${ks}`);
  });

  return {
    rootFolderId: root.folderId,
    rootFolderUrl: root.folderUrl,
    teacherFolderId: teacherFolder.folderId,
    teacherFolderUrl: teacherFolder.folderUrl,
    studentFolderId: studentFolder.folderId,
    studentFolderUrl: studentFolder.folderUrl,
    parentFolderId: parentFolder.folderId,
    parentFolderUrl: parentFolder.folderUrl,
    projectsFolderId: projectsFolder.folderId,
    projectsFolderUrl: projectsFolder.folderUrl,
    reportsFolderId: reportsFolder.folderId,
    reportsFolderUrl: reportsFolder.folderUrl,
    campusFolders,
    updatedBy: adminUid,
  };
}

/**
 * Syncs/repairs the 3 Main Category folders and their Key Stage subfolders for one or more schools.
 */
export async function provisionSchoolCategoryKeyStageFolders(
  accessToken: string,
  vault: DriveVaultConfig,
  schoolCodes: string[],
  onProgress?: (progress: DriveProvisionProgress) => void,
): Promise<Record<string, DriveCampusFolderRef>> {
  const nextCampusFolders: Record<string, DriveCampusFolderRef> = {
    ...vault.campusFolders,
  };
  const targetSchools = NEWTON_SCHOOLS.filter((s) => schoolCodes.includes(s.code));
  const ksCountPerSchool = MAIN_SKILL_CATEGORY_TREE.reduce((sum, m) => sum + m.keyStages.length, 0);
  const totalSteps =
    targetSchools.length * (1 + MAIN_SKILL_CATEGORY_TREE.length + ksCountPerSchool);
  let completed = 0;
  const tick = (label: string) => {
    completed++;
    onProgress?.({ completed, total: totalSteps, currentLabel: label });
  };

  for (const school of targetSchools) {
    const existingCampus = nextCampusFolders[school.code];
    const schoolFolder = existingCampus?.folderId
      ? { folderId: existingCampus.folderId, folderUrl: existingCampus.folderUrl }
      : await ensureDriveFolder(accessToken, school.name, vault.projectsFolderId);

    const nextSkillCategories: Record<string, DriveSkillCategoryFolderRef> = {
      ...(existingCampus?.skillCategories || {}),
    };
    tick(school.name);

    await runWithConcurrency(MAIN_SKILL_CATEGORY_TREE, 3, async ({ category, keyStages }) => {
      const existingCat = nextSkillCategories[category];
      const catFolder = existingCat?.folderId
        ? { folderId: existingCat.folderId, folderUrl: existingCat.folderUrl }
        : await ensureDriveFolder(accessToken, category, schoolFolder.folderId);

      const nextKs: Record<string, DriveFolderRef> = { ...(existingCat?.keyStages || {}) };
      tick(`${school.name} · ${category}`);

      await runWithConcurrency(keyStages, 4, async (ks) => {
        const existingKs = nextKs[ks];
        nextKs[ks] = existingKs?.folderId
          ? existingKs
          : await ensureDriveFolder(accessToken, getKeyStageFolderName(ks), catFolder.folderId);
        tick(`${school.name} · ${category} · ${ks}`);
      });

      nextSkillCategories[category] = {
        folderId: catFolder.folderId,
        folderUrl: catFolder.folderUrl,
        keyStages: nextKs,
      };
    });

    nextCampusFolders[school.code] = {
      folderId: schoolFolder.folderId,
      folderUrl: schoolFolder.folderUrl,
      skillCategories: nextSkillCategories,
    };
  }

  return nextCampusFolders;
}
