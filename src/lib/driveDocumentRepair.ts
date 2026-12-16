/**
 * Official Google Drive Document & Workbook Repair / Sync Engine
 * Repairs and synchronises all 6 official Google Drive files for
 * "The Witnesses: The 5th Annual Computing Competition" (2026–2027)
 * hosted by Newton International School West Bay across all 10 Newton Group schools.
 */

import {
  CATEGORIES,
  DEFAULT_PHASES,
  NEWTON_SCHOOLS,
  QUESTS,
  type PhaseItem,
} from '../data/competitionData';
import { MASTER_DRIVE_FOLDER_NAME } from './googleDrive';

export const OFFICIAL_DRIVE_IDS = {
  DOC_01: '1lgtYSoeGkWVyL6w3xzQ_xBDlJK3Y5VFg0ckWd_9AJ6U',
  DOC_02: '1iXwXjm5v9QzqJ4Da121i32n64ut2TyKy0ISt3nBxOFU',
  DOC_03: '1Ovk79jLyJQGPNTF0pgJrAoOu7oCWJEyzXUWpysKUiL8',
  DOC_04: '1w7xEsk6_zD13Gm_yhjK2ED93bKKb-Go8egNODsHD7po',
  DOC_05: '1bk4XDW1tS-i4A-zidRiISnsWmbbOKrMEXWPWb2urZXY',
  SHEET_06: '1LMmsEsXDW8d_8yG0nux8mv6TqXpA0neGrRExc500S0Q',
} as const;

export interface DocumentRepairOptions {
  /** Clean broken entities (&amp;), stray markdown (|---|), 6→10 schools, AI literacy, full school names, serials */
  repairContentAndPolicies: boolean;
  /** Populate live 2027 portal schedule dates in place of [INSERT NEW DATE] */
  populate2027Dates: boolean;
  /** Rebuild corrupted multi-draft Doc 01 and outdated 2025/KS5 Sheet 06 cleanly */
  rebuildCorruptedFiles: boolean;
  /** Live schedule phases from Admin Portal (falls back to DEFAULT_PHASES) */
  phases?: PhaseItem[];
}

// ==================== SHARED WORKSPACE FETCH HELPER ====================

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
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) detail = errJson.error.message;
    } catch {
      const raw = await res.text().catch(() => '');
      if (raw) detail = raw.slice(0, 220);
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        `Permission needed (${res.status}): ${detail}. Make sure you signed in with the Google account that has Editor access and approved Google Docs & Sheets permissions.`,
      );
    }
    throw new Error(`Google Workspace API error (${res.status}): ${detail}`);
  }
  return (await res.json()) as T;
}

interface DocsParagraph {
  elements?: Array<{
    startIndex?: number;
    endIndex?: number;
    textRun?: { content?: string };
  }>;
}

interface DocsStructuralElement {
  startIndex?: number;
  endIndex?: number;
  paragraph?: DocsParagraph;
  table?: {
    rows?: number;
    columns?: number;
    tableRows?: Array<{
      tableCells?: Array<{
        startIndex?: number;
        endIndex?: number;
        content?: DocsStructuralElement[];
      }>;
    }>;
  };
}

interface DocsDocument {
  documentId: string;
  title?: string;
  body?: { content?: DocsStructuralElement[] };
}

function getParagraphText(p: DocsParagraph | undefined): string {
  if (!p?.elements) return '';
  return p.elements.map((e) => e.textRun?.content || '').join('');
}

function getCellText(
  cell: { content?: DocsStructuralElement[] } | undefined,
): string {
  if (!cell?.content) return '';
  return cell.content
    .map((el) => (el.paragraph ? getParagraphText(el.paragraph) : ''))
    .join('')
    .trim();
}

function getBodyEndIndex(doc: DocsDocument): number {
  let maxEnd = 1;
  for (const el of doc.body?.content || []) {
    if (typeof el.endIndex === 'number' && el.endIndex > maxEnd) {
      maxEnd = el.endIndex;
    }
  }
  return maxEnd;
}

async function fetchDoc(accessToken: string, documentId: string): Promise<DocsDocument> {
  return workspaceJsonFetch<DocsDocument>(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`,
    accessToken,
  );
}

async function batchUpdateDoc(
  accessToken: string,
  documentId: string,
  requests: Record<string, unknown>[],
): Promise<void> {
  if (requests.length === 0) return;
  const chunkSize = 160;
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

// ==================== SCHEDULE DATE RESOLVER ====================

interface ResolvedDates {
  p1: string;
  p2: string;
  p3: string;
  p3GraceEnd: string;
  p4: string;
  p5: string;
  p6Full: string;
  p6DateOnly: string;
  p7: string;
  p8: string;
  p9: string;
}

function resolveScheduleDates(
  phasesInput: PhaseItem[] | undefined,
  populate2027Dates: boolean,
): ResolvedDates {
  if (!populate2027Dates) {
    return {
      p1: '[INSERT NEW DATE]',
      p2: '[INSERT NEW DATE]',
      p3: '[INSERT NEW DATE]',
      p3GraceEnd: '[INSERT NEW DATE]',
      p4: '[INSERT NEW DATE]',
      p5: '[INSERT NEW DATE]',
      p6Full: '[INSERT NEW DATE] at 23:59 GMT+3',
      p6DateOnly: '[INSERT NEW DATE]',
      p7: '[INSERT NEW DATE]',
      p8: '[INSERT NEW DATE]',
      p9: '[INSERT NEW DATE]',
    };
  }
  const source = phasesInput && phasesInput.length >= 9 ? phasesInput : DEFAULT_PHASES;
  const byNum = (n: number, fallback: string) =>
    source.find((p) => p.num === n)?.date?.trim() || fallback;

  const p6Raw = byNum(6, 'Thursday, 8th April 2027 (23:59 GMT+3)');
  const p6DateOnly = p6Raw
    .replace(/\s*\(23:59\s*GMT\+3\)/i, '')
    .replace(/\s*at\s*23:59\s*GMT\+3/i, '')
    .trim();

  return {
    p1: byNum(1, 'Sunday, 10th January 2027'),
    p2: byNum(2, 'Tuesday, 12th January 2027'),
    p3: byNum(3, 'Sunday, 17th January – Thursday, 28th January 2027'),
    p3GraceEnd: 'Wednesday, 20th January 2027',
    p4: byNum(4, 'Thursday, 21st January 2027'),
    p5: byNum(5, '5th – 8th April 2027'),
    p6Full: `${p6DateOnly} at 23:59 GMT+3`,
    p6DateOnly,
    p7: byNum(7, '18th – 25th April 2027'),
    p8: byNum(8, 'Thursday, 22nd April 2027'),
    p9: byNum(9, 'Thursday, 29th April 2027 (Tentative)'),
  };
}

const TEN_SCHOOLS_CHECKLIST = NEWTON_SCHOOLS.map(
  (s) => `[ ] ${s.name} (${s.code})`,
).join('\n');

const MASTER_SUBMISSION_PATH = `${MASTER_DRIVE_FOLDER_NAME} / 04 — Student Project Submissions / [Newton School] / [Graphic Design | Presentation | Programming] / [Key Stage]`;

// ==================== DOC 01 CLEAN REBUILD ====================

interface DocBlock {
  kind: 'TITLE' | 'H1' | 'H2' | 'H3' | 'BODY' | 'BULLET' | 'TABLE';
  text?: string;
  rows?: string[][];
}

function buildCleanDoc01Blocks(options: DocumentRepairOptions): DocBlock[] {
  const d = resolveScheduleDates(options.phases, options.populate2027Dates);
  const blocks: DocBlock[] = [];

  blocks.push({
    kind: 'TITLE',
    text: 'Document 01: Master Faculty Reference Manual & Operational Handbook (Academic Year 2026–2027)',
  });

  blocks.push({
    kind: 'BODY',
    text: options.populate2027Dates
      ? `STATUS NOTICE: Senior Leadership Team (SLT) approval has been secured following formal review with Ms Seaneen Warnock (Curriculum Coordinator, Newton International School West Bay) and Mr Stuart (Principal, Newton International School West Bay). All nine (9) operational phases below reflect the official 2026–2027 Newton Group schedule coordinated by Competition Lead Mr Mohammed Omar and PR Lead Ms Layal across all 10 Newton Group schools in Qatar.`
      : `STATUS NOTICE: Senior Leadership Team (SLT) approval has been secured following formal review with Ms Seaneen Warnock (Curriculum Coordinator, Newton International School West Bay) and Mr Stuart (Principal, Newton International School West Bay). Operational dates marked [INSERT NEW DATE] will be confirmed across all nine (9) implementation phases prior to network-wide launch.`,
  });

  blocks.push({ kind: 'H1', text: 'OFFICIAL 9-PHASE IMPLEMENTATION SCHEDULE (2026–2027)' });
  blocks.push({
    kind: 'TABLE',
    rows: [
      ['Phase', 'Implementation Phase', 'Official Date / Window', 'Lead Responsibility & Key Deliverable'],
      [
        'Phase 1',
        'Pre-Launch Mobilisation',
        d.p1,
        'Mr Stuart, Mr Mohammed Omar & Ms Layal: SLT timeline ratification; QAR 10,800 Oracle ERP requisition approval; executive diplomatic letters to QNL, NMoQ & QNT; campus teaser campaign.',
      ],
      [
        'Phase 2',
        'Official Launch',
        d.p2,
        'Mr Mohammed Omar, Ms Layal & Campus Computing Leads: Network-wide launch assemblies (KS1–KS4); releasing the 6-document competition repository (Docs 01–06) and opening Witness ID registration.',
      ],
      [
        'Phase 3',
        '14-Day Research Window + 3-Day Quest Grace Period',
        `${d.p3} (3-Day Grace Period ends ${d.p3GraceEnd})`,
        'Pupils, Parents, Computing Teachers & Ms Layal: Collecting signed Consent Forms (Doc 03); issuing serialised WIT-2027 Witness ID lanyards; parent-supervised visits to QNL, NMoQ & QNT or 20-minute Virtual Curatorial Masterclasses.',
      ],
      [
        'Phase 4',
        'Faculty Development CPD Workshop',
        d.p4,
        'Mr Mohammed Omar (Newton International School West Bay): Group-wide Computing Faculty CPD covering the 100-Mark Rubric, Responsible AI Literacy verification, software-agnostic mentoring, and moderation.',
      ],
      [
        'Phase 5',
        '72-Hour Submission Countdown Drive',
        d.p5,
        'Ms Layal & Mr Mohammed Omar: Parent bulletins, classroom readiness checks using the 72-Hour Pre-Submission Checklist (Doc 05), and file-naming verification across all 10 campuses.',
      ],
      [
        'Phase 6',
        'Submission Deadline & Technical Freeze',
        `${d.p6Full} (Strict Cut-off)`,
        `Mr Mohammed Omar & Campus Computing Teachers: Hard cut-off at 23:59 GMT+3 via Student Hub, Master Google Drive (${MASTER_SUBMISSION_PATH}), or computingcompetition@newtonschools.sch.qa.`,
      ],
      [
        'Phase 7',
        '7-Day Internal Adjudication Period',
        d.p7,
        'Mr Mohammed Omar & Internal Newton Group Computing Teachers: Cross-campus internal adjudication using the 100-Mark Rubric and Sheet 06 to select 1st, 2nd & 3rd place finalists across Categories 1–9 (27 podium awards).',
      ],
      [
        'Phase 8',
        'Technical Staging & Dress Rehearsal',
        d.p8,
        'Newton International Academy Lusail Host Team, Mr Mohammed Omar & Ms Layal: AV, lighting, finalist showcase reel testing, floral/hospitality staging, and rehearsals at Newton International Academy Lusail Auditorium.',
      ],
      [
        'Phase 9',
        'Grand Finale Gala & Awards Ceremony',
        d.p9,
        'All Principals, VIP Guests (QNL, NMoQ, QNT), Mr Mohammed Omar & Ms Layal: Showcase of winning projects and presentation of QAR 10,800 in Fnac Qatar Gift Vouchers, Engraved Crystal Shields & Official Certificates.',
      ],
    ],
  });

  // SECTION 1
  blocks.push({
    kind: 'H1',
    text: "SECTION 1: GOVERNANCE, FOUNDERS' DEDICATION, 9 NEWTON VALUES & 10 PARTICIPATING SCHOOLS",
  });

  blocks.push({ kind: 'H2', text: '1.1 Governance & Leadership Directory' });
  blocks.push({
    kind: 'TABLE',
    rows: [
      ['Governance Role', 'Designated Lead & School Affiliation', 'Core Mandate & Key Responsibilities'],
      [
        'Competition Lead & Architect',
        'Mr Mohammed Omar — Key Stage 2 Computing Teacher, Newton International School West Bay (omarm.wb@newtonschools.sch.qa | +974 66986658)',
        'Overall academic and operational leadership; authoring the 54 Quests and 6-document master repository (Docs 01–06); leading Phase 4 Faculty CPD; administering the Student Hub, Master Google Drive vault, internal adjudication, Oracle ERP prize requisition, and Grand Finale production.',
      ],
      [
        'Public Relations & Communications Lead',
        'Ms Layal — Communications & Public Relations Director, The Newton Group of Schools',
        'Group-wide promotions, weekly research updates, Phase 5 72-Hour Countdown Drive, VIP coordination with QNL, NMoQ & QNT, and Grand Finale media coverage.',
      ],
      [
        'Executive Diplomatic Signatory',
        'Mr Stuart — Principal, Newton International School West Bay',
        'Official signatory for executive outreach letters to Qatar National Library (QNL), National Museum of Qatar (NMoQ), and Qatar National Theatre (QNT), and co-signatory for official certificates.',
      ],
      [
        'Tripartite Curriculum Review & Oversight',
        'Ms Seaneen Warnock — Curriculum Coordinator, Newton International School West Bay',
        'Curricular, cultural, and educational review prior to SLT ratification; co-signatory for Official Certificates of Achievement and Professional Appreciation.',
      ],
      [
        'Grand Finale Host Venue Team',
        'Newton International Academy Lusail — Auditorium Leadership, Facilities & AV Teams',
        'Hosting Phase 8 Technical Staging and the Phase 9 Grand Finale Gala at Newton International Academy Lusail Auditorium, including audio-visual production, hospitality, and guest security.',
      ],
      [
        'Official E-mail & Submission Hub',
        'computingcompetition@newtonschools.sch.qa',
        'Central official e-mail for competition enquiries, faculty coordination, Witness ID verification, and backup submissions alongside the Student Hub and Master Google Drive folder.',
      ],
    ],
  });

  blocks.push({ kind: 'H2', text: "1.2 Institutional Ethos & Founders' Tribute" });
  blocks.push({
    kind: 'BODY',
    text: 'Every element of the 5th Annual Computing Competition embodies the shared vision of The Newton Group of Schools: "An international community of learners striving for excellence and celebrating success." This landmark 5th edition pays respectful tribute to our visionary Founders (Founded 2006):',
  });
  blocks.push({
    kind: 'BULLET',
    text: 'The Late Dr. Jabr Al Noaimi (May Allah have mercy upon him) — PhD in Physics | Co-Founder & Former Chairman.',
  });
  blocks.push({
    kind: 'BULLET',
    text: "Mrs. Afaf Al Ma'adeed — Master's Degree in Physics | Co-Founder & Chief Executive Officer (CEO).",
  });
  blocks.push({
    kind: 'BODY',
    text: '"We established our first school in order to actualise the transformative power of education. We adopt the British Curriculum with dedication and creativity to give every child their best chance to live and flourish as well-rounded free human beings." — The Founders\' Message.',
  });

  blocks.push({ kind: 'H2', text: '1.3 Participating Newton Group Schools (All 10 Campuses in Qatar)' });
  blocks.push({
    kind: 'TABLE',
    rows: [
      ['#', 'Official Code', 'Full School Name', 'Competition Role'],
      ...NEWTON_SCHOOLS.map((s, idx) => [
        String(idx + 1),
        s.code,
        s.name,
        s.role === 'lead'
          ? 'Lead Organising School'
          : s.role === 'gala'
            ? 'Grand Finale Gala Host Venue'
            : 'Participating Newton Group School',
      ]),
    ],
  });

  blocks.push({ kind: 'H2', text: '1.4 Alignment with the 9 Newton Values & Tripartite Compliance' });
  blocks.push({
    kind: 'BULLET',
    text: 'Respect, Responsibility & Honesty: Upholding Islamic values (Al-Adab), Qatari heritage etiquette, safe digital citizenship, and honest citation of every research source.',
  });
  blocks.push({
    kind: 'BULLET',
    text: 'Integrity & Responsible AI Literacy: Pupils lead, understand, and refine their own work. Ethical AI tools may be used as a learning and creative assistant when transparently declared in the 15-Mark Reflection Logbook (Doc 04); unedited AI copy-paste and plagiarism are prohibited.',
  });
  blocks.push({
    kind: 'BULLET',
    text: 'Perseverance, Empathy, Excellence, Cooperation & Global Citizenship: Building computational resilience, collaborative skills (solo or teams up to 3), inclusive design, and pride in Qatar National Vision 2030.',
  });
  blocks.push({
    kind: 'BODY',
    text: 'Tripartite Compliance Summary (Reviewed with Ms Seaneen Warnock): (1) National Curriculum for Computing in England (KS1–KS4) progression across Graphic Design, Presentations, and Programming; (2) Ministry of Education and Higher Education (MoEHE), Islamic values, and Qatar National Vision 2030 cultural governance; and (3) 100% Software-Agnostic Equity so no family is ever required to purchase paid software.',
  });

  // SECTION 2
  blocks.push({
    kind: 'H1',
    text: 'SECTION 2: THE THREE CULTURAL WITNESSES & MASTER LIST OF ALL 54 QUESTS (KS1–KS4)',
  });
  blocks.push({
    kind: 'TABLE',
    rows: [
      ['Witness', 'Partner Institution & Location', 'Symbolic Title', 'Heritage & Computational Focus'],
      [
        'Witness 1',
        'Qatar National Library (QNL) — Education City, Doha',
        '"The Guardian of Knowledge"',
        'Rare Arabic and Islamic manuscripts, historic maps, conservation science, automated book-sorting robotics, and the Qatar Digital Library.',
      ],
      [
        'Witness 2',
        'National Museum of Qatar (NMoQ) — Museum Park Street, Doha',
        '"The Keeper of Ancestry"',
        'Jean Nouvel desert rose architecture, Qatar geology, Bedouin craftsmanship, pearling dhow voyages, oral heritage archives, and artefact curation.',
      ],
      [
        'Witness 3',
        'Qatar National Theatre (QNT) — Al Rumaila / Doha Corniche',
        '"The Voice of the People"',
        'Qatari playwriting, oral folklore, traditional attire (Thobe, Bisht, Bukhnoq), stagecraft blueprints, lighting/sound cue control, and box-office logistics.',
      ],
    ],
  });

  blocks.push({ kind: 'H2', text: '2.2 Master Catalogue of All 9 Categories & 54 Official Quests' });
  for (const cat of CATEGORIES) {
    const catQuests = QUESTS.filter((q) => q.catNum === cat.num);
    const spec =
      cat.name === 'Graphic Design'
        ? '1-page A4 (210 mm × 297 mm) high-resolution PDF/PNG + Workbook (Doc 04)'
        : cat.name === 'Presentation'
          ? '5–10 minute multimedia/analytical presentation (.PPTX/.PDF/.MP4) + Workbook (Doc 04)'
          : 'Executable source code/link + mandatory 2–3 minute screen-recorded walkthrough video (.MP4) + Workbook (Doc 04)';
    blocks.push({
      kind: 'H3',
      text: `Category ${cat.num}: ${cat.ks} (${cat.years}) — ${cat.name} | Deliverable: ${spec}`,
    });
    for (const q of catQuests) {
      blocks.push({
        kind: 'BULLET',
        text: `${q.id} — "${q.title}" (${q.witness}): ${q.brief}`,
      });
    }
  }

  // SECTION 3
  blocks.push({
    kind: 'H1',
    text: "SECTION 3: OUTREACH, 'WITNESS ID' LANYARDS, SAFEGUARDING, RESPONSIBLE AI & SUBMISSION PATHWAYS",
  });
  blocks.push({ kind: 'H2', text: "3.1 Executive Diplomatic Outreach & 'Witness ID' Protocol" });
  blocks.push({
    kind: 'BULLET',
    text: 'Executive Outreach Letters (Signed Exclusively by Mr Stuart): Formal letters issued to Qatar National Library (NISWB/EXEC/2027/QNL-01), National Museum of Qatar (NISWB/EXEC/2027/NMoQ-02), and Qatar National Theatre (NISWB/EXEC/2027/QNT-03); verbatim texts are provided in Doc 05.',
  });
  blocks.push({
    kind: 'BULLET',
    text: `'Witness ID' Accreditation Lanyard: Issued strictly after the campus Computing Teacher receives the signed Parental Consent Form (Doc 03). Printed on CR80 (54.0 mm × 85.6 mm) matte PVC in maroon and gold with a 2.5 kg safety breakaway clasp, displaying pupil name, full school name, class, serialised ID (WIT-2027-XXXX), Research Window (${d.p3}), QR verification code, and emergency parent contacts.`,
  });
  blocks.push({
    kind: 'BULLET',
    text: 'Zero-Flash Field Etiquette & Optional Virtual Track: Visits are 100% parent-supervised outside school hours (zero in loco parentis school liability). Camera flash, tripods, and photographing other patrons are strictly prohibited. Families unable to visit in person (or KS1 pupils) face zero penalty and may use the 20-minute Virtual Curatorial Masterclasses and digital archives.',
  });

  blocks.push({
    kind: 'H2',
    text: '3.2 Solo / Small Teams, Responsible AI Literacy & Master Submission Workflow',
  });
  blocks.push({
    kind: 'BULLET',
    text: 'Solo or Small Teams (Up to 3 Pupils): Pupils may enter individually or collaborate in a small team of up to 3 pupils within the same Key Stage using the Student Hub workspace, Kanban board, and team chat. Each pupil may enter only one Quest.',
  });
  blocks.push({
    kind: 'BULLET',
    text: 'Responsible AI Literacy Policy: Mastering AI ethically is an important 21st-century computing skill. Pupils may use AI tools (such as ChatGPT, Gemini, or Copilot) as a learning and creative assistant for brainstorming, debugging, or refining ideas—provided the pupil leads and understands every part of their final submission and transparently declares every AI tool and its purpose in the 15-Mark Reflection Logbook (Doc 04). Unedited raw AI copy-paste or uncredited copying is not accepted.',
  });
  blocks.push({
    kind: 'BULLET',
    text: 'Visible Attribution & Isolated Faculty Storage: Pupil full legal names, classes, and full Newton school names remain visible on all project portfolios for internal cross-campus adjudication inside restricted Newton Group cloud folders.',
  });
  blocks.push({
    kind: 'BULLET',
    text: `Official Submission Pathway (Before ${d.p6Full}): Submit via the Student Hub upload tool—which routes directly into Master Google Drive folder "${MASTER_SUBMISSION_PATH}"—or via your campus Computing Teacher / Official E-mail (computingcompetition@newtonschools.sch.qa). Mandatory file naming format: KeyStage_Category_SchoolAbbreviation_Class_PupilFullName (e.g., KS2_Cat5_NISWB_5A_AishaSiddiqui.sb3).`,
  });

  // SECTION 4
  blocks.push({ kind: 'H1', text: 'SECTION 4: 100-MARK ADJUDICATION RUBRIC & MASTERY TIERS' });
  blocks.push({
    kind: 'TABLE',
    rows: [
      ['Assessment Domain', 'Weight', 'Core Performance Indicators & Judging Criteria'],
      [
        '1. Technical Mastery & Computational Logic',
        '35 Marks',
        'Graphic Design (Cats 1 & 3): A4 precision, layer craft, typography, and artwork finish. Presentations (Cats 2, 4, 6 & 8): 5–10 min pacing, media integration, and clarity. Programming (Cats 5, 7 & 9): Clean algorithms/data structures/databases, stability, and 2–3 min walkthrough video.',
      ],
      [
        '2. Cultural Heritage & Field Research Depth',
        '25 Marks',
        'Historical accuracy for QNL, NMoQ, or QNT; evidence of field observations or Virtual Masterclass notes in Part A of Doc 04; alignment with MoEHE, Islamic values (Al-Adab), and Qatar National Vision 2030.',
      ],
      [
        '3. Design, Creativity & User Experience (UX)',
        '25 Marks',
        'Visual hierarchy, colour harmony, contrast, accessibility, intuitive navigation, and audience engagement.',
      ],
      [
        '4. Integrity, Originality, Logbook & Responsible AI Disclosure',
        '15 Marks',
        'Part B Differentiated Reflection Logbook (8 Marks: KS1 tick-boxes/sentences vs KS2–KS4 iterative build & 3-bug log) + Part C Mandatory Bibliography & Transparent AI Assistance Disclosure (7 Marks).',
      ],
      ['TOTAL ADJUDICATION SCORE', '100 Marks', 'Automated SUM, Mastery Tier & Category Rank calculated in Workbook Doc 06.'],
    ],
  });

  blocks.push({ kind: 'H2', text: '4.2 Mastery Classification Tiers' });
  blocks.push({
    kind: 'TABLE',
    rows: [
      ['Mastery Tier', 'Score Band', 'Academic Descriptor & Recognition Benchmark'],
      [
        'Exemplary',
        '90 – 100 Marks',
        'Outstanding computational thinking, refined design, thorough documentation, and authentic cultural research. Primary contender for 1st, 2nd, or 3rd place podium awards.',
      ],
      [
        'Proficient',
        '75 – 89 Marks',
        'High-quality submission showing solid technical execution, clear presentation, and strong research with minor refinements needed.',
      ],
      [
        'Developing',
        '60 – 74 Marks',
        'Satisfactory entry meeting core Quest requirements but needing deeper technical rigour or more detailed documentation.',
      ],
      [
        'Emerging',
        'Below 60 Marks',
        'Early-stage effort missing required deliverables, incomplete Reflection Logbook, or limited research depth.',
      ],
    ],
  });

  // SECTION 5
  blocks.push({
    kind: 'H1',
    text: 'SECTION 5: STATUTORY PRIZE PURSE (QAR 10,800) & HOST SCHOOL TASK DIVISION',
  });
  blocks.push({
    kind: 'BODY',
    text: 'Requisitioned via the Oracle ERP system managed by Newton International School West Bay, the statutory prize purse of QAR 10,800 is awarded as 27 Fnac Qatar Educational Gift Vouchers across Categories 1–9:',
  });
  blocks.push({
    kind: 'TABLE',
    rows: [
      ['Podium Tier', 'Categories Covered', 'Voucher per Winner', 'Total Allocation', 'Share', 'Accompanying Recognition'],
      [
        '1st Place',
        'All 9 Categories (Cats 1–9)',
        'QAR 600',
        '9 × QAR 600 = QAR 5,400',
        '50.0%',
        'Engraved Crystal Shield + Official Certificate of Achievement',
      ],
      [
        '2nd Place',
        'All 9 Categories (Cats 1–9)',
        'QAR 400',
        '9 × QAR 400 = QAR 3,600',
        '33.3%',
        'Engraved Crystal Shield + Official Certificate of Achievement',
      ],
      [
        '3rd Place',
        'All 9 Categories (Cats 1–9)',
        'QAR 200',
        '9 × QAR 200 = QAR 1,800',
        '16.7%',
        'Engraved Crystal Shield + Official Certificate of Achievement',
      ],
      [
        'TOTAL STATUTORY PURSE',
        '9 Categories (27 Podium Awards)',
        '—',
        'QAR 10,800',
        '100.0%',
        'Plus Crystal Shields for Faculty Judges, Certificates of Participation for all verified pupils & Professional Appreciation for mentoring teachers.',
      ],
    ],
  });

  blocks.push({
    kind: 'H2',
    text: '5.2 Operational Task Division (7 Tasks for Newton International School West Bay vs 4 Tasks for Newton International Academy Lusail)',
  });
  blocks.push({
    kind: 'TABLE',
    rows: [
      ['Host Campus Authority', 'Assigned Task', 'Operational Scope'],
      [
        'Newton International School West Bay (7 Lead Tasks)',
        '1. Partner Outreach',
        'Issue Mr Stuart diplomatic letters to QNL, NMoQ & QNT; coordinate site rules and 20-minute Curatorial Masterclasses.',
      ],
      [
        'Newton International School West Bay',
        '2. 6-Document Suite & Witness IDs',
        'Maintain Docs 01–06; print, serialise (WIT-2027-XXXX), and distribute Witness ID lanyards upon signed Doc 03 receipt.',
      ],
      [
        'Newton International School West Bay',
        '3. Faculty CPD & Mentoring',
        `Deliver Phase 4 Computing Faculty CPD (${d.p4}) led by Mr Mohammed Omar and support all 10 campuses.`,
      ],
      [
        'Newton International School West Bay',
        '4. Portal & Master Drive Vault',
        `Administer the Student Hub, Master Google Drive (${MASTER_DRIVE_FOLDER_NAME}), and computingcompetition@newtonschools.sch.qa.`,
      ],
      [
        'Newton International School West Bay',
        '5. Cross-Campus Adjudication',
        `Coordinate internal Newton Group judges and cross-campus moderation using Doc 06 during Phase 7 (${d.p7}).`,
      ],
      [
        'Newton International School West Bay',
        '6. Oracle ERP & Awards',
        'Process QAR 10,800 Fnac Qatar Voucher requisition, engrave Crystal Shields, and print all three certificate tiers.',
      ],
      [
        'Newton International School West Bay',
        '7. Gala Show Direction',
        'Produce finalist showcase reels, presentation slide deck, and run sheets alongside Newton International Academy Lusail AV staff.',
      ],
      [
        'Newton International Academy Lusail (4 Gala Venue Tasks)',
        '1. Auditorium Reservation',
        `Prepare Newton International Academy Lusail Auditorium and green rooms for Phase 8 (${d.p8}) and Phase 9 (${d.p9}).`,
      ],
      [
        'Newton International Academy Lusail',
        '2. Audio-Visual & Lighting',
        'Configure stage lighting, wireless microphones, projection screens, and sound checks for live finalist presentations.',
      ],
      [
        'Newton International Academy Lusail',
        '3. Hospitality & Cultural Decor',
        'Arrange Qatari heritage stage decor, foyer exhibition boards, floral displays, and VIP refreshments.',
      ],
      [
        'Newton International Academy Lusail',
        '4. Parking, Security & VIP Welcome',
        'Coordinate campus access, parent parking, and VIP protocol for guests from QNL, NMoQ, QNT, and Newton Group SLT.',
      ],
    ],
  });

  // SECTION 6
  blocks.push({ kind: 'H1', text: 'SECTION 6: 8-STEP TEACHER INSTRUCTION & MENTORING GUIDE' });
  const steps8 = [
    `Step 1 — Launch Assemblies (${d.p2}): Introduce "The Witnesses" across KS1–KS4 and share Student Guide (Doc 02), Consent Form (Doc 03), Workbook (Doc 04), and Parent Pack (Doc 05).`,
    `Step 2 — Quest Selection & 3-Day Grace Period (${d.p3}; Grace Period ends ${d.p3GraceEnd}): Help pupils register solo or in teams (up to 3) and confirm their Witness and Quest.`,
    'Step 3 — Consent & Witness ID Issuance: Collect signed Doc 03 forms, log serial numbers (WIT-2027-XXXX) in Sheet 06, and issue breakaway lanyards prior to venue visits.',
    `Step 4 — Field Etiquette & Virtual Masterclasses (${d.p3}): Reinforce parent supervision, zero-flash photography, and screen the 20-minute Virtual Curatorial Masterclasses in class.`,
    `Step 5 — Faculty CPD Workshop (${d.p4}): Attend Mr Mohammed Omar's network-wide CPD covering the 100-Mark Rubric, Responsible AI Literacy checks, and moderation.`,
    'Step 6 — Project Mentoring & Workbook Coaching: Guide iterative builds, verify 3-bug debugging logs (KS2–KS4) or KS1 tick-boxes, and review transparent Bibliography/AI disclosures in Doc 04.',
    `Step 7 — 72-Hour Check & On-Time Upload (${d.p5} → ${d.p6Full}): Apply Doc 05 checklist, confirm file naming, and verify upload into the campus/category/Key Stage folder before 23:59 GMT+3.`,
    `Step 8 — Internal Adjudication & Grand Finale (${d.p7} → ${d.p9}): Complete 100-mark scoring in Sheet 06 (without marking own-campus entries where possible) and prepare finalists for Newton International Academy Lusail Auditorium.`,
  ];
  for (const s of steps8) {
    blocks.push({ kind: 'BULLET', text: s });
  }

  // SECTION 7
  blocks.push({ kind: 'H1', text: 'SECTION 7: FREQUENTLY ASKED QUESTIONS (14 OPERATIONAL FAQS)' });
  const faqs: Array<[string, string]> = [
    [
      'Q1: Are pupils permitted to enter solo or in small teams?',
      'Yes. Pupils may compete individually or collaborate in a small team of up to 3 pupils within the same Key Stage using the Student Hub workspace, Kanban board, and team chat.',
    ],
    [
      'Q2: Which pupils are eligible, and how are the 9 Categories structured?',
      'All pupils across all 10 Newton Group schools in Qatar from Key Stage 1 (Years 1–2) to Key Stage 4 (Years 10–11) are eligible strictly within their enrolled Key Stage (KS1: Cats 1–2; KS2: Cats 3–5; KS3: Cats 6–7; KS4: Cats 8–9; 54 Quests total).',
    ],
    [
      'Q3: Are physical visits to QNL, NMoQ, and QNT mandatory?',
      'No. Visits are optional (especially for KS1) and 100% parent-supervised outside school hours with zero school transport or in loco parentis liability. Pupils using the 20-minute Virtual Curatorial Masterclasses and digital archives face zero penalty.',
    ],
    [
      'Q4: How is a Witness ID lanyard issued, and what if one is lost?',
      'Campus Computing Teachers issue a serialised WIT-2027-XXXX lanyard once signed Doc 03 is returned. If lost, Newton International School West Bay voids the original serial and prints a replacement with an -R suffix.',
    ],
    [
      'Q5: Can a pupil switch their chosen Quest after signing up?',
      `Yes — during the 3-Day Quest Selection Grace Period (ending ${d.p3GraceEnd}), pupils may notify their Computing Teacher to switch Quests within their Key Stage.`,
    ],
    [
      'Q6: What does the 100% Software-Agnostic Policy mean?',
      'Pupils never need paid licences. Free or school-provided tools (Canva, Inkscape, Photopea, PowerPoint, Google Slides, Scratch 3.0, MakeCode, Python, HTML/CSS/JS, C#, SQL) are all equally accepted.',
    ],
    [
      'Q7: What are the required deliverables for each discipline?',
      'Graphic Design (Cats 1 & 3): A4 high-res PDF/PNG. Presentations (Cats 2, 4, 6 & 8): 5–10 min deck/video (.PPTX/.PDF/.MP4). Programming (Cats 5, 7 & 9): Executable source code/link + mandatory 2–3 min walkthrough video (.MP4). Every entry must include Doc 04.',
    ],
    [
      'Q8: Why is a 2–3 minute walkthrough video mandatory for Programming categories?',
      'It ensures judges can observe the live application running cleanly across environments and hear pupils explain their own logic and design decisions.',
    ],
    [
      'Q9: Why must pupil and full school names remain visible on entries?',
      'Internal Newton Group adjudication requires visible identification to verify Key Stage eligibility, Witness ID serials, and campus representation inside isolated judge-only cloud folders.',
    ],
    [
      'Q10: What is the competition policy on AI tools (ChatGPT, Gemini, Copilot, etc.)?',
      'We follow a Responsible AI Literacy Policy: pupils may use ethical AI tools as a learning and creative assistant (brainstorming, debugging, or refining ideas) provided the pupil leads and understands their final work and transparently logs every AI tool and its purpose in the 15-Mark Reflection Logbook (Doc 04). Unedited raw AI copy-paste is not accepted.',
    ],
    [
      'Q11: How is the 15-Mark Reflection Logbook & Bibliography evaluated?',
      'Doc 04 carries 15 Marks: Part A Field/Virtual Notes (evidenced in Research), Part B Differentiated Reflection Logbook (8 Marks: KS1 tick-boxes vs KS2–KS4 engineering & 3-bug log), and Part C Bibliography & AI Disclosure Table (7 Marks).',
    ],
    [
      'Q12: Where are completed projects uploaded, and what is the file naming convention?',
      `Upload through the Student Hub into Master Google Drive folder "${MASTER_SUBMISSION_PATH}" (or via campus Computing Teacher / computingcompetition@newtonschools.sch.qa) before ${d.p6Full}. Format: KeyStage_Category_SchoolAbbreviation_Class_PupilFullName.`,
    ],
    [
      'Q13: How is the QAR 10,800 statutory prize purse distributed?',
      'Across all 9 Categories (27 Fnac Qatar Gift Vouchers): 1st Place: 9 × QAR 600 = QAR 5,400; 2nd Place: 9 × QAR 400 = QAR 3,600; 3rd Place: 9 × QAR 200 = QAR 1,800, accompanied by Engraved Crystal Shields and Official Certificates.',
    ],
    [
      'Q14: Who should teachers or parents contact for operational support?',
      'Contact Competition Lead Mr Mohammed Omar (Newton International School West Bay) via computingcompetition@newtonschools.sch.qa or omarm.wb@newtonschools.sch.qa (+974 66986658), or PR Lead Ms Layal for media and VIP guest coordination.',
    ],
  ];
  for (const [q, a] of faqs) {
    blocks.push({ kind: 'H3', text: q });
    blocks.push({ kind: 'BODY', text: a });
  }

  return blocks;
}

export async function rebuildOfficialDoc01(
  accessToken: string,
  documentId: string,
  options: DocumentRepairOptions,
): Promise<string[]> {
  const blocks = buildCleanDoc01Blocks(options);

  // Step 1: Fetch doc & wipe existing body cleanly
  const initialDoc = await fetchDoc(accessToken, documentId);
  const maxEnd = getBodyEndIndex(initialDoc);
  if (maxEnd > 2) {
    await batchUpdateDoc(accessToken, documentId, [
      {
        deleteContentRange: {
          range: { startIndex: 1, endIndex: maxEnd - 1 },
        },
      },
    ]);
  }

  // Step 2: Assemble full plain text with [[TABLE:k]] markers + exact style ranges
  let fullText = '';
  const styleRanges: Array<{
    start: number;
    end: number;
    namedStyle?: 'TITLE' | 'HEADING_1' | 'HEADING_2' | 'HEADING_3' | 'NORMAL_TEXT';
    isBullet?: boolean;
  }> = [];
  const tablesData: string[][][] = [];

  for (const b of blocks) {
    const start = 1 + fullText.length;
    if (b.kind === 'TABLE' && b.rows) {
      const idx = tablesData.length;
      tablesData.push(b.rows);
      const marker = `[[TABLE:${idx}]]\n`;
      fullText += marker;
      styleRanges.push({
        start,
        end: start + marker.length,
        namedStyle: 'NORMAL_TEXT',
      });
    } else {
      const line = `${b.text || ''}\n`;
      fullText += line;
      const namedStyle =
        b.kind === 'TITLE'
          ? 'TITLE'
          : b.kind === 'H1'
            ? 'HEADING_1'
            : b.kind === 'H2'
              ? 'HEADING_2'
              : b.kind === 'H3'
                ? 'HEADING_3'
                : 'NORMAL_TEXT';
      styleRanges.push({
        start,
        end: start + line.length,
        namedStyle,
        isBullet: b.kind === 'BULLET',
      });
    }
  }

  const insertAndStyleRequests: Record<string, unknown>[] = [
    {
      insertText: {
        location: { index: 1 },
        text: fullText,
      },
    },
  ];

  for (const r of styleRanges) {
    if (r.namedStyle && r.namedStyle !== 'NORMAL_TEXT') {
      insertAndStyleRequests.push({
        updateParagraphStyle: {
          range: { startIndex: r.start, endIndex: r.end },
          paragraphStyle: { namedStyleType: r.namedStyle },
          fields: 'namedStyleType',
        },
      });
    }
    if (r.isBullet) {
      insertAndStyleRequests.push({
        createParagraphBullets: {
          range: { startIndex: r.start, endIndex: r.end },
          bulletPreset: 'BULLET_DISC_CIRCLE_SQUARE',
        },
      });
    }
  }

  await batchUpdateDoc(accessToken, documentId, insertAndStyleRequests);

  // Step 3: Replace every [[TABLE:k]] marker in REVERSE index order with a real Google Docs table
  const docWithMarkers = await fetchDoc(accessToken, documentId);
  const markerPlacements: Array<{
    tableIdx: number;
    startIndex: number;
    endIndex: number;
  }> = [];

  for (const el of docWithMarkers.body?.content || []) {
    if (
      el.paragraph &&
      typeof el.startIndex === 'number' &&
      typeof el.endIndex === 'number'
    ) {
      const txt = getParagraphText(el.paragraph).trim();
      const match = txt.match(/^\[\[TABLE:(\d+)\]\]$/);
      if (match) {
        markerPlacements.push({
          tableIdx: Number(match[1]),
          startIndex: el.startIndex,
          endIndex: el.endIndex,
        });
      }
    }
  }

  // Reverse order so earlier indices never shift!
  markerPlacements.sort((a, b) => b.startIndex - a.startIndex);
  const tableCreateReqs: Record<string, unknown>[] = [];
  for (const mp of markerPlacements) {
    const rows = tablesData[mp.tableIdx];
    if (!rows || rows.length === 0) continue;
    const numCols = rows[0].length;
    // Remove marker text (keep paragraph newline if at end of doc, or delete whole range)
    const deleteEnd = Math.max(mp.startIndex, mp.endIndex - 1);
    if (deleteEnd > mp.startIndex) {
      tableCreateReqs.push({
        deleteContentRange: {
          range: { startIndex: mp.startIndex, endIndex: deleteEnd },
        },
      });
    }
    tableCreateReqs.push({
      insertTable: {
        rows: rows.length,
        columns: numCols,
        location: { index: mp.startIndex },
      },
    });
  }
  await batchUpdateDoc(accessToken, documentId, tableCreateReqs);

  // Step 4: Populate all table cells in REVERSE index order in one batch!
  const docWithTables = await fetchDoc(accessToken, documentId);
  const bodyTables = (docWithTables.body?.content || []).filter((el) => Boolean(el.table));
  const cellInserts: Array<{ index: number; text: string }> = [];

  bodyTables.forEach((tEl, tIdx) => {
    const rowsData = tablesData[tIdx];
    if (!rowsData || !tEl.table?.tableRows) return;
    tEl.table.tableRows.forEach((tr, rIdx) => {
      const rowValues = rowsData[rIdx];
      if (!rowValues || !tr.tableCells) return;
      tr.tableCells.forEach((cell, cIdx) => {
        const val = rowValues[cIdx] ?? '';
        const cellStart = cell.content?.[0]?.startIndex;
        if (val && typeof cellStart === 'number') {
          cellInserts.push({ index: cellStart, text: val });
        }
      });
    });
  });

  cellInserts.sort((a, b) => b.index - a.index);
  await batchUpdateDoc(
    accessToken,
    documentId,
    cellInserts.map((ci) => ({
      insertText: {
        location: { index: ci.index },
        text: ci.text,
      },
    })),
  );

  return [
    'Rebuilt Doc 01 cleanly (removed all 7 duplicate tables & collided drafts)',
    'Synced all 10 Newton Group schools, 54 quests, QAR 10,800 purse & Responsible AI Literacy policy',
    options.populate2027Dates
      ? 'Populated confirmed Jan–Apr 2027 schedule dates'
      : 'Preserved [INSERT NEW DATE] schedule placeholders',
  ];
}

// ==================== DOCS 02–05 SURGICAL CONTENT & POLICY REPAIR ====================

const CLEAN_TITLES_BY_RAW: Array<{ from: string; to: string }> = [
  {
    from: '01_Master_Faculty_Reference_Manual_and_Operational_Handbook',
    to: '01 — Master Faculty Reference Manual & Operational Handbook',
  },
  {
    from: '02_Step_by_Step_54_Quest_Student_Guide_KS1_to_KS4',
    to: '02 — Step-by-Step 54-Quest Student Guide (KS1–KS4)',
  },
  {
    from: '03_Competition_Entry_Parental_Consent_and_Witness_ID_Form',
    to: '03 — Competition Entry, Parental Consent & Witness ID Form',
  },
  {
    from: '04_Pupil_Field_Guide_Reflection_Logbook_and_Bibliography_Workbook',
    to: '04 — Pupil Field Guide, Reflection Logbook & Bibliography Workbook',
  },
  {
    from: '05_Parent_Information_Pack_72h_Checklist_Diplomatic_Letters_and_Certificates',
    to: '05 — Parent Information Pack, 72h Checklist, Letters & Certificates',
  },
];

function buildUniversalDocReplacements(
  options: DocumentRepairOptions,
): Array<{ from: string; to: string; matchCase?: boolean }> {
  const d = resolveScheduleDates(options.phases, options.populate2027Dates);
  const reps: Array<{ from: string; to: string; matchCase?: boolean }> = [];

  // 1. Clean raw underscore filenames inside letterhead banners
  for (const t of CLEAN_TITLES_BY_RAW) {
    reps.push({ from: t.from, to: t.to, matchCase: false });
  }

  // 2. HTML entities & stray markdown artefacts
  reps.push(
    { from: '&amp;', to: '&', matchCase: false },
    { from: '|---|---|Official Competition Email:', to: 'Official E-mail:', matchCase: false },
    { from: '|---|---|', to: '', matchCase: false },
    { from: 'Official Competition Email:', to: 'Official E-mail:', matchCase: false },
    { from: 'Official Submission Email:', to: 'Official E-mail:', matchCase: false },
    { from: 'Official Competition Office:', to: 'Official E-mail:', matchCase: false },
    { from: 'Official Office:', to: 'Official E-mail:', matchCase: false },
    { from: 'Official Email:', to: 'Official E-mail:', matchCase: false },
  );

  // 3. Expand 6-school checklists in Docs 03 & 04 to ALL 10 Newton Group schools
  reps.push(
    {
      from: '[ ] NIS West Bay (NISWB)      [ ] NIA Lusail (NIAL)      [ ] NIS Lagoon (NISL)[ ] NBS Al Waab (NBSAB)      [ ] NBS Barwa City (NBSBC)      [ ] NIA Smash (NIASM)',
      to: TEN_SCHOOLS_CHECKLIST,
      matchCase: false,
    },
    {
      from: '[ ] NIS West Bay (NISWB)      [ ] NIA Lusail (NIAL)      [ ] NIS Lagoon (NISL)\n[ ] NBS Al Waab (NBSAB)      [ ] NBS Barwa City (NBSBC)      [ ] NIA Smash (NIASM)',
      to: TEN_SCHOOLS_CHECKLIST,
      matchCase: false,
    },
    {
      from: '[ ] NIS West Bay (NISWB)   [ ] NIA Lusail (NIAL)   [ ] NIS Lagoon (NISL)   [ ] NBS Al Waab (NBSAB)   [ ] NBS Barwa City (NBSBC)   [ ] NIA Smash (NIASM)',
      to: TEN_SCHOOLS_CHECKLIST,
      matchCase: false,
    },
    { from: '(NBSBC)', to: '(NBAB)', matchCase: false },
    { from: 'NBSBC', to: 'NBAB', matchCase: true },
  );

  // 4. Update Responsible AI Literacy Policy & Solo/Small Team (up to 3) wording across Docs 02–05
  reps.push(
    // Doc 02
    {
      from: '2. Strict Ban on Generative AI & Plagiarism:',
      to: '2. Student Authorship, Teamwork & Responsible AI Literacy Policy:',
      matchCase: false,
    },
    {
      from: 'Every poster, slide, and line/block of code must be 100% your own original work. Using generative AI (such as ChatGPT, Copilot, or AI image generators) to write code, generate artwork, or write slides is strictly forbidden and leads to immediate disqualification.',
      to: 'Every poster, slide, and line/block of code must be led, understood, and refined by you (working solo or in a small team of up to 3 pupils within your Key Stage). Ethical AI tools (such as ChatGPT, Gemini, or Copilot) may be used as a learning and creative assistant for brainstorming, debugging, or refining ideas—provided you transparently declare every AI tool and how you used it in your 15-Mark Reflection Logbook (Doc 04). Unedited raw AI copy-paste or uncredited copying is not accepted.',
      matchCase: false,
    },
    // Doc 03
    {
      from: "4. Genuine Pupil Work & Originality Standards: I confirm that my child's submission—including all artwork, presentations, code, the Part B Differentiated Reflection Logbook, and the Part C Mandatory Bibliography (worth 15 Marks of the 100-Mark Rubric)—will be entirely their own work. Please note that generative AI tools (such as AI-written code, AI graphics, or AI-generated slides) and copied content are strictly prohibited. Projects using uncredited third-party materials, copied templates, or adult assistance will be respectfully withdrawn from the competition.",
      to: '4. Student Authorship & Responsible AI Literacy: I confirm that my child (working solo or in a small team of up to 3 pupils) will lead, understand, and refine their own project—including all artwork, presentations, code, the Part B Differentiated Reflection Logbook, and the Part C Mandatory Bibliography (worth 15 Marks of the 100-Mark Rubric). Ethical AI tools may be used as a learning and creative assistant (brainstorming, debugging, or drafting), provided every AI tool and its purpose are transparently declared in the 15-Mark Reflection Logbook. Unedited raw AI copy-paste, plagiarism, or adult-authored work is not accepted.',
      matchCase: false,
    },
    // Doc 04
    {
      from: '[ ] I did not use AI to make my picture or slides.',
      to: '[ ] If I used any helper or AI tool with my parent/teacher, I wrote it down honestly in my Bibliography.',
      matchCase: false,
    },
    {
      from: '(Compulsory for All Key Stages — Strict Plagiarism & Generative AI Ban)',
      to: '(Compulsory for All Key Stages — Academic Integrity & Responsible AI Transparency)',
      matchCase: false,
    },
    {
      from: '100% Original Student Work & Strict AI Ban: Every graphic design, presentation slide, and line or block of code must be created by the pupil. Using generative AI tools to write code, create artwork, or write presentation text is strictly prohibited and will lead to disqualification.',
      to: 'Student Authorship & Responsible AI Literacy: Every graphic design, presentation slide, and line or block of code must be led, understood, and refined by the pupil (solo or small team of up to 3 pupils). Ethical AI tools may be used as a learning and creative assistant (brainstorming, debugging, or refining ideas), provided every AI tool and how it helped is transparently logged in the Bibliography & AI Disclosure table below. Unedited raw AI copy-paste or plagiarism is not accepted.',
      matchCase: false,
    },
    {
      from: 'I confirm that this project and workbook are my own work, that I did not use generative AI to create my entry, and that I have listed all my research sources and assets honestly in the Bibliography table above.',
      to: 'I confirm that I led and understand this project and workbook, that any ethical AI learning assistance used is transparently declared, and that I have listed all my research sources and assets honestly in the Bibliography table above.',
      matchCase: false,
    },
    // Doc 05
    {
      from: "Strict Ban on Generative AI & Plagiarism (15-Mark Workbook): Every project must be 100% the child's own work. Using generative AI to write code, generate artwork, or author slides is strictly banned. Every entry must include the completed Pupil Field Guide, Reflection Logbook & Bibliography Workbook (Doc 04), which carries 15 Marks of the 100-Mark Assessment Rubric (Cultural Heritage 25, Technical Execution 35, UX & Design 25, Academic Integrity 15).",
      to: 'Student Authorship & Responsible AI Literacy (15-Mark Workbook): Pupils may enter solo or in small teams of up to 3 pupils and must lead and understand their own project. Ethical AI tools may be used as a learning and creative assistant (brainstorming, debugging, or refining ideas) when transparently declared in the Pupil Field Guide, Reflection Logbook & Bibliography Workbook (Doc 04), which carries 15 Marks of the 100-Mark Assessment Rubric (Cultural Heritage 25, Technical Execution 35, UX & Design 25, Academic Integrity 15). Unedited raw AI copy-paste or plagiarism is not accepted.',
      matchCase: false,
    },
    {
      from: '5. Strict AI & Plagiarism Audit',
      to: '5. Originality & Responsible AI Disclosure Audit',
      matchCase: false,
    },
    {
      from: 'Confirmed 100% original student work with zero generative AI code, AI artwork, or uncredited copy-pasted text.',
      to: 'Confirmed student-led work with all sources and any ethical AI learning/debugging assistance transparently documented in Doc 04 (zero unedited AI copy-paste or plagiarism).',
      matchCase: false,
    },
  );

  // 5. Serial prefixes, diplomatic reference year & Student Hub / Master Drive upload pathway
  reps.push(
    { from: 'NW-WIT-2026-', to: 'WIT-2027-', matchCase: false },
    { from: 'NISWB/EXEC/2026/', to: 'NISWB/EXEC/2027/', matchCase: false },
    { from: '5-document master repository', to: '6-document master repository', matchCase: false },
    { from: 'all 5 main documents', to: 'all 6 official competition documents', matchCase: false },
    { from: 'all 5 handbook documents', to: 'all 6 official competition documents', matchCase: false },
    {
      from: 'Submit your completed files to your campus Computing Teacher or email them to computingcompetition@newtonschools.sch.qa',
      to: `Upload your completed files via the Student Hub into "${MASTER_SUBMISSION_PATH}" (or submit via your campus Computing Teacher / computingcompetition@newtonschools.sch.qa)`,
      matchCase: false,
    },
    {
      from: 'Complete package submitted to the campus Computing Teacher or emailed to computingcompetition@newtonschools.sch.qa',
      to: `Complete package uploaded via the Student Hub into "${MASTER_SUBMISSION_PATH}" (or submitted via your campus Computing Teacher / computingcompetition@newtonschools.sch.qa)`,
      matchCase: false,
    },
  );

  // 6. Full Newton Group school names (never shortened in prose)
  reps.push(
    { from: 'Newton International School (NIS) West Bay', to: 'Newton International School West Bay', matchCase: false },
    { from: 'Newton International Academy (NIA) Lusail', to: 'Newton International Academy Lusail', matchCase: false },
    { from: 'NIA Lusail Auditorium', to: 'Newton International Academy Lusail Auditorium', matchCase: false },
    { from: 'NIA-LUSAIL', to: 'Newton International Academy Lusail', matchCase: false },
    { from: 'NIS-WESTBAY', to: 'Newton International School West Bay', matchCase: false },
    { from: 'NIS West Bay', to: 'Newton International School West Bay', matchCase: false },
    { from: 'NIA Lusail', to: 'Newton International Academy Lusail', matchCase: false },
    { from: 'NIS Lagoon', to: 'Newton International School Lagoon', matchCase: false },
    { from: 'NIS D-Ring', to: 'Newton International School D-Ring', matchCase: false },
    { from: 'NBA Al Waab', to: 'Newton British School Al Waab', matchCase: false },
    { from: 'NBS Al Waab', to: 'Newton British School Al Waab', matchCase: false },
    { from: 'NBA Barwa City', to: 'Newton British Academy Barwa City', matchCase: false },
    { from: 'NBS Barwa City', to: 'Newton British Academy Barwa City', matchCase: false },
    { from: 'NIA Smash', to: 'Newton International Academy Smash', matchCase: false },
  );

  // 7. Contextual 2027 Schedule Date Population (when toggled ON)
  if (options.populate2027Dates) {
    reps.push(
      {
        from: '(Note: Official approval has been secured; updated dates are marked with literal [INSERT NEW DATE] placeholders to be confirmed by your Computing Teacher)',
        to: '(Official 2026–2027 Competition Schedule — Confirmed by Newton International School West Bay)',
        matchCase: false,
      },
      {
        from: '(Note: Following recent official approval, confirmed dates will be populated in the [INSERT NEW DATE] fields below)',
        to: '(Official 2026–2027 Competition Schedule — Confirmed by Newton International School West Bay)',
        matchCase: false,
      },
      {
        from: 'Official Schedule Window (Action Required: Insert Confirmed Dates)',
        to: 'Official 2026–2027 Schedule Window',
        matchCase: false,
      },
      {
        from: 'Official Schedule Window (Please fill in confirmed dates)',
        to: 'Official 2026–2027 Schedule Window',
        matchCase: false,
      },
      {
        from: '[INSERT NEW DATE] (Grace Period ends [INSERT NEW DATE])',
        to: `${d.p3} (3-Day Grace Period ends ${d.p3GraceEnd})`,
        matchCase: false,
      },
      {
        from: '[INSERT NEW DATE] (3-Day Grace Period ends [INSERT NEW DATE])',
        to: `${d.p3} (3-Day Grace Period ends ${d.p3GraceEnd})`,
        matchCase: false,
      },
      {
        from: '"[INSERT NEW DATE]" prior to "[INSERT NEW DATE]" at 23:59 GMT+3',
        to: `${d.p5} prior to ${d.p6Full}`,
        matchCase: false,
      },
      {
        from: '[INSERT NEW DATE] at 23:59 GMT+3',
        to: d.p6Full,
        matchCase: false,
      },
      {
        from: '23:59 GMT+3 on [INSERT NEW DATE]',
        to: `23:59 GMT+3 on ${d.p6DateOnly}`,
        matchCase: false,
      },
      {
        from: 'Submission Freeze on [INSERT NEW DATE]',
        to: `Submission Freeze on ${d.p6DateOnly}`,
        matchCase: false,
      },
      {
        from: '14-Day Research Window ([INSERT NEW DATE])',
        to: `14-Day Research Window (${d.p3})`,
        matchCase: false,
      },
      {
        from: 'Research Window ([INSERT NEW DATE])',
        to: `Research Window (${d.p3})`,
        matchCase: false,
      },
      {
        from: '14-Day Research Window scheduled for [INSERT NEW DATE]',
        to: `14-Day Research Window scheduled for ${d.p3}`,
        matchCase: false,
      },
      {
        from: 'Research Window taking place on [INSERT NEW DATE]',
        to: `Research Window taking place ${d.p3}`,
        matchCase: false,
      },
      {
        from: 'outside school hours ([INSERT NEW DATE])',
        to: `outside school hours (${d.p3})`,
        matchCase: false,
      },
      {
        from: 'supervision of parents ([INSERT NEW DATE])',
        to: `supervision of parents (${d.p3})`,
        matchCase: false,
      },
      {
        from: 'VALID RESEARCH WINDOW: [INSERT NEW DATE]',
        to: `VALID RESEARCH WINDOW: ${d.p3}`,
        matchCase: false,
      },
      {
        from: 'Newton International Academy Lusail Auditorium on [INSERT NEW DATE]',
        to: `Newton International Academy Lusail Auditorium on ${d.p9}`,
        matchCase: false,
      },
      {
        from: 'Newton International Academy Lusail Auditorium ([INSERT NEW DATE])',
        to: `Newton International Academy Lusail Auditorium (${d.p9})`,
        matchCase: false,
      },
      {
        from: 'Reference: NISWB/EXEC/2027/QNL-01 | Date: [INSERT NEW DATE]',
        to: `Reference: NISWB/EXEC/2027/QNL-01 | Date: ${d.p1}`,
        matchCase: false,
      },
      {
        from: 'Reference: NISWB/EXEC/2027/NMoQ-02 | Date: [INSERT NEW DATE]',
        to: `Reference: NISWB/EXEC/2027/NMoQ-02 | Date: ${d.p1}`,
        matchCase: false,
      },
      {
        from: 'Reference: NISWB/EXEC/2027/QNT-03 | Date: [INSERT NEW DATE]',
        to: `Reference: NISWB/EXEC/2027/QNT-03 | Date: ${d.p1}`,
        matchCase: false,
      },
      {
        from: 'Academic Year 2026–2027 • Date: [INSERT NEW DATE]',
        to: `Academic Year 2026–2027 • Date: ${d.p9}`,
        matchCase: false,
      },
      {
        from: 'Date accessed ([INSERT NEW DATE])',
        to: 'Date accessed (DD/MM/2027)',
        matchCase: false,
      },
      {
        from: 'Date Received: [INSERT NEW DATE]',
        to: 'Date Received: ____ / ____ / 2027',
        matchCase: false,
      },
      {
        from: 'Signature: _____________________    Date: [INSERT NEW DATE]',
        to: 'Signature: _____________________    Date: ____ / ____ / 2027',
        matchCase: false,
      },
      {
        from: 'Date: [INSERT NEW DATE]      Time:',
        to: 'Date: ____ / ____ / 2027      Time:',
        matchCase: false,
      },
      {
        from: 'Date: [INSERT NEW DATE]  (Must be submitted before 23:59 GMT+3)',
        to: 'Date: ____ / ____ / 2027  (Must be submitted before 23:59 GMT+3)',
        matchCase: false,
      },
    );
  }

  return reps;
}

function matchDateForRowContext(rowText: string, d: ResolvedDates): string | null {
  const lower = rowText.toLowerCase();
  if (lower.includes('phase 1') || lower.includes('pre-launch')) return d.p1;
  if (lower.includes('phase 2') || lower.includes('official launch')) return d.p2;
  if (lower.includes('phase 3') || lower.includes('research window')) {
    return `${d.p3} (3-Day Grace Period ends ${d.p3GraceEnd})`;
  }
  if (lower.includes('phase 4') || lower.includes('faculty') || lower.includes('cpd')) return d.p4;
  if (lower.includes('phase 5') || lower.includes('72-hour') || lower.includes('countdown')) {
    return d.p5;
  }
  if (lower.includes('phase 6') || lower.includes('submission deadline')) return d.p6Full;
  if (lower.includes('phase 7') || lower.includes('adjudication')) return d.p7;
  if (lower.includes('phase 8') || lower.includes('technical staging')) return d.p8;
  if (lower.includes('phase 9') || lower.includes('grand finale') || lower.includes('gala')) {
    return d.p9;
  }
  // Fill-in-the-blank bibliography rows in Doc 04
  if (lower.includes('primary fieldwork') || /^\d+\b/.test(lower.trim())) {
    return '____ / ____ / 2027';
  }
  return null;
}

export async function repairExistingGoogleDocContent(
  accessToken: string,
  documentId: string,
  options: DocumentRepairOptions,
): Promise<string[]> {
  const notes: string[] = [];

  // Special case: Doc 01 has severe multi-draft duplication — rebuild cleanly when enabled
  if (documentId === OFFICIAL_DRIVE_IDS.DOC_01 && options.rebuildCorruptedFiles) {
    return rebuildOfficialDoc01(accessToken, documentId, options);
  }

  if (!options.repairContentAndPolicies && !options.populate2027Dates) {
    return notes;
  }

  // Pass 1: Exact replaceAllText pass
  const replacements = buildUniversalDocReplacements(options);
  const replaceRequests: Record<string, unknown>[] = replacements.map((r) => ({
    replaceAllText: {
      containsText: { text: r.from, matchCase: Boolean(r.matchCase) },
      replaceText: r.to,
    },
  }));
  await batchUpdateDoc(accessToken, documentId, replaceRequests);
  notes.push(
    'Repaired entities (&amp;), stray markdown, 10-school lists, full school names, WIT-2027 serials & Responsible AI Literacy policy',
  );

  // Pass 2: Table-cell & standalone paragraph [INSERT NEW DATE] precision pass
  if (options.populate2027Dates) {
    const d = resolveScheduleDates(options.phases, true);
    const doc = await fetchDoc(accessToken, documentId);
    const precisionEdits: Array<{ start: number; end: number; replacement: string }> = [];

    for (const el of doc.body?.content || []) {
      // Check tables for rows where a cell still contains [INSERT NEW DATE]
      if (el.table?.tableRows) {
        for (const row of el.table.tableRows) {
          const cells = row.tableCells || [];
          const rowCombined = cells.map((c) => getCellText(c)).join(' | ');
          if (!rowCombined.includes('[INSERT NEW DATE]')) continue;
          const inferred = matchDateForRowContext(rowCombined, d);
          if (!inferred) continue;

          for (const cell of cells) {
            for (const cEl of cell.content || []) {
              if (
                cEl.paragraph &&
                typeof cEl.startIndex === 'number' &&
                typeof cEl.endIndex === 'number'
              ) {
                const pText = getParagraphText(cEl.paragraph);
                const idx = pText.indexOf('[INSERT NEW DATE]');
                if (idx !== -1) {
                  precisionEdits.push({
                    start: cEl.startIndex + idx,
                    end: cEl.startIndex + idx + '[INSERT NEW DATE]'.length,
                    replacement: inferred,
                  });
                }
              }
            }
          }
        }
      }

      // Check standalone paragraphs (e.g., Welcome Letter "Date: [INSERT NEW DATE]" or Certificate "Date: [INSERT NEW DATE]")
      if (
        el.paragraph &&
        typeof el.startIndex === 'number' &&
        typeof el.endIndex === 'number'
      ) {
        const pText = getParagraphText(el.paragraph);
        const idx = pText.indexOf('[INSERT NEW DATE]');
        if (idx !== -1) {
          const trimmed = pText.trim();
          let replacement = d.p2;
          if (trimmed === 'Date: [INSERT NEW DATE]') {
            // Earlier in Doc 05 (Welcome Letter) use Launch Date; near end (Certificates) use Gala Date
            replacement = el.startIndex > 15000 ? d.p9 : d.p2;
          } else if (trimmed.toLowerCase().includes('gala')) {
            replacement = d.p9;
          } else if (trimmed.toLowerCase().includes('deadline') || trimmed.includes('23:59')) {
            replacement = d.p6DateOnly;
          } else if (trimmed.toLowerCase().includes('research')) {
            replacement = d.p3;
          }
          precisionEdits.push({
            start: el.startIndex + idx,
            end: el.startIndex + idx + '[INSERT NEW DATE]'.length,
            replacement,
          });
        }
      }
    }

    if (precisionEdits.length > 0) {
      precisionEdits.sort((a, b) => b.start - a.start);
      const reqs: Record<string, unknown>[] = [];
      for (const ed of precisionEdits) {
        reqs.push(
          {
            deleteContentRange: {
              range: { startIndex: ed.start, endIndex: ed.end },
            },
          },
          {
            insertText: {
              location: { index: ed.start },
              text: ed.replacement,
            },
          },
        );
      }
      await batchUpdateDoc(accessToken, documentId, reqs);
    }
    notes.push('Populated confirmed Jan–Apr 2027 dates across milestone tables & prose');
  }

  return notes;
}

// ==================== SHEET 06 CLEAN 2027 WORKBOOK REBUILD ====================

interface SheetsMetaResponse {
  spreadsheetId: string;
  properties?: { title?: string };
  sheets?: Array<{
    properties?: {
      sheetId?: number;
      title?: string;
    };
  }>;
}

const SHEET_TABS = {
  ADJUDICATION: 'Adjudication 2027',
  REGISTRY: 'Witness ID Registry',
  PRIZES: 'Prize Purse (QAR 10,800)',
  REFERENCE: 'Reference (Schools & Quests)',
} as const;

export async function rebuildOfficialSheet06(
  accessToken: string,
  spreadsheetId: string,
): Promise<string[]> {
  // 1. Fetch existing tabs
  const meta = await workspaceJsonFetch<SheetsMetaResponse>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,properties.title,sheets(properties(sheetId,title))`,
    accessToken,
  );
  const oldSheets = meta.sheets || [];

  // 2. Rename old tabs safely, add the 4 official 2027 tabs, then delete old tabs in one atomic batch
  const structuralRequests: Record<string, unknown>[] = [];
  oldSheets.forEach((s, i) => {
    if (typeof s.properties?.sheetId === 'number') {
      structuralRequests.push({
        updateSheetProperties: {
          properties: {
            sheetId: s.properties.sheetId,
            title: `__legacy_tab_${i}_${Date.now().toString().slice(-4)}`,
          },
          fields: 'title',
        },
      });
    }
  });

  structuralRequests.push(
    {
      addSheet: {
        properties: {
          title: SHEET_TABS.ADJUDICATION,
          index: 0,
          gridProperties: { rowCount: 120, columnCount: 15 },
        },
      },
    },
    {
      addSheet: {
        properties: {
          title: SHEET_TABS.REGISTRY,
          index: 1,
          gridProperties: { rowCount: 120, columnCount: 13 },
        },
      },
    },
    {
      addSheet: {
        properties: {
          title: SHEET_TABS.PRIZES,
          index: 2,
          gridProperties: { rowCount: 45, columnCount: 10 },
        },
      },
    },
    {
      addSheet: {
        properties: {
          title: SHEET_TABS.REFERENCE,
          index: 3,
          gridProperties: { rowCount: 85, columnCount: 7 },
        },
      },
    },
  );

  oldSheets.forEach((s) => {
    if (typeof s.properties?.sheetId === 'number') {
      structuralRequests.push({
        deleteSheet: { sheetId: s.properties.sheetId },
      });
    }
  });

  await workspaceJsonFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: structuralRequests }),
    },
  );

  // Re-fetch new sheetIds for data validation & formatting
  const freshMeta = await workspaceJsonFetch<SheetsMetaResponse>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets(properties(sheetId,title))`,
    accessToken,
  );
  const sheetIdByTitle = new Map<string, number>();
  for (const s of freshMeta.sheets || []) {
    if (s.properties?.title && typeof s.properties.sheetId === 'number') {
      sheetIdByTitle.set(s.properties.title, s.properties.sheetId);
    }
  }

  // 3. Build Tab 1: Adjudication 2027 (100-Mark Formula Engine, Strictly KS1–KS4, Cats 1–9, All 10 Schools)
  const adjudicationRows: (string | number)[][] = [
    ['THE WITNESSES 2027 — 100-MARK ADJUDICATION WORKBOOK (CATEGORIES 1–9 · KS1–KS4 · ALL 10 NEWTON GROUP SCHOOLS)'],
    [
      'Witness ID Serial',
      'Pupil / Team Name',
      'Newton Group School',
      'Key Stage',
      'Category (1–9)',
      'Category Track',
      'Quest Code',
      'Cultural Heritage & Research (Max 25)',
      'Technical Mastery & Logic (Max 35)',
      'UX & Visual Design (Max 25)',
      'Integrity, Logbook & AI Disclosure (Max 15)',
      'Total Score (100)',
      'Mastery Tier',
      'Category Podium Rank',
      'Judge Name & Moderation Notes',
    ],
  ];

  // 10 accurate calibration sample rows spanning Categories 1–9 and all 10 Newton Group schools
  const calibrationSeeds: Array<{
    serial: string;
    name: string;
    school: string;
    ks: string;
    cat: number;
    track: string;
    quest: string;
    h: number;
    t: number;
    u: number;
    i: number;
    note: string;
  }> = [
    {
      serial: 'WIT-2027-0001',
      name: '[SAMPLE] Layan Al-Thani',
      school: NEWTON_SCHOOLS[0].name,
      ks: 'KS1',
      cat: 1,
      track: 'Graphic Design',
      quest: 'C1-QNL1',
      h: 24,
      t: 33,
      u: 23,
      i: 14,
      note: '[SAMPLE CALIBRATION] Clear QNL geometric seal & completed KS1 tick-box logbook',
    },
    {
      serial: 'WIT-2027-0002',
      name: '[SAMPLE] Yusuf Al-Mansoori',
      school: NEWTON_SCHOOLS[1].name,
      ks: 'KS1',
      cat: 2,
      track: 'Presentation',
      quest: 'C2-NMoQ1',
      h: 22,
      t: 30,
      u: 22,
      i: 13,
      note: '[SAMPLE CALIBRATION] Expressive voiceover on Qatari pearl diving heritage',
    },
    {
      serial: 'WIT-2027-0003',
      name: '[SAMPLE] Reem Al-Sulaiti',
      school: NEWTON_SCHOOLS[2].name,
      ks: 'KS2',
      cat: 3,
      track: 'Graphic Design',
      quest: 'C3-QNL1',
      h: 23,
      t: 32,
      u: 24,
      i: 14,
      note: '[SAMPLE CALIBRATION] High-res A4 manuscript conservation infographic',
    },
    {
      serial: 'WIT-2027-0004',
      name: '[SAMPLE] Hamad Al-Kubaisi',
      school: NEWTON_SCHOOLS[3].name,
      ks: 'KS2',
      cat: 4,
      track: 'Presentation',
      quest: 'C4-NMoQ2',
      h: 21,
      t: 29,
      u: 21,
      i: 13,
      note: '[SAMPLE CALIBRATION] Narrated dhow voyage with strong bibliography citations',
    },
    {
      serial: 'WIT-2027-0005',
      name: '[SAMPLE] Aisha Siddiqui',
      school: NEWTON_SCHOOLS[4].name,
      ks: 'KS2',
      cat: 5,
      track: 'Programming',
      quest: 'C5-QNT1',
      h: 24,
      t: 34,
      u: 23,
      i: 14,
      note: '[SAMPLE CALIBRATION] Scratch 3.0 stage cue controller + 2.5 min walkthrough video',
    },
    {
      serial: 'WIT-2027-0006',
      name: '[SAMPLE] Tariq Al-Mahmoud',
      school: NEWTON_SCHOOLS[5].name,
      ks: 'KS3',
      cat: 6,
      track: 'Presentation',
      quest: 'C6-QNL2',
      h: 23,
      t: 31,
      u: 22,
      i: 13,
      note: '[SAMPLE CALIBRATION] Analytical study of Qatar Digital Library Arabic OCR',
    },
    {
      serial: 'WIT-2027-0007',
      name: '[SAMPLE] Zainab Al-Hajri',
      school: NEWTON_SCHOOLS[6].name,
      ks: 'KS3',
      cat: 7,
      track: 'Programming',
      quest: 'C7-NMoQ1',
      h: 24,
      t: 33,
      u: 23,
      i: 14,
      note: '[SAMPLE CALIBRATION] Interactive NMoQ gallery guide + transparent AI debugging log',
    },
    {
      serial: 'WIT-2027-0008',
      name: '[SAMPLE] Omar Al-Marri',
      school: NEWTON_SCHOOLS[7].name,
      ks: 'KS4',
      cat: 8,
      track: 'Presentation',
      quest: 'C8-QNT1',
      h: 24,
      t: 32,
      u: 23,
      i: 14,
      note: '[SAMPLE CALIBRATION] Executive hybrid-broadcast strategy for Qatar National Theatre',
    },
    {
      serial: 'WIT-2027-0009',
      name: '[SAMPLE] Maryam Al-Kuwari',
      school: NEWTON_SCHOOLS[8].name,
      ks: 'KS4',
      cat: 9,
      track: 'Programming',
      quest: 'C9-QNL1',
      h: 25,
      t: 34,
      u: 24,
      i: 15,
      note: '[SAMPLE CALIBRATION] SQLite manuscript portal + crisp technical walkthrough video',
    },
    {
      serial: 'WIT-2027-0010',
      name: '[SAMPLE] Khalid Al-Attiyah',
      school: NEWTON_SCHOOLS[9].name,
      ks: 'KS4',
      cat: 9,
      track: 'Programming',
      quest: 'C9-NMoQ2',
      h: 23,
      t: 31,
      u: 22,
      i: 13,
      note: '[SAMPLE CALIBRATION] Relational artefact provenance CRUD app with 3-bug log',
    },
  ];

  // Rows 3..12 = calibration samples; Rows 13..102 = 90 ready-to-score formula rows
  for (let i = 0; i < 100; i++) {
    const r = i + 3;
    const totalFormula = `=IF(COUNTA(H${r}:K${r})=0,"",SUM(H${r}:K${r}))`;
    const tierFormula = `=IF(L${r}="","",IF(L${r}>=90,"Exemplary (90–100)",IF(L${r}>=75,"Proficient (75–89)",IF(L${r}>=60,"Developing (60–74)","Emerging (<60)"))))`;
    const rankFormula = `=IF(L${r}="","",COUNTIFS($E$3:$E$102,E${r},$L$3:$L$102,">"&L${r})+1)`;

    const seed = calibrationSeeds[i];
    if (seed) {
      adjudicationRows.push([
        seed.serial,
        seed.name,
        seed.school,
        seed.ks,
        seed.cat,
        seed.track,
        seed.quest,
        seed.h,
        seed.t,
        seed.u,
        seed.i,
        totalFormula,
        tierFormula,
        rankFormula,
        seed.note,
      ]);
    } else {
      adjudicationRows.push([
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        totalFormula,
        tierFormula,
        rankFormula,
        '',
      ]);
    }
  }

  // Row 103 blank + Rows 104–111 Live Summary Metrics
  adjudicationRows.push([]);
  adjudicationRows.push(['ADJUDICATION SUMMARY METRICS (LIVE FORMULAS)', '', '', '']);
  adjudicationRows.push(['Mastery Tier / Metric', 'Score Threshold', 'Entry Count / Value', 'Notes']);
  adjudicationRows.push(['Exemplary', '90 – 100 Marks', '=COUNTIF(M3:M102,"Exemplary*")', 'Primary podium contenders']);
  adjudicationRows.push(['Proficient', '75 – 89 Marks', '=COUNTIF(M3:M102,"Proficient*")', 'High-quality submissions']);
  adjudicationRows.push(['Developing', '60 – 74 Marks', '=COUNTIF(M3:M102,"Developing*")', 'Meets core Quest criteria']);
  adjudicationRows.push(['Emerging', 'Below 60 Marks', '=COUNTIF(M3:M102,"Emerging*")', 'Needs further technical/research depth']);
  adjudicationRows.push(['Total Scored Entries', 'All Categories (1–9)', '=COUNT(L3:L102)', 'Updates automatically as judges enter marks']);
  adjudicationRows.push(['Cohort Mean Score', 'Average out of 100', '=IFERROR(ROUND(AVERAGE(L3:L102),1),0)', 'Live cross-campus average']);

  // 4. Build Tab 2: Witness ID Registry (WIT-2027-XXXX)
  const registryRows: (string | number)[][] = [
    ['THE WITNESSES 2027 — SERIALISED WITNESS ID REGISTRY (WIT-2027-XXXX · ALL 10 NEWTON GROUP SCHOOLS)'],
    [
      'Witness ID Serial',
      'Pupil Full Legal Name',
      'Entry Mode',
      'Newton Group School',
      'Key Stage',
      'Year & Class',
      'Category (1–9)',
      'Quest Code',
      'Consent Form (Doc 03)',
      'Media Consent',
      'Lanyard Status',
      'Verified By (Teacher)',
      'Notes / Replacement (-R)',
    ],
    ...calibrationSeeds.map((s) => [
      s.serial,
      s.name,
      'Solo',
      s.school,
      s.ks,
      s.ks === 'KS1' ? '2A' : s.ks === 'KS2' ? '5B' : s.ks === 'KS3' ? '8A' : '10B',
      s.cat,
      s.quest,
      'Received',
      'Option A (Full Showcase)',
      'Issued',
      'Campus Computing Lead',
      '[SAMPLE ENTRY — REPLACE WITH LIVE REGISTRATIONS]',
    ]),
  ];

  // 5. Build Tab 3: Prize Purse (QAR 10,800)
  const prizeRows: (string | number)[][] = [
    ['THE WITNESSES 2027 — STATUTORY PRIZE PURSE (QAR 10,800 ORACLE ERP · 27 FNAC QATAR GIFT VOUCHERS)'],
    [
      'Podium Tier',
      'Awards Count',
      'Voucher Value (QAR)',
      'Total Allocation (QAR)',
      'Budget Share',
      'Accompanying Awards & Recognition',
    ],
    [
      '1st Place (Categories 1–9)',
      9,
      600,
      '=B3*C3',
      '=D3/$D$6',
      'Engraved Crystal Shield + Official Certificate of Achievement',
    ],
    [
      '2nd Place (Categories 1–9)',
      9,
      400,
      '=B4*C4',
      '=D4/$D$6',
      'Engraved Crystal Shield + Official Certificate of Achievement',
    ],
    [
      '3rd Place (Categories 1–9)',
      9,
      200,
      '=B5*C5',
      '=D5/$D$6',
      'Engraved Crystal Shield + Official Certificate of Achievement',
    ],
    [
      'TOTAL STATUTORY PRIZE PURSE',
      '=SUM(B3:B5)',
      '—',
      '=SUM(D3:D5)',
      '=SUM(E3:E5)',
      '27 Fnac Qatar Gift Vouchers + Crystal Shields + Official Certificates',
    ],
    [],
    ['27-AWARD CATEGORY PODIUM LEDGER (CATEGORIES 1–9)'],
    [
      'Category #',
      'Key Stage',
      'Track',
      'Podium Place',
      'Fnac Voucher (QAR)',
      'Winner Name / Team',
      'Newton Group School',
      'Witness ID Serial',
      'Shield Engraved',
      'Voucher Issued',
    ],
  ];

  for (const cat of CATEGORIES) {
    const tiers: Array<[string, number]> = [
      ['1st Place', 600],
      ['2nd Place', 400],
      ['3rd Place', 200],
    ];
    for (const [place, val] of tiers) {
      prizeRows.push([
        `Category ${cat.num}`,
        `${cat.ks} (${cat.years})`,
        cat.name,
        place,
        val,
        '',
        '',
        '',
        'Pending',
        'Pending',
      ]);
    }
  }

  // 6. Build Tab 4: Reference (All 10 Schools, All 9 Categories, All 54 Quests)
  const referenceRows: (string | number)[][] = [
    ['THE WITNESSES 2027 — OFFICIAL REFERENCE TABLES (10 SCHOOLS · 9 CATEGORIES · 54 QUESTS)'],
    ['School #', 'Code', 'Full Newton Group School Name', 'Competition Role', '', '', ''],
    ...NEWTON_SCHOOLS.map((s, idx) => [
      idx + 1,
      s.code,
      s.name,
      s.role === 'lead'
        ? 'Lead Organising School'
        : s.role === 'gala'
          ? 'Grand Finale Gala Venue'
          : 'Participating School',
    ]),
    [],
    ['OFFICIAL 9 CATEGORIES (STRICTLY KS1–KS4)'],
    ['Category #', 'Key Stage', 'Year Group', 'Main Category', 'Official Label'],
    ...CATEGORIES.map((c) => [c.num, c.ks, c.years, c.name, c.label]),
    [],
    ['OFFICIAL 54 QUESTS CATALOGUE'],
    ['Quest ID', 'Key Stage', 'Category #', 'Track', 'Witness', 'Quest Title', 'Official Brief'],
    ...QUESTS.map((q) => [q.id, q.ks, q.catNum, q.catName, q.witness, q.title, q.brief]),
  ];

  // 7. Write all values & formulas across all 4 tabs in one batchUpdate
  await workspaceJsonFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: `'${SHEET_TABS.ADJUDICATION}'!A1`, values: adjudicationRows },
          { range: `'${SHEET_TABS.REGISTRY}'!A1`, values: registryRows },
          { range: `'${SHEET_TABS.PRIZES}'!A1`, values: prizeRows },
          { range: `'${SHEET_TABS.REFERENCE}'!A1`, values: referenceRows },
        ],
      }),
    },
  );

  // 8. Add Dropdown Data Validations & Number Formats (QAR currency & %)
  const validationReqs: Record<string, unknown>[] = [];
  const schoolDropdownValues = NEWTON_SCHOOLS.map((s) => ({ userEnteredValue: s.name }));
  const ksDropdownValues = ['KS1', 'KS2', 'KS3', 'KS4'].map((v) => ({ userEnteredValue: v }));
  const catDropdownValues = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((v) => ({
    userEnteredValue: v,
  }));

  const adjId = sheetIdByTitle.get(SHEET_TABS.ADJUDICATION);
  if (typeof adjId === 'number') {
    validationReqs.push(
      {
        setDataValidation: {
          range: { sheetId: adjId, startRowIndex: 2, endRowIndex: 102, startColumnIndex: 2, endColumnIndex: 3 },
          rule: { condition: { type: 'ONE_OF_LIST', values: schoolDropdownValues }, showCustomUi: true, strict: false },
        },
      },
      {
        setDataValidation: {
          range: { sheetId: adjId, startRowIndex: 2, endRowIndex: 102, startColumnIndex: 3, endColumnIndex: 4 },
          rule: { condition: { type: 'ONE_OF_LIST', values: ksDropdownValues }, showCustomUi: true, strict: true },
        },
      },
      {
        setDataValidation: {
          range: { sheetId: adjId, startRowIndex: 2, endRowIndex: 102, startColumnIndex: 4, endColumnIndex: 5 },
          rule: { condition: { type: 'ONE_OF_LIST', values: catDropdownValues }, showCustomUi: true, strict: true },
        },
      },
    );
  }

  const regId = sheetIdByTitle.get(SHEET_TABS.REGISTRY);
  if (typeof regId === 'number') {
    validationReqs.push(
      {
        setDataValidation: {
          range: { sheetId: regId, startRowIndex: 2, endRowIndex: 110, startColumnIndex: 2, endColumnIndex: 3 },
          rule: {
            condition: {
              type: 'ONE_OF_LIST',
              values: [{ userEnteredValue: 'Solo' }, { userEnteredValue: 'Team (2–3 Pupils)' }],
            },
            showCustomUi: true,
            strict: false,
          },
        },
      },
      {
        setDataValidation: {
          range: { sheetId: regId, startRowIndex: 2, endRowIndex: 110, startColumnIndex: 3, endColumnIndex: 4 },
          rule: { condition: { type: 'ONE_OF_LIST', values: schoolDropdownValues }, showCustomUi: true, strict: false },
        },
      },
      {
        setDataValidation: {
          range: { sheetId: regId, startRowIndex: 2, endRowIndex: 110, startColumnIndex: 4, endColumnIndex: 5 },
          rule: { condition: { type: 'ONE_OF_LIST', values: ksDropdownValues }, showCustomUi: true, strict: true },
        },
      },
    );
  }

  const prizeId = sheetIdByTitle.get(SHEET_TABS.PRIZES);
  if (typeof prizeId === 'number') {
    validationReqs.push(
      {
        repeatCell: {
          range: { sheetId: prizeId, startRowIndex: 2, endRowIndex: 6, startColumnIndex: 2, endColumnIndex: 4 },
          cell: { userEnteredFormat: { numberFormat: { type: 'CURRENCY', pattern: '"QAR "#,##0' } } },
          fields: 'userEnteredFormat.numberFormat',
        },
      },
      {
        repeatCell: {
          range: { sheetId: prizeId, startRowIndex: 2, endRowIndex: 6, startColumnIndex: 4, endColumnIndex: 5 },
          cell: { userEnteredFormat: { numberFormat: { type: 'PERCENT', pattern: '0.0%' } } },
          fields: 'userEnteredFormat.numberFormat',
        },
      },
      {
        repeatCell: {
          range: { sheetId: prizeId, startRowIndex: 9, endRowIndex: 36, startColumnIndex: 4, endColumnIndex: 5 },
          cell: { userEnteredFormat: { numberFormat: { type: 'CURRENCY', pattern: '"QAR "#,##0' } } },
          fields: 'userEnteredFormat.numberFormat',
        },
      },
    );
  }

  if (validationReqs.length > 0) {
    await workspaceJsonFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests: validationReqs }),
      },
    );
  }

  return [
    'Rebuilt Sheet 06 with 4 official 2027 tabs (removed legacy 2025/KS5 data & off-brief quests)',
    'Added live SUM/Mastery Tier/Category Rank formulas + KS1–KS4 & 10-school dropdown validations',
    'Populated QAR 10,800 Statutory Prize Purse (9×600, 9×400, 9×200) & 54-Quest Reference tabs',
  ];
}
