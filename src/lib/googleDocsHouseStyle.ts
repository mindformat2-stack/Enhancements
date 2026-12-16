/**
 * Google Docs & Google Sheets House Style Formatting Engine
 * Applies "The Witnesses: The 5th Annual Computing Competition" official visual identity
 * (Hosted by Newton International School West Bay · The Newton Group of Schools):
 *   - Deep Heritage Navy: #0F1D3A
 *   - Royal Heritage Gold: #B8860B / #C99A2E / #EAD7A4
 *   - Warm Heritage Cream: #FAF6EC
 *   - Editorial Headings: Playfair Display
 *   - Body & Tables: Plus Jakarta Sans
 *   - A4 Portrait Geometry, Institutional Letterhead, Header & Footer, Policy Consistency
 */

import type { PhaseItem } from '../data/competitionData';
import {
  OFFICIAL_DRIVE_IDS,
  rebuildOfficialSheet06,
  repairExistingGoogleDocContent,
} from './driveDocumentRepair';

export type WorkspaceFileKind = 'doc' | 'sheet';

export interface ParsedWorkspaceLink {
  kind: WorkspaceFileKind;
  fileId: string;
  url: string;
}

export interface HouseStyleOptions {
  applyTypographyAndTables: boolean;
  applyLetterheadAndHeaderFooter: boolean;
  syncInstitutionalWording: boolean;
  repairContentAndPolicies?: boolean;
  populate2027Dates?: boolean;
  rebuildCorruptedFiles?: boolean;
  phases?: PhaseItem[];
}

export interface FormatFileSummary {
  fileId: string;
  kind: WorkspaceFileKind;
  remoteTitle: string;
  changesApplied: string[];
}

// Brand palette in Google Workspace 0..1 RGB floats
const RGB_NAVY = { red: 15 / 255, green: 29 / 255, blue: 58 / 255 }; // #0F1D3A
const RGB_NAVY_SUBTLE = { red: 23 / 255, green: 42 / 255, blue: 82 / 255 }; // #172A52
const RGB_GOLD = { red: 184 / 255, green: 134 / 255, blue: 11 / 255 }; // #B8860B
const RGB_GOLD_RULE = { red: 201 / 255, green: 154 / 255, blue: 46 / 255 }; // #C99A2E
const RGB_GOLD_LIGHT = { red: 234 / 255, green: 215 / 255, blue: 164 / 255 }; // #EAD7A4
const RGB_CREAM = { red: 250 / 255, green: 246 / 255, blue: 236 / 255 }; // #FAF6EC
const RGB_CHARCOAL = { red: 30 / 255, green: 41 / 255, blue: 59 / 255 }; // #1E293B
const RGB_MUTED = { red: 71 / 255, green: 85 / 255, blue: 105 / 255 }; // #475569
const RGB_BORDER = { red: 203 / 255, green: 213 / 255, blue: 225 / 255 }; // #CBD5E1
const RGB_WHITE = { red: 1, green: 1, blue: 1 };

const HEADER_FONT = 'Playfair Display';
const BODY_FONT = 'Plus Jakarta Sans';

const INSTITUTIONAL_REPLACEMENTS: Array<{ from: string; to: string }> = [
  { from: 'Official Competition Office:', to: 'Official E-mail:' },
  { from: 'Official Office:', to: 'Official E-mail:' },
  { from: 'NIS-WESTBAY', to: 'Newton International School West Bay' },
  { from: 'NIA-LUSAIL', to: 'Newton International Academy Lusail' },
];

/**
 * Extracts a Google Docs or Google Sheets file ID and type from a URL.
 */
export function parseGoogleWorkspaceUrl(url: string): ParsedWorkspaceLink | null {
  const trimmed = (url || '').trim();
  if (!trimmed) return null;

  const docMatch = trimmed.match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/i);
  if (docMatch?.[1]) {
    return { kind: 'doc', fileId: docMatch[1], url: trimmed };
  }

  const sheetMatch = trimmed.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/i);
  if (sheetMatch?.[1]) {
    return { kind: 'sheet', fileId: sheetMatch[1], url: trimmed };
  }

  return null;
}

async function workspaceJsonFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const errJson = (await res.json()) as { error?: { message?: string; status?: string } };
      if (errJson?.error?.message) {
        detail = errJson.error.message;
      }
    } catch {
      const raw = await res.text().catch(() => '');
      if (raw) detail = raw.slice(0, 220);
    }

    if (res.status === 401 || res.status === 403) {
      throw new Error(
        `Permission needed (${res.status}): ${detail}. Make sure you signed in with the Google account that has Editor access to this file and approved Google Docs & Sheets permissions.`,
      );
    }
    throw new Error(`Google Workspace API error (${res.status}): ${detail}`);
  }
  return (await res.json()) as T;
}

// ==================== GOOGLE DOCS ENGINE ====================

interface DocsTextRun {
  content?: string;
  textStyle?: {
    bold?: boolean;
    italic?: boolean;
    fontSize?: { magnitude?: number };
  };
}

interface DocsParagraphElement {
  startIndex?: number;
  endIndex?: number;
  textRun?: DocsTextRun;
}

interface DocsParagraph {
  elements?: DocsParagraphElement[];
  paragraphStyle?: {
    namedStyleType?: string;
    headingId?: string;
  };
  bullet?: unknown;
}

interface DocsTableCell {
  startIndex?: number;
  endIndex?: number;
  content?: DocsStructuralElement[];
}

interface DocsTableRow {
  tableCells?: DocsTableCell[];
}

interface DocsTable {
  rows?: number;
  columns?: number;
  tableRows?: DocsTableRow[];
}

interface DocsStructuralElement {
  startIndex?: number;
  endIndex?: number;
  paragraph?: DocsParagraph;
  table?: DocsTable;
}

interface DocsDocument {
  documentId: string;
  title?: string;
  body?: { content?: DocsStructuralElement[] };
  headers?: Record<string, { headerId: string; content?: DocsStructuralElement[] }>;
  footers?: Record<string, { footerId: string; content?: DocsStructuralElement[] }>;
  documentStyle?: {
    defaultHeaderId?: string;
    defaultFooterId?: string;
  };
}

function extractParagraphPlainText(p: DocsParagraph): string {
  return (p.elements || [])
    .map((el) => el.textRun?.content || '')
    .join('')
    .replace(/\r/g, '');
}

function extractSegmentMaxEndIndex(elements: DocsStructuralElement[] | undefined): number {
  if (!elements || elements.length === 0) return 0;
  let maxEnd = 0;
  for (const el of elements) {
    if (typeof el.endIndex === 'number' && el.endIndex > maxEnd) {
      maxEnd = el.endIndex;
    }
  }
  return maxEnd;
}

async function fetchGoogleDoc(accessToken: string, documentId: string): Promise<DocsDocument> {
  return workspaceJsonFetch<DocsDocument>(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`,
    accessToken,
  );
}

async function batchUpdateGoogleDoc(
  accessToken: string,
  documentId: string,
  requests: Record<string, unknown>[],
): Promise<void> {
  if (requests.length === 0) return;
  // Send in chunks of 180 requests so large manuals never exceed payload limits
  const chunkSize = 180;
  for (let i = 0; i < requests.length; i += chunkSize) {
    const chunk = requests.slice(i, i + chunkSize);
    await workspaceJsonFetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests: chunk }),
      },
    );
  }
}

function classifyParagraphRole(
  p: DocsParagraph,
  isFirstNonEmpty: boolean,
): 'TITLE' | 'H1' | 'H2' | 'H3' | 'BODY' {
  const named = p.paragraphStyle?.namedStyleType || 'NORMAL_TEXT';
  if (named === 'TITLE') return 'TITLE';
  if (named === 'HEADING_1') return 'H1';
  if (named === 'HEADING_2') return 'H2';
  if (named === 'HEADING_3' || named === 'HEADING_4' || named === 'SUBTITLE') return 'H3';

  const trimmed = extractParagraphPlainText(p).trim();
  if (!trimmed) return 'BODY';

  // Detect visually styled titles/headings in unformatted docs
  if (isFirstNonEmpty && trimmed.length <= 140 && !p.bullet) {
    return 'TITLE';
  }
  const runs = (p.elements || []).filter((e) => (e.textRun?.content || '').trim().length > 0);
  const allBold = runs.length > 0 && runs.every((e) => Boolean(e.textRun?.textStyle?.bold));
  const maxFontSize = runs.reduce(
    (max, e) => Math.max(max, e.textRun?.textStyle?.fontSize?.magnitude || 0),
    0,
  );

  if (!p.bullet && trimmed.length <= 105) {
    if (maxFontSize >= 15 || (/^(PART|SECTION|PHASE|MODULE|PACK)\s+[A-Z0-9]/i.test(trimmed) && allBold)) {
      return 'H1';
    }
    if (allBold && (trimmed === trimmed.toUpperCase() || /^\d+[\.)]\s+/.test(trimmed))) {
      return 'H2';
    }
  }
  return 'BODY';
}

export async function formatGoogleDocWithHouseStyle(
  accessToken: string,
  documentId: string,
  fallbackTitle: string,
  options: HouseStyleOptions,
): Promise<FormatFileSummary> {
  const changes: string[] = [];

  // 0. Run content repair / Doc 01 clean rebuild FIRST so typography & letterhead style the cleaned content
  if (
    options.repairContentAndPolicies ||
    options.populate2027Dates ||
    (options.rebuildCorruptedFiles && documentId === OFFICIAL_DRIVE_IDS.DOC_01)
  ) {
    const repairNotes = await repairExistingGoogleDocContent(accessToken, documentId, {
      repairContentAndPolicies: Boolean(options.repairContentAndPolicies),
      populate2027Dates: Boolean(options.populate2027Dates),
      rebuildCorruptedFiles: Boolean(options.rebuildCorruptedFiles),
      phases: options.phases,
    });
    changes.push(...repairNotes);
  }

  // 1. Fetch document (post-repair)
  let doc = await fetchGoogleDoc(accessToken, documentId);
  const rawRemoteTitle = (doc.title || '').trim();
  const cleanRemoteTitle = rawRemoteTitle.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  const docTitle =
    fallbackTitle &&
    fallbackTitle.trim().length > 3 &&
    !fallbackTitle.startsWith('Additional Google')
      ? fallbackTitle.trim()
      : cleanRemoteTitle || 'Official Competition Document';

  // Auto-repair: if a previous run inserted the old 3-line paragraph banner, delete it cleanly so we replace it with the unified 1x1 Navy letterhead table
  if (options.applyLetterheadAndHeaderFooter) {
    const initialBody = doc.body?.content || [];
    const firstParas = initialBody.filter((el) => Boolean(el.paragraph)).slice(0, 4);
    const firstParaText = firstParas[0]?.paragraph
      ? extractParagraphPlainText(firstParas[0].paragraph).toUpperCase()
      : '';
    if (firstParaText.includes('THE 5TH ANNUAL COMPUTING COMPETITION')) {
      let endIdxToDelete = firstParas[0].endIndex || 0;
      for (let i = 1; i < firstParas.length; i++) {
        const txt = extractParagraphPlainText(firstParas[i].paragraph!).trim();
        endIdxToDelete = firstParas[i].endIndex || endIdxToDelete;
        if (
          txt.toLowerCase().includes('computingcompetition@newtonschools.sch.qa') ||
          txt.toLowerCase().includes('newton international school west bay')
        ) {
          break;
        }
      }
      const startIdxToDelete = firstParas[0].startIndex || 1;
      if (endIdxToDelete > startIdxToDelete) {
        try {
          await batchUpdateGoogleDoc(accessToken, documentId, [
            {
              deleteContentRange: {
                range: { startIndex: startIdxToDelete, endIndex: endIdxToDelete },
              },
            },
          ]);
          doc = await fetchGoogleDoc(accessToken, documentId);
          changes.push('Repaired previous letterhead banner');
        } catch {
          // Safe fallback if deletion touches document end
        }
      }
    }
  }

  // 2. Pass 1: A4 Page Setup + Ensure Default Header/Footer exist + Wording Sync
  const pass1Requests: Record<string, unknown>[] = [];

  if (options.applyLetterheadAndHeaderFooter) {
    pass1Requests.push({
      updateDocumentStyle: {
        documentStyle: {
          pageSize: {
            width: { magnitude: 595.28, unit: 'PT' },
            height: { magnitude: 841.89, unit: 'PT' },
          },
          marginTop: { magnitude: 62, unit: 'PT' },
          marginBottom: { magnitude: 62, unit: 'PT' },
          marginLeft: { magnitude: 54, unit: 'PT' },
          marginRight: { magnitude: 54, unit: 'PT' },
          marginHeader: { magnitude: 24, unit: 'PT' },
          marginFooter: { magnitude: 24, unit: 'PT' },
          useFirstPageHeaderFooter: false,
        },
        fields:
          'pageSize,marginTop,marginBottom,marginLeft,marginRight,marginHeader,marginFooter,useFirstPageHeaderFooter',
      },
    });
    if (!doc.documentStyle?.defaultHeaderId) {
      pass1Requests.push({ createHeader: { type: 'DEFAULT' } });
    }
    if (!doc.documentStyle?.defaultFooterId) {
      pass1Requests.push({ createFooter: { type: 'DEFAULT' } });
    }
    changes.push('A4 portrait margins & layout');
  }

  if (options.syncInstitutionalWording) {
    for (const rep of INSTITUTIONAL_REPLACEMENTS) {
      pass1Requests.push({
        replaceAllText: {
          containsText: { text: rep.from, matchCase: false },
          replaceText: rep.to,
        },
      });
    }
    changes.push('Official E-mail & full school names synced');
  }

  if (pass1Requests.length > 0) {
    await batchUpdateGoogleDoc(accessToken, documentId, pass1Requests);
    doc = await fetchGoogleDoc(accessToken, documentId);
  }

  // 3. Pass 2: Format Institutional Header & Footer (isolated so unusual segments cannot block body styling)
  if (options.applyLetterheadAndHeaderFooter) {
    const headerId = doc.documentStyle?.defaultHeaderId;
    const footerId = doc.documentStyle?.defaultFooterId;
    const hfRequests: Record<string, unknown>[] = [];

    if (headerId) {
      const headerSeg = doc.headers?.[headerId];
      const maxEnd = extractSegmentMaxEndIndex(headerSeg?.content);
      if (maxEnd > 1) {
        hfRequests.push({
          deleteContentRange: {
            range: { segmentId: headerId, startIndex: 0, endIndex: maxEnd - 1 },
          },
        });
      }
      const headerLine1 = 'THE WITNESSES · THE 5TH ANNUAL COMPUTING COMPETITION\n';
      const headerLine2 = 'Hosted by Newton International School West Bay · The Newton Group of Schools';
      const fullHeader = headerLine1 + headerLine2;
      hfRequests.push(
        {
          insertText: {
            location: { segmentId: headerId, index: 0 },
            text: fullHeader,
          },
        },
        {
          updateTextStyle: {
            range: { segmentId: headerId, startIndex: 0, endIndex: headerLine1.length },
            textStyle: {
              weightedFontFamily: { fontFamily: HEADER_FONT, weight: 700 },
              fontSize: { magnitude: 9, unit: 'PT' },
              foregroundColor: { color: { rgbColor: RGB_NAVY } },
              bold: true,
            },
            fields: 'weightedFontFamily,fontSize,foregroundColor,bold',
          },
        },
        {
          updateTextStyle: {
            range: {
              segmentId: headerId,
              startIndex: headerLine1.length,
              endIndex: fullHeader.length,
            },
            textStyle: {
              weightedFontFamily: { fontFamily: BODY_FONT, weight: 500 },
              fontSize: { magnitude: 8, unit: 'PT' },
              foregroundColor: { color: { rgbColor: RGB_GOLD } },
              bold: false,
            },
            fields: 'weightedFontFamily,fontSize,foregroundColor,bold',
          },
        },
        {
          updateParagraphStyle: {
            range: {
              segmentId: headerId,
              startIndex: headerLine1.length,
              endIndex: fullHeader.length,
            },
            paragraphStyle: {
              spaceBelow: { magnitude: 4, unit: 'PT' },
              borderBottom: {
                color: { color: { rgbColor: RGB_GOLD_RULE } },
                width: { magnitude: 1.25, unit: 'PT' },
                padding: { magnitude: 4, unit: 'PT' },
                dashStyle: 'SOLID',
              },
            },
            fields: 'spaceBelow,borderBottom',
          },
        },
      );
    }

    if (footerId) {
      const footerSeg = doc.footers?.[footerId];
      const maxEnd = extractSegmentMaxEndIndex(footerSeg?.content);
      if (maxEnd > 1) {
        hfRequests.push({
          deleteContentRange: {
            range: { segmentId: footerId, startIndex: 0, endIndex: maxEnd - 1 },
          },
        });
      }
      const footerText =
        'The Witnesses (2026–2027) · Hosted by Newton International School West Bay · Official E-mail: computingcompetition@newtonschools.sch.qa';
      hfRequests.push(
        {
          insertText: {
            location: { segmentId: footerId, index: 0 },
            text: footerText,
          },
        },
        {
          updateTextStyle: {
            range: { segmentId: footerId, startIndex: 0, endIndex: footerText.length },
            textStyle: {
              weightedFontFamily: { fontFamily: BODY_FONT, weight: 400 },
              fontSize: { magnitude: 8, unit: 'PT' },
              foregroundColor: { color: { rgbColor: RGB_MUTED } },
              bold: false,
            },
            fields: 'weightedFontFamily,fontSize,foregroundColor,bold',
          },
        },
        {
          updateParagraphStyle: {
            range: { segmentId: footerId, startIndex: 0, endIndex: footerText.length },
            paragraphStyle: {
              alignment: 'CENTER',
              spaceAbove: { magnitude: 4, unit: 'PT' },
              borderTop: {
                color: { color: { rgbColor: RGB_GOLD_RULE } },
                width: { magnitude: 1, unit: 'PT' },
                padding: { magnitude: 4, unit: 'PT' },
                dashStyle: 'SOLID',
              },
            },
            fields: 'alignment,spaceAbove,borderTop',
          },
        },
      );
    }

    if (hfRequests.length > 0) {
      try {
        await batchUpdateGoogleDoc(accessToken, documentId, hfRequests);
        changes.push('Official header & footer applied');
      } catch {
        // If a document contains protected header/footer elements, proceed with body styling cleanly
      }
    }
  }

  // 4. Pass 3: Style All Body Paragraphs, Headings & Tables in House Style
  const bodyElementsForCheck = doc.body?.content || [];
  let existingLetterheadTableStartIndex: number | null = null;
  for (const el of bodyElementsForCheck.slice(0, 3)) {
    if (el.table && typeof el.startIndex === 'number') {
      const firstCellText = (el.table.tableRows?.[0]?.tableCells?.[0]?.content || [])
        .map((ce) => (ce.paragraph ? extractParagraphPlainText(ce.paragraph) : ''))
        .join(' ')
        .toUpperCase();
      if (firstCellText.includes('THE 5TH ANNUAL COMPUTING COMPETITION')) {
        existingLetterheadTableStartIndex = el.startIndex;
        break;
      }
    }
  }

  if (options.applyTypographyAndTables) {
    const bodyElements = doc.body?.content || [];
    const styleRequests: Record<string, unknown>[] = [];
    let seenFirstNonEmpty = false;
    let styledTables = 0;
    let styledHeadings = 0;

    for (const el of bodyElements) {
      if (
        el.paragraph &&
        typeof el.startIndex === 'number' &&
        typeof el.endIndex === 'number' &&
        el.endIndex > el.startIndex
      ) {
        const text = extractParagraphPlainText(el.paragraph);
        const trimmed = text.trim();
        const isFirst = !seenFirstNonEmpty && trimmed.length > 0;
        if (isFirst) seenFirstNonEmpty = true;

        const role = classifyParagraphRole(el.paragraph, isFirst);
        const range = { startIndex: el.startIndex, endIndex: el.endIndex };
        // Text range excludes final newline when possible for crisp text styling
        const textEnd = Math.max(el.startIndex + 1, el.endIndex - 1);
        const textRange = { startIndex: el.startIndex, endIndex: textEnd };

        if (trimmed.length === 0) {
          continue;
        }

        if (role === 'TITLE') {
          styledHeadings++;
          styleRequests.push(
            {
              updateTextStyle: {
                range: textRange,
                textStyle: {
                  weightedFontFamily: { fontFamily: HEADER_FONT, weight: 700 },
                  fontSize: { magnitude: 19, unit: 'PT' },
                  foregroundColor: { color: { rgbColor: RGB_NAVY } },
                  bold: true,
                },
                fields: 'weightedFontFamily,fontSize,foregroundColor,bold',
              },
            },
            {
              updateParagraphStyle: {
                range,
                paragraphStyle: {
                  spaceAbove: { magnitude: 10, unit: 'PT' },
                  spaceBelow: { magnitude: 8, unit: 'PT' },
                  lineSpacing: 118,
                  borderBottom: {
                    color: { color: { rgbColor: RGB_GOLD_RULE } },
                    width: { magnitude: 2, unit: 'PT' },
                    padding: { magnitude: 5, unit: 'PT' },
                    dashStyle: 'SOLID',
                  },
                },
                fields: 'spaceAbove,spaceBelow,lineSpacing,borderBottom',
              },
            },
          );
        } else if (role === 'H1') {
          styledHeadings++;
          styleRequests.push(
            {
              updateTextStyle: {
                range: textRange,
                textStyle: {
                  weightedFontFamily: { fontFamily: HEADER_FONT, weight: 700 },
                  fontSize: { magnitude: 14.5, unit: 'PT' },
                  foregroundColor: { color: { rgbColor: RGB_NAVY } },
                  bold: true,
                },
                fields: 'weightedFontFamily,fontSize,foregroundColor,bold',
              },
            },
            {
              updateParagraphStyle: {
                range,
                paragraphStyle: {
                  spaceAbove: { magnitude: 14, unit: 'PT' },
                  spaceBelow: { magnitude: 6, unit: 'PT' },
                  lineSpacing: 120,
                  keepWithNext: true,
                  borderBottom: {
                    color: { color: { rgbColor: RGB_GOLD_RULE } },
                    width: { magnitude: 1.25, unit: 'PT' },
                    padding: { magnitude: 3, unit: 'PT' },
                    dashStyle: 'SOLID',
                  },
                },
                fields: 'spaceAbove,spaceBelow,lineSpacing,keepWithNext,borderBottom',
              },
            },
          );
        } else if (role === 'H2') {
          styledHeadings++;
          styleRequests.push(
            {
              updateTextStyle: {
                range: textRange,
                textStyle: {
                  weightedFontFamily: { fontFamily: HEADER_FONT, weight: 700 },
                  fontSize: { magnitude: 12.5, unit: 'PT' },
                  foregroundColor: { color: { rgbColor: RGB_NAVY_SUBTLE } },
                  bold: true,
                },
                fields: 'weightedFontFamily,fontSize,foregroundColor,bold',
              },
            },
            {
              updateParagraphStyle: {
                range,
                paragraphStyle: {
                  spaceAbove: { magnitude: 11, unit: 'PT' },
                  spaceBelow: { magnitude: 4, unit: 'PT' },
                  lineSpacing: 122,
                  keepWithNext: true,
                },
                fields: 'spaceAbove,spaceBelow,lineSpacing,keepWithNext',
              },
            },
          );
        } else if (role === 'H3') {
          styledHeadings++;
          styleRequests.push(
            {
              updateTextStyle: {
                range: textRange,
                textStyle: {
                  weightedFontFamily: { fontFamily: BODY_FONT, weight: 700 },
                  fontSize: { magnitude: 11, unit: 'PT' },
                  foregroundColor: { color: { rgbColor: RGB_GOLD } },
                  bold: true,
                },
                fields: 'weightedFontFamily,fontSize,foregroundColor,bold',
              },
            },
            {
              updateParagraphStyle: {
                range,
                paragraphStyle: {
                  spaceAbove: { magnitude: 8, unit: 'PT' },
                  spaceBelow: { magnitude: 3, unit: 'PT' },
                  lineSpacing: 125,
                  keepWithNext: true,
                },
                fields: 'spaceAbove,spaceBelow,lineSpacing,keepWithNext',
              },
            },
          );
        } else {
          // Body prose — preserve bold/italic inline emphasis by only setting font, size & colour
          styleRequests.push(
            {
              updateTextStyle: {
                range: textRange,
                textStyle: {
                  weightedFontFamily: { fontFamily: BODY_FONT, weight: 400 },
                  fontSize: { magnitude: 10.5, unit: 'PT' },
                  foregroundColor: { color: { rgbColor: RGB_CHARCOAL } },
                },
                fields: 'weightedFontFamily,fontSize,foregroundColor',
              },
            },
            {
              updateParagraphStyle: {
                range,
                paragraphStyle: {
                  lineSpacing: 128,
                  spaceBelow: { magnitude: 5, unit: 'PT' },
                },
                fields: 'lineSpacing,spaceBelow',
              },
            },
          );
        }
      } else if (el.table && typeof el.startIndex === 'number') {
        if (
          existingLetterheadTableStartIndex !== null &&
          el.startIndex === existingLetterheadTableStartIndex
        ) {
          continue;
        }
        styledTables++;
        const tableStartIndex = el.startIndex;
        const rows = el.table.tableRows || [];
        const numCols = el.table.columns || rows[0]?.tableCells?.length || 1;

        rows.forEach((row, rowIdx) => {
          const isHeaderRow = rowIdx === 0;
          const rowBg = isHeaderRow
            ? RGB_NAVY
            : rowIdx % 2 === 1
              ? RGB_WHITE
              : RGB_CREAM;

          const borderSpec = {
            color: { color: { rgbColor: isHeaderRow ? RGB_NAVY : RGB_BORDER } },
            width: { magnitude: 0.75, unit: 'PT' },
            dashStyle: 'SOLID',
          };
          const headerBottomBorder = {
            color: { color: { rgbColor: RGB_GOLD_RULE } },
            width: { magnitude: 1.5, unit: 'PT' },
            dashStyle: 'SOLID',
          };

          styleRequests.push({
            updateTableCellStyle: {
              tableRange: {
                tableCellLocation: {
                  tableStartLocation: { index: tableStartIndex },
                  rowIndex: rowIdx,
                  columnIndex: 0,
                },
                rowSpan: 1,
                columnSpan: numCols,
              },
              tableCellStyle: {
                backgroundColor: { color: { rgbColor: rowBg } },
                borderTop: borderSpec,
                borderLeft: borderSpec,
                borderRight: borderSpec,
                borderBottom: isHeaderRow ? headerBottomBorder : borderSpec,
                paddingTop: { magnitude: isHeaderRow ? 6 : 4.5, unit: 'PT' },
                paddingBottom: { magnitude: isHeaderRow ? 6 : 4.5, unit: 'PT' },
                paddingLeft: { magnitude: 6, unit: 'PT' },
                paddingRight: { magnitude: 6, unit: 'PT' },
                contentAlignment: 'MIDDLE',
              },
              fields:
                'backgroundColor,borderTop,borderBottom,borderLeft,borderRight,paddingTop,paddingBottom,paddingLeft,paddingRight,contentAlignment',
            },
          });

          // Style text inside each table cell
          (row.tableCells || []).forEach((cell) => {
            (cell.content || []).forEach((cellEl) => {
              if (
                cellEl.paragraph &&
                typeof cellEl.startIndex === 'number' &&
                typeof cellEl.endIndex === 'number' &&
                cellEl.endIndex > cellEl.startIndex
              ) {
                const cellText = extractParagraphPlainText(cellEl.paragraph).trim();
                if (!cellText) return;
                const cellTextEnd = Math.max(cellEl.startIndex + 1, cellEl.endIndex - 1);
                styleRequests.push({
                  updateTextStyle: {
                    range: { startIndex: cellEl.startIndex, endIndex: cellTextEnd },
                    textStyle: {
                      weightedFontFamily: {
                        fontFamily: BODY_FONT,
                        weight: isHeaderRow ? 700 : 400,
                      },
                      fontSize: { magnitude: 9.5, unit: 'PT' },
                      foregroundColor: {
                        color: { rgbColor: isHeaderRow ? RGB_WHITE : RGB_CHARCOAL },
                      },
                      ...(isHeaderRow ? { bold: true } : {}),
                    },
                    fields: isHeaderRow
                      ? 'weightedFontFamily,fontSize,foregroundColor,bold'
                      : 'weightedFontFamily,fontSize,foregroundColor',
                  },
                });
              }
            });
          });
        });
      }
    }

    if (styleRequests.length > 0) {
      await batchUpdateGoogleDoc(accessToken, documentId, styleRequests);
      changes.push(
        `House style typography (${styledHeadings} headings) & ${styledTables} styled table(s)`,
      );
    }

    // 5. Pass 4: Insert ONE Unified 1x1 Deep Heritage Navy & Gold Letterhead Table at Top (Idempotent)
    if (options.applyLetterheadAndHeaderFooter && existingLetterheadTableStartIndex === null) {
      // Step 4a: Insert a 1x1 table at the very start of the document body
      await batchUpdateGoogleDoc(accessToken, documentId, [
        {
          insertTable: {
            rows: 1,
            columns: 1,
            location: { index: 1 },
          },
        },
      ]);

      // Re-fetch to obtain exact tableStartIndex and inner cell paragraph startIndex
      const updatedDoc = await fetchGoogleDoc(accessToken, documentId);
      const topTableEl = (updatedDoc.body?.content || []).find(
        (el) => Boolean(el.table) && typeof el.startIndex === 'number',
      );
      const cellParagraphEl = topTableEl?.table?.tableRows?.[0]?.tableCells?.[0]?.content?.[0];

      if (
        topTableEl &&
        typeof topTableEl.startIndex === 'number' &&
        cellParagraphEl &&
        typeof cellParagraphEl.startIndex === 'number'
      ) {
        const cellIdx = cellParagraphEl.startIndex;
        const line1 = 'THE 5TH ANNUAL COMPUTING COMPETITION · THE NEWTON GROUP OF SCHOOLS\n';
        const line2 = `${docTitle}\n`;
        const line3 =
          'Hosted by Newton International School West Bay · Official E-mail: computingcompetition@newtonschools.sch.qa';
        const fullBanner = line1 + line2 + line3;

        const idx1Start = cellIdx;
        const idx1End = idx1Start + line1.length;
        const idx2Start = idx1End;
        const idx2End = idx2Start + line2.length;
        const idx3Start = idx2End;
        const idx3End = idx3Start + line3.length;

        const navyBorder = {
          color: { color: { rgbColor: RGB_NAVY } },
          width: { magnitude: 1, unit: 'PT' },
          dashStyle: 'SOLID',
        };
        const goldBottomBorder = {
          color: { color: { rgbColor: RGB_GOLD_RULE } },
          width: { magnitude: 3, unit: 'PT' },
          dashStyle: 'SOLID',
        };

        // IMPORTANT: Style table cell & paragraphs FIRST, then apply updateTextStyle LAST
        // so White & Champagne Gold text colours are never overridden by NORMAL_TEXT defaults!
        const bannerRequests: Record<string, unknown>[] = [
          {
            updateTableCellStyle: {
              tableRange: {
                tableCellLocation: {
                  tableStartLocation: { index: topTableEl.startIndex },
                  rowIndex: 0,
                  columnIndex: 0,
                },
                rowSpan: 1,
                columnSpan: 1,
              },
              tableCellStyle: {
                backgroundColor: { color: { rgbColor: RGB_NAVY } },
                borderTop: navyBorder,
                borderLeft: navyBorder,
                borderRight: navyBorder,
                borderBottom: goldBottomBorder,
                paddingTop: { magnitude: 14, unit: 'PT' },
                paddingBottom: { magnitude: 14, unit: 'PT' },
                paddingLeft: { magnitude: 16, unit: 'PT' },
                paddingRight: { magnitude: 16, unit: 'PT' },
                contentAlignment: 'MIDDLE',
              },
              fields:
                'backgroundColor,borderTop,borderBottom,borderLeft,borderRight,paddingTop,paddingBottom,paddingLeft,paddingRight,contentAlignment',
            },
          },
          {
            insertText: {
              location: { index: cellIdx },
              text: fullBanner,
            },
          },
          {
            updateParagraphStyle: {
              range: { startIndex: idx1Start, endIndex: idx1End },
              paragraphStyle: {
                namedStyleType: 'NORMAL_TEXT',
                spaceAbove: { magnitude: 0, unit: 'PT' },
                spaceBelow: { magnitude: 3, unit: 'PT' },
                lineSpacing: 115,
              },
              fields: 'namedStyleType,spaceAbove,spaceBelow,lineSpacing',
            },
          },
          {
            updateParagraphStyle: {
              range: { startIndex: idx2Start, endIndex: idx2End },
              paragraphStyle: {
                namedStyleType: 'NORMAL_TEXT',
                spaceAbove: { magnitude: 1, unit: 'PT' },
                spaceBelow: { magnitude: 4, unit: 'PT' },
                lineSpacing: 118,
              },
              fields: 'namedStyleType,spaceAbove,spaceBelow,lineSpacing',
            },
          },
          {
            updateParagraphStyle: {
              range: { startIndex: idx3Start, endIndex: idx3End + 1 },
              paragraphStyle: {
                namedStyleType: 'NORMAL_TEXT',
                spaceAbove: { magnitude: 1, unit: 'PT' },
                spaceBelow: { magnitude: 0, unit: 'PT' },
                lineSpacing: 115,
              },
              fields: 'namedStyleType,spaceAbove,spaceBelow,lineSpacing',
            },
          },
          // Text styles strictly AFTER updateParagraphStyle for crisp bright contrast on Deep Navy
          {
            updateTextStyle: {
              range: { startIndex: idx1Start, endIndex: idx1End - 1 },
              textStyle: {
                weightedFontFamily: { fontFamily: BODY_FONT, weight: 700 },
                fontSize: { magnitude: 8.5, unit: 'PT' },
                foregroundColor: { color: { rgbColor: RGB_GOLD_LIGHT } },
                bold: true,
              },
              fields: 'weightedFontFamily,fontSize,foregroundColor,bold',
            },
          },
          {
            updateTextStyle: {
              range: { startIndex: idx2Start, endIndex: idx2End - 1 },
              textStyle: {
                weightedFontFamily: { fontFamily: HEADER_FONT, weight: 700 },
                fontSize: { magnitude: 16.5, unit: 'PT' },
                foregroundColor: { color: { rgbColor: RGB_WHITE } },
                bold: true,
              },
              fields: 'weightedFontFamily,fontSize,foregroundColor,bold',
            },
          },
          {
            updateTextStyle: {
              range: { startIndex: idx3Start, endIndex: idx3End },
              textStyle: {
                weightedFontFamily: { fontFamily: BODY_FONT, weight: 500 },
                fontSize: { magnitude: 8.5, unit: 'PT' },
                foregroundColor: { color: { rgbColor: RGB_GOLD_LIGHT } },
                bold: false,
              },
              fields: 'weightedFontFamily,fontSize,foregroundColor,bold',
            },
          },
        ];

        await batchUpdateGoogleDoc(accessToken, documentId, bannerRequests);
        changes.push('Unified Navy & Gold institutional letterhead banner applied');
      }
    }
  }

  return {
    fileId: documentId,
    kind: 'doc',
    remoteTitle: docTitle,
    changesApplied: changes.length > 0 ? changes : ['House style verified'],
  };
}

// ==================== GOOGLE SHEETS ENGINE ====================

interface SheetsSpreadsheetMeta {
  spreadsheetId: string;
  properties?: { title?: string };
  sheets?: Array<{
    properties?: {
      sheetId?: number;
      title?: string;
      gridProperties?: { rowCount?: number; columnCount?: number };
    };
    bandedRanges?: Array<{ bandedRangeId?: number }>;
  }>;
}

export async function formatGoogleSheetWithHouseStyle(
  accessToken: string,
  spreadsheetId: string,
  fallbackTitle: string,
  options: HouseStyleOptions,
): Promise<FormatFileSummary> {
  const changes: string[] = [];

  // 0. Rebuild official Sheet 06 into the clean 4-tab 2027 workbook FIRST when enabled
  if (options.rebuildCorruptedFiles && spreadsheetId === OFFICIAL_DRIVE_IDS.SHEET_06) {
    const sheetNotes = await rebuildOfficialSheet06(accessToken, spreadsheetId);
    changes.push(...sheetNotes);
  }

  // 1. Fetch spreadsheet metadata (never hardcode tab names!)
  const meta = await workspaceJsonFetch<SheetsSpreadsheetMeta>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,properties.title,sheets(properties(sheetId,title,gridProperties),bandedRanges(bandedRangeId))`,
    accessToken,
  );

  const sheetTitle = (meta.properties?.title || fallbackTitle || 'Competition Workbook').trim();
  const sheets = meta.sheets || [];
  if (sheets.length === 0) {
    return {
      fileId: spreadsheetId,
      kind: 'sheet',
      remoteTitle: sheetTitle,
      changesApplied: ['No sheets found'],
    };
  }

  // 2. Inspect first 3 rows of every tab to distinguish title banner rows vs header rows
  const previewRanges = sheets
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t))
    .map((t) => `ranges=${encodeURIComponent(`'${t.replace(/'/g, "''")}'!A1:Z3`)}`)
    .join('&');

  let valueRanges: Array<{ values?: string[][] }> = [];
  if (previewRanges) {
    try {
      const batchValues = await workspaceJsonFetch<{
        valueRanges?: Array<{ values?: string[][] }>;
      }>(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet?${previewRanges}`,
        accessToken,
      );
      valueRanges = batchValues.valueRanges || [];
    } catch {
      valueRanges = [];
    }
  }

  const requests: Record<string, unknown>[] = [];

  if (options.applyTypographyAndTables) {
    sheets.forEach((sheet, idx) => {
      const sheetId = sheet.properties?.sheetId;
      if (typeof sheetId !== 'number') return;

      const rowCount = Math.min(sheet.properties?.gridProperties?.rowCount || 100, 300);
      const colCount = Math.min(sheet.properties?.gridProperties?.columnCount || 12, 26);

      // Clear any previous banded ranges so re-running is 100% idempotent
      (sheet.bandedRanges || []).forEach((br) => {
        if (typeof br.bandedRangeId === 'number') {
          requests.push({ deleteBanding: { bandedRangeId: br.bandedRangeId } });
        }
      });

      const sampleRows = valueRanges[idx]?.values || [];
      const row0NonEmpty = (sampleRows[0] || []).filter((v) => String(v || '').trim().length > 0).length;
      const row1NonEmpty = (sampleRows[1] || []).filter((v) => String(v || '').trim().length > 0).length;
      // If row 0 has only 1 populated title cell and row 1 has >= 2 column headers, treat row 0 as title banner & row 1 as table header
      const hasTitleBanner = row0NonEmpty === 1 && row1NonEmpty >= 2;
      const headerRowIdx = hasTitleBanner ? 1 : 0;

      // Tab colour + frozen header rows
      requests.push({
        updateSheetProperties: {
          properties: {
            sheetId,
            tabColorStyle: { rgbColor: idx % 2 === 0 ? RGB_NAVY : RGB_GOLD },
            gridProperties: { frozenRowCount: headerRowIdx + 1 },
          },
          fields: 'tabColorStyle,gridProperties.frozenRowCount',
        },
      });

      // Base sheet typography & crisp alignment
      requests.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 0,
            endRowIndex: rowCount,
            startColumnIndex: 0,
            endColumnIndex: colCount,
          },
          cell: {
            userEnteredFormat: {
              textFormat: {
                fontFamily: BODY_FONT,
                fontSize: 10,
                foregroundColorStyle: { rgbColor: RGB_CHARCOAL },
              },
              verticalAlignment: 'MIDDLE',
              wrapStrategy: 'WRAP',
            },
          },
          fields:
            'userEnteredFormat(textFormat.fontFamily,textFormat.fontSize,textFormat.foregroundColorStyle,verticalAlignment,wrapStrategy)',
        },
      });

      // Subtle slate borders across grid
      requests.push({
        updateBorders: {
          range: {
            sheetId,
            startRowIndex: headerRowIdx,
            endRowIndex: Math.min(rowCount, 120),
            startColumnIndex: 0,
            endColumnIndex: colCount,
          },
          top: { style: 'SOLID', colorStyle: { rgbColor: RGB_BORDER } },
          bottom: { style: 'SOLID', colorStyle: { rgbColor: RGB_BORDER } },
          left: { style: 'SOLID', colorStyle: { rgbColor: RGB_BORDER } },
          right: { style: 'SOLID', colorStyle: { rgbColor: RGB_BORDER } },
          innerHorizontal: { style: 'SOLID', colorStyle: { rgbColor: RGB_BORDER } },
          innerVertical: { style: 'SOLID', colorStyle: { rgbColor: RGB_BORDER } },
        },
      });

      // Title banner row (if detected)
      if (hasTitleBanner) {
        requests.push(
          {
            repeatCell: {
              range: {
                sheetId,
                startRowIndex: 0,
                endRowIndex: 1,
                startColumnIndex: 0,
                endColumnIndex: colCount,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColorStyle: { rgbColor: RGB_NAVY },
                  textFormat: {
                    fontFamily: HEADER_FONT,
                    fontSize: 13,
                    bold: true,
                    foregroundColorStyle: { rgbColor: RGB_WHITE },
                  },
                  verticalAlignment: 'MIDDLE',
                },
              },
              fields:
                'userEnteredFormat(backgroundColorStyle,textFormat,verticalAlignment)',
            },
          },
          {
            updateDimensionProperties: {
              range: {
                sheetId,
                dimension: 'ROWS',
                startIndex: 0,
                endIndex: 1,
              },
              properties: { pixelSize: 38 },
              fields: 'pixelSize',
            },
          },
        );
      }

      // Column header row: Deep Heritage Navy with White Bold text & Gold bottom rule
      requests.push(
        {
          repeatCell: {
            range: {
              sheetId,
              startRowIndex: headerRowIdx,
              endRowIndex: headerRowIdx + 1,
              startColumnIndex: 0,
              endColumnIndex: colCount,
            },
            cell: {
              userEnteredFormat: {
                backgroundColorStyle: { rgbColor: hasTitleBanner ? RGB_NAVY_SUBTLE : RGB_NAVY },
                textFormat: {
                  fontFamily: BODY_FONT,
                  fontSize: 10,
                  bold: true,
                  foregroundColorStyle: { rgbColor: hasTitleBanner ? RGB_GOLD_LIGHT : RGB_WHITE },
                },
                verticalAlignment: 'MIDDLE',
                wrapStrategy: 'WRAP',
              },
            },
            fields:
              'userEnteredFormat(backgroundColorStyle,textFormat,verticalAlignment,wrapStrategy)',
          },
        },
        {
          updateBorders: {
            range: {
              sheetId,
              startRowIndex: headerRowIdx,
              endRowIndex: headerRowIdx + 1,
              startColumnIndex: 0,
              endColumnIndex: colCount,
            },
            bottom: { style: 'SOLID_MEDIUM', colorStyle: { rgbColor: RGB_GOLD_RULE } },
          },
        },
        {
          updateDimensionProperties: {
            range: {
              sheetId,
              dimension: 'ROWS',
              startIndex: headerRowIdx,
              endIndex: headerRowIdx + 1,
            },
            properties: { pixelSize: 32 },
            fields: 'pixelSize',
          },
        },
      );

      // Alternating White / Warm Heritage Cream banding for data rows
      if (rowCount > headerRowIdx + 1) {
        requests.push({
          addBanding: {
            bandedRange: {
              range: {
                sheetId,
                startRowIndex: headerRowIdx + 1,
                endRowIndex: Math.min(rowCount, 150),
                startColumnIndex: 0,
                endColumnIndex: colCount,
              },
              rowProperties: {
                firstBandColorStyle: { rgbColor: RGB_WHITE },
                secondBandColorStyle: { rgbColor: RGB_CREAM },
              },
            },
          },
        });
      }

      // Auto-size columns for crisp readability
      requests.push({
        autoResizeDimensions: {
          dimensions: {
            sheetId,
            dimension: 'COLUMNS',
            startIndex: 0,
            endIndex: colCount,
          },
        },
      });
    });

    changes.push(
      `${sheets.length} tab(s) styled in Deep Navy, Heritage Gold & Warm Cream with frozen headers`,
    );
  }

  if (options.syncInstitutionalWording) {
    for (const rep of INSTITUTIONAL_REPLACEMENTS) {
      requests.push({
        findReplace: {
          find: rep.from,
          replacement: rep.to,
          matchCase: false,
          allSheets: true,
        },
      });
    }
    changes.push('Official E-mail & full school names synced across tabs');
  }

  if (requests.length > 0) {
    await workspaceJsonFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests }),
      },
    );
  }

  return {
    fileId: spreadsheetId,
    kind: 'sheet',
    remoteTitle: sheetTitle,
    changesApplied: changes.length > 0 ? changes : ['House style verified'],
  };
}

/**
 * Formats any supported Google Docs or Google Sheets URL in The Witnesses official house style.
 */
export async function formatWorkspaceLinkWithHouseStyle(
  accessToken: string,
  url: string,
  fallbackTitle: string,
  options: HouseStyleOptions,
): Promise<FormatFileSummary> {
  const parsed = parseGoogleWorkspaceUrl(url);
  if (!parsed) {
    throw new Error(
      'Unsupported link format. Only Google Docs (docs.google.com/document/d/...) and Google Sheets (docs.google.com/spreadsheets/d/...) can be formatted automatically.',
    );
  }
  if (parsed.kind === 'doc') {
    return formatGoogleDocWithHouseStyle(accessToken, parsed.fileId, fallbackTitle, options);
  }
  return formatGoogleSheetWithHouseStyle(accessToken, parsed.fileId, fallbackTitle, options);
}
