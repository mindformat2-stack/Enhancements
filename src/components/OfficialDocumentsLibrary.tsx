import {
  CATEGORIES,
  CONSENT_CLAUSES,
  LANDMARKS,
  NEWTON_SCHOOLS,
  PUBLIC_STAGE_PHASE_NUMS,
  DEFAULT_PHASES,
} from '../data/competitionData';
import { OFFICIAL_MICROSOFT_EMAIL } from '../contexts/AuthContext';
import { OfficialDocumentShell } from './OfficialDocumentShell';
import { OfficialCertificateFrame } from './OfficialCertificateFrame';

/**
 * Official 100-Mark Adjudication Rubric — strictly synchronised with the
 * Judges Panel live scoring engine and Firestore validation rules (25 / 35 / 25 / 15).
 */
const OFFICIAL_RUBRIC_CRITERIA: ReadonlyArray<{
  key: string;
  title: string;
  max: number;
  desc: string;
}> = [
  {
    key: 'heritage',
    title: 'Heritage Authenticity & Research Depth',
    max: 25,
    desc: 'Accurate cultural and historical grounding in Qatar’s landmarks (QNL, NMoQ, QNT) supported by verifiable primary field observations.',
  },
  {
    key: 'technical',
    title: 'Technical Execution & Computing Mastery',
    max: 35,
    desc: 'Age-appropriate computing skill, clean logic/code or media engineering, reliability, and original problem-solving.',
  },
  {
    key: 'designUx',
    title: 'Design, Presentation & User Experience',
    max: 25,
    desc: 'Visual clarity, thoughtful layout, accessibility, narrative polish, and effortless usability for reviewers and audiences.',
  },
  {
    key: 'integrity',
    title: 'Academic Integrity, Responsible AI & Reflection Logbook',
    max: 15,
    desc: 'Student-led authorship with honest Reflection Logbook, Bibliography, and transparent disclosure of any AI tools used for brainstorming, debugging, or refinement.',
  },
];

export type OfficialDocId = 'doc-01' | 'doc-02' | 'doc-03' | 'doc-04' | 'doc-05' | 'doc-06';

export function isOfficialDocId(id: string): id is OfficialDocId {
  return (
    id === 'doc-01' ||
    id === 'doc-02' ||
    id === 'doc-03' ||
    id === 'doc-04' ||
    id === 'doc-05' ||
    id === 'doc-06'
  );
}

interface OfficialHouseStyleDocumentProps {
  docId: OfficialDocId;
  compact?: boolean;
}

/**
 * Renders any of the 6 official competition packs formatted cleanly for both
 * screen preview and A4 printing / PDF export.
 */
export function OfficialHouseStyleDocument({
  docId,
  compact = false,
}: OfficialHouseStyleDocumentProps) {
  const keyDates = DEFAULT_PHASES.filter((p) =>
    (PUBLIC_STAGE_PHASE_NUMS as readonly number[]).includes(p.num),
  );

  // DOC 02 — Student 54-Quest Step-by-Step Guide
  if (docId === 'doc-02') {
    return (
      <OfficialDocumentShell
        title="Step-by-Step 54-Quest Student Guide (KS1–KS4)"
        subtitle="A complete five-step roadmap, three-tier ability guide (Starter, Standard, Challenge), software-agnostic standards, and submission rules for every Newton student taking part in The Witnesses."
        categoryLabel="Official Student Handbook · Pack 02"
        documentCode="NGCC-2027-DOC-02"
        audienceLabel="Students · Years 1 to 11"
        compact={compact}
        metaStrip={[
          { label: 'Host School', value: 'Newton International School West Bay' },
          { label: 'Total Quests', value: '54 Quests · 9 Categories', mono: true },
          { label: 'Submission Freeze', value: '8 April 2027 · 23:59', mono: true },
          { label: 'Grand Finale', value: '29 April 2027 · NIA-LUSAIL', mono: true },
        ]}
      >
        <section className="space-y-2">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A] border-b border-slate-200 pb-1">
            1. Your Five Steps to a Winning Heritage Project
          </h2>
          <ol className="list-decimal ps-5 space-y-1.5 text-slate-700">
            <li>
              <strong className="text-[#0F1D3A]">Choose Your Category &amp; Quest:</strong> Pick one
              of the six quests inside your Key Stage category (Graphic Design, Presentation, or
              Programming) linked to Qatar National Library (QNL), National Museum of Qatar (NMoQ),
              or Qatar National Theatre (QNT). Enter solo or in a team of up to 3 students from the
              same Key Stage.
            </li>
            <li>
              <strong className="text-[#0F1D3A]">Apply for Your Official Witness ID:</strong> Ask
              your parent or guardian to complete the Witness ID form so your official identification
              lanyard pass can be printed and issued by Newton International School West Bay (Host
              School).
            </li>
            <li>
              <strong className="text-[#0F1D3A]">Visit a Cultural Landmark with Family:</strong>{' '}
              Wear your Witness ID during the Research Window (17–28 January 2027), take primary
              notes and sketches, and respect venue rules (no flash photography).
            </li>
            <li>
              <strong className="text-[#0F1D3A]">Build Your Student-Led Digital Creation:</strong>{' '}
              Design, code, and test your project using any age-appropriate software. You may use AI
              tools responsibly as a learning assistant (for brainstorming, debugging, or drafting),
              provided you lead and understand the final work and declare all AI assistance honestly
              in your Reflection Logbook.
            </li>
            <li>
              <strong className="text-[#0F1D3A]">Submit Before 23:59 GMT+3 on 8 April 2027:</strong>{' '}
              Name your file using the standard naming rule below, share a viewable link, complete
              your Reflection Logbook (15 marks), and attach a 2–3 minute walkthrough video if
              entering Programming (Categories 5, 7, or 9).
            </li>
          </ol>
        </section>

        <section className="space-y-2 break-inside-avoid">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A] border-b border-slate-200 pb-1">
            2. Three-Tier Ability Guide (Choose Your Challenge Level)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
            <div className="border border-slate-200 rounded-lg p-3 bg-[#F8FAFC] space-y-1">
              <p className="font-mono text-[10px] font-bold uppercase text-[#8C6508]">
                Tier 1 · Starter
              </p>
              <p className="font-serif text-sm font-bold text-[#0F1D3A]">Clear Foundations</p>
              <p className="text-slate-600 leading-snug">
                Focus on accurate heritage facts, clean layout, neat typography or basic Scratch/block
                sequences, and a complete handwritten or typed Reflection Logbook.
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg p-3 bg-[#FDFBF7] space-y-1">
              <p className="font-mono text-[10px] font-bold uppercase text-[#8C6508]">
                Tier 2 · Standard
              </p>
              <p className="font-serif text-sm font-bold text-[#0F1D3A]">Interactive Craft</p>
              <p className="text-slate-600 leading-snug">
                Combine primary landmark photos or sketches with structured layers, interactive slide
                navigation, sound/animations, or tested variables and conditionals in code.
              </p>
            </div>
            <div className="border border-[#C99A2E]/60 rounded-lg p-3 bg-[#FAF6EC] space-y-1">
              <p className="font-mono text-[10px] font-bold uppercase text-[#8C6508]">
                Tier 3 · Challenge
              </p>
              <p className="font-serif text-sm font-bold text-[#0F1D3A]">Advanced Mastery</p>
              <p className="text-slate-600 leading-snug">
                Demonstrate original vector illustration, bilingual narration, custom algorithms,
                responsive web/Python/C# engineering, and thorough testing notes.
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-2 break-inside-avoid">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A] border-b border-slate-200 pb-1">
            3. Nine Official Competition Categories (KS1–KS4) &amp; Software-Agnostic Tools
          </h2>
          <table className="w-full text-[11px] border border-slate-300 border-collapse">
            <thead>
              <tr className="bg-[#0F1D3A] text-white text-left">
                <th className="border border-slate-300 px-2.5 py-1.5">Cat</th>
                <th className="border border-slate-300 px-2.5 py-1.5">Key Stage</th>
                <th className="border border-slate-300 px-2.5 py-1.5">Year Groups</th>
                <th className="border border-slate-300 px-2.5 py-1.5">Discipline</th>
                <th className="border border-slate-300 px-2.5 py-1.5">Filename Tag</th>
              </tr>
            </thead>
            <tbody>
              {CATEGORIES.map((c, idx) => (
                <tr key={c.num} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-mono font-bold text-[#8C6508]">
                    Cat {c.num}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-mono">{c.ks}</td>
                  <td className="border border-slate-300 px-2.5 py-1.5">{c.years}</td>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-semibold text-[#0F1D3A]">
                    {c.name}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-mono text-slate-600">
                    {c.fnVal}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3 text-[11px] text-slate-700 space-y-1">
            <p>
              <strong className="text-[#0F1D3A]">Software-Agnostic Examples:</strong>{' '}
              <em>Graphic Design:</em> Canva, Adobe Illustrator/Photoshop, Photopea, Procreate, Inkscape, MS Paint.{' '}
              <em>Presentation:</em> PowerPoint, Google Slides, Keynote, Prezi.{' '}
              <em>Programming:</em> Scratch, Python, HTML/CSS/JavaScript, MakeCode, Swift, C#.
            </p>
            <p>
              <strong className="text-[#0F1D3A]">Standard Filename Format:</strong>{' '}
              <span className="font-mono text-[#8C6508]">
                School_KeyStage_CatX_FilenameTag_QuestID_StudentName.ext
              </span>{' '}
              (generate automatically inside the Quests Explorer or Student Hub).
            </p>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 break-inside-avoid">
          {LANDMARKS.map((lm) => (
            <div
              key={lm.code}
              className="border border-slate-200 rounded-lg p-3 bg-[#FDFBF7] space-y-1"
            >
              <p className="font-mono text-[10px] font-bold text-[#8C6508]">{lm.code}</p>
              <p className="font-serif text-sm font-bold text-[#0F1D3A]">{lm.name}</p>
              <p className="text-[11px] text-slate-600">{lm.subtitle}</p>
            </div>
          ))}
        </section>
      </OfficialDocumentShell>
    );
  }

  // DOC 04 — Pupil Field Guide, Reflection Logbook & Bibliography Workbook
  if (docId === 'doc-04') {
    return (
      <OfficialDocumentShell
        title="Pupil Field Guide, Reflection Logbook & Bibliography"
        subtitle="Record your landmark visit observations, software and debugging notes, bibliography citations, and originality declaration. Worth 15 marks out of 100."
        categoryLabel="Official Student Workbook · Pack 04"
        documentCode="NGCC-2027-DOC-04"
        audienceLabel="Students · Printable A4 Logbook"
        compact={compact}
        metaStrip={[
          { label: 'Rubric Weight', value: '15 / 100 Marks', mono: true },
          { label: 'Research Window', value: '17–28 Jan 2027', mono: true },
          { label: 'AI & Integrity', value: 'Responsible AI · Disclosed' },
          { label: 'Submission', value: 'Attached with Final Project' },
        ]}
      >
        <section className="grid grid-cols-2 gap-x-6 gap-y-2.5 pb-3 border-b border-slate-200">
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Student Name:</span>
            <span className="flex-1 border-b border-slate-400 min-h-[1.2em]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Witness Serial:</span>
            <span className="flex-1 border-b border-slate-400 font-mono text-xs text-slate-400 min-h-[1.2em]">
              WIT-2027-
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Newton School:</span>
            <span className="flex-1 border-b border-slate-400 min-h-[1.2em]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Year Group / Key Stage:</span>
            <span className="flex-1 border-b border-slate-400 min-h-[1.2em]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Quest ID &amp; Landmark:</span>
            <span className="flex-1 border-b border-slate-400 min-h-[1.2em]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Software / Tools Used:</span>
            <span className="flex-1 border-b border-slate-400 min-h-[1.2em]" />
          </div>
        </section>

        <section className="space-y-2.5">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A]">
            Part A — Primary Heritage Field Notes (QNL / NMoQ / QNT)
          </h2>
          <div className="border border-slate-300 rounded-lg p-3.5 space-y-2.5">
            <p className="text-xs text-slate-600">
              Record the date of your family visit, the gallery, exhibition, or stage space you
              explored, and three real details that inspired your digital artefact:
            </p>
            <div className="border-b border-dashed border-slate-300 h-6" />
            <div className="border-b border-dashed border-slate-300 h-6" />
            <div className="border-b border-dashed border-slate-300 h-6" />
          </div>
        </section>

        <section className="space-y-2.5">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A]">
            Part B — Technical Process &amp; Debugging Reflection
          </h2>
          <div className="border border-slate-300 rounded-lg p-3.5 space-y-2.5">
            <p className="text-xs text-slate-600">
              Explain how you built your design, slides, or program, one technical bug or layout
              challenge you encountered, and how you tested and solved it yourself:
            </p>
            <div className="border-b border-dashed border-slate-300 h-6" />
            <div className="border-b border-dashed border-slate-300 h-6" />
            <div className="border-b border-dashed border-slate-300 h-6" />
          </div>
        </section>

        <section className="space-y-2 break-inside-avoid">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A]">
            Part C — Bibliography &amp; Asset Attribution Table
          </h2>
          <table className="w-full text-[11px] border border-slate-300 border-collapse">
            <thead>
              <tr className="bg-[#0F1D3A] text-white text-left">
                <th className="border border-slate-300 px-2.5 py-1.5 w-10">#</th>
                <th className="border border-slate-300 px-2.5 py-1.5">Source / Book / Exhibition / Asset</th>
                <th className="border border-slate-300 px-2.5 py-1.5">Author / Museum / Website</th>
                <th className="border border-slate-300 px-2.5 py-1.5">How Used in Project</th>
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4].map((row) => (
                <tr key={row}>
                  <td className="border border-slate-300 px-2.5 py-2.5 font-mono text-slate-500">
                    0{row}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2.5" />
                  <td className="border border-slate-300 px-2.5 py-2.5" />
                  <td className="border border-slate-300 px-2.5 py-2.5" />
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="border border-[#C99A2E]/60 bg-[#FDFBF7] rounded-lg p-3.5 space-y-2.5 break-inside-avoid">
          <h2 className="font-serif text-sm font-bold text-[#0F1D3A]">
            Part D — Student Authorship &amp; Responsible AI Disclosure
          </h2>
          <p className="text-[11px] text-slate-700 leading-snug">
            I confirm that I led, built, and understand this project and Reflection Logbook for The
            5th Annual Computing Competition (&ldquo;The Witnesses&rdquo;). Any AI tools used for
            brainstorming, debugging, or creative assistance—along with all external heritage
            references—are honestly declared in the table above, and this submission is not unedited
            AI copy-paste.
          </p>
          <div className="grid grid-cols-2 gap-6 pt-1 text-[11px]">
            <div className="flex items-baseline gap-2">
              <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Student Signature:</span>
              <span className="flex-1 border-b border-slate-500 min-h-[1.2em]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Date:</span>
              <span className="flex-1 border-b border-slate-500 font-mono text-xs text-slate-400">
                ____ / ____ / 2027
              </span>
            </div>
          </div>
        </section>
      </OfficialDocumentShell>
    );
  }

  // DOC 03 — Competition Entry, Safeguarding Consent & Witness ID Form
  if (docId === 'doc-03') {
    return (
      <OfficialDocumentShell
        title="Competition Entry, Safeguarding Consent & Witness ID Form"
        subtitle="Official printable registration sheet for families without portal access or for school computing coordinator filing."
        categoryLabel="Official Registration & Safeguarding Form · Pack 03"
        documentCode="NGCC-2027-DOC-03"
        audienceLabel="Parents & School Coordinators"
        compact={compact}
        metaStrip={[
          { label: 'Eligible Pupils', value: 'Years 1–11 · All 10 Schools' },
          { label: 'Witness ID Host', value: 'Newton International School West Bay' },
          { label: 'Entry Fee', value: 'Free for Newton Families' },
          { label: 'Return To', value: 'School Computing Teacher' },
        ]}
      >
        <section className="grid grid-cols-2 gap-x-6 gap-y-2.5 pb-3 border-b border-slate-200">
          <div className="col-span-2 flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Pupil Full Name:</span>
            <span className="flex-1 border-b border-slate-400 min-h-[1.2em]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Newton School:</span>
            <span className="flex-1 border-b border-slate-400 min-h-[1.2em]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Year Group / Key Stage:</span>
            <span className="flex-1 border-b border-slate-400 min-h-[1.2em]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Category (1–9):</span>
            <span className="flex-1 border-b border-slate-400 min-h-[1.2em]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Chosen Quest ID:</span>
            <span className="flex-1 border-b border-slate-400 min-h-[1.2em]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Student Email (Login):</span>
            <span className="flex-1 border-b border-slate-400 min-h-[1.2em]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Solo / Team (Max 3):</span>
            <span className="flex-1 border-b border-slate-400 min-h-[1.2em]" />
          </div>
        </section>

        <section className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3 text-[11px] text-slate-700 leading-snug">
          <strong className="text-[#0F1D3A]">About the Official Witness ID Pass:</strong> Each
          registered participant receives a laminated visual identification card bearing their name,
          school, Key Stage, and unique serial number, printed by Newton International School West
          Bay. It identifies students proudly during family landmark visits and at the Grand Finale
          (visual ID pass only — no barcode or scanner required).
        </section>

        <section className="space-y-2">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A]">
            Five Mandatory Safeguarding &amp; Originality Clauses (Please Tick Each Box)
          </h2>
          <ul className="space-y-2">
            {CONSENT_CLAUSES.map((clause) => (
              <li key={clause.id} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-block w-4 h-4 rounded-[3px] border border-slate-500 bg-white shrink-0 mt-0.5"
                />
                <p className="text-[11.5px] text-slate-700 leading-snug">
                  <strong className="text-[#0F1D3A]">{clause.title}:</strong> {clause.body}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section className="pt-3 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <div className="flex items-baseline gap-2">
              <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Parent / Guardian:</span>
              <span className="flex-1 border-b border-slate-500 min-h-[1.2em]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Parent Email:</span>
              <span className="flex-1 border-b border-slate-500 min-h-[1.2em]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Mobile (+974):</span>
              <span className="flex-1 border-b border-slate-500 min-h-[1.2em]" />
            </div>
          </div>
          <div className="space-y-2.5">
            <div className="flex items-baseline gap-2">
              <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Parent Signature:</span>
              <span className="flex-1 border-b border-slate-500 min-h-[1.2em]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Date:</span>
              <span className="flex-1 border-b border-slate-500 font-mono text-xs text-slate-400">
                ____ / ____ / 2027
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Issued Serial (Office):</span>
              <span className="flex-1 border-b border-slate-400 font-mono text-xs text-slate-400">
                WIT-2027-
              </span>
            </div>
          </div>
        </section>
      </OfficialDocumentShell>
    );
  }

  // DOC 05 — Parent Information Pack & 72-Hour Countdown Checklist
  if (docId === 'doc-05') {
    return (
      <OfficialDocumentShell
        title="Parent Information Pack & 72-Hour Submission Checklist"
        subtitle="Key competition dates, family landmark visit etiquette, prize awards overview, and final 72-hour readiness checks for Newton families."
        categoryLabel="Official Family Briefing · Pack 05"
        documentCode="NGCC-2027-DOC-05"
        audienceLabel="Parents & Families"
        compact={compact}
        metaStrip={[
          { label: 'Official Launch', value: keyDates[0]?.date || '12 Jan 2027' },
          { label: 'Research Window', value: keyDates[1]?.date || '17–28 Jan 2027' },
          { label: 'Submission Freeze', value: keyDates[2]?.date || '8 Apr 2027' },
          { label: 'Grand Finale Gala', value: keyDates[3]?.date || '29 Apr 2027' },
        ]}
      >
        <section className="space-y-2">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A] border-b border-slate-200 pb-1">
            1. Four Key Dates for Parents &amp; Students
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {keyDates.map((stage, idx) => (
              <div
                key={stage.num}
                className="border border-slate-200 rounded-lg p-3 bg-[#F8FAFC] space-y-1"
              >
                <p className="font-mono text-[10px] font-bold text-[#8C6508]">
                  STEP {idx + 1} · {stage.date}
                </p>
                <p className="font-serif text-sm font-bold text-[#0F1D3A]">{stage.name}</p>
                <p className="text-[11px] text-slate-600">{stage.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-2 break-inside-avoid">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A] border-b border-slate-200 pb-1">
            2. Family Landmark Visit Etiquette &amp; Awards Overview
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] text-slate-700">
            <div className="border border-slate-200 rounded-lg p-3 bg-[#FDFBF7] space-y-1.5">
              <p className="font-bold text-[#0F1D3A]">Visiting QNL, NMoQ &amp; QNT</p>
              <ul className="list-disc ps-4 space-y-1 leading-snug">
                <li>All landmark visits are family-accompanied and supervised by a parent or guardian.</li>
                <li>Pupils should wear their official Witness ID lanyard pass proudly during their visit.</li>
                <li>Observe museum and theatre etiquette: no flash photography, quiet voices, and respectful care of exhibits.</li>
              </ul>
            </div>
            <div className="border border-slate-200 rounded-lg p-3 bg-[#FDFBF7] space-y-1.5">
              <p className="font-bold text-[#0F1D3A]">Awards, Ceremony &amp; Contact</p>
              <ul className="list-disc ps-4 space-y-1 leading-snug">
                <li><strong>QAR 10,800</strong> in Fnac Qatar Gift Vouchers plus crystal shields &amp; certificates across 27 winners (1st, 2nd &amp; 3rd place in all 9 categories).</li>
                <li>Shortlisted finalists must submit the signed Ceremony Parental Consent Form before the Grand Finale at Newton International Academy Lusail Auditorium.</li>
                <li>Official E-mail: <span className="font-mono text-[#0F1D3A]">{OFFICIAL_MICROSOFT_EMAIL}</span></li>
              </ul>
            </div>
          </div>
        </section>

        <section className="space-y-2 break-inside-avoid">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A] border-b border-slate-200 pb-1">
            3. Final 72-Hour Pre-Submission Checklist
          </h2>
          <ul className="space-y-2 text-[11.5px] text-slate-700">
            {[
              'Verify your child’s Witness ID serial matches the project submission form.',
              'Check the project share link is set to "Anyone with the link can view" so school teachers and judges can open it immediately.',
              'Confirm the Reflection Logbook, Bibliography & AI Disclosure (15 marks) is completed in the student’s own words and transparently lists any AI tools used.',
              'For Programming categories (Cat 5, Cat 7, Cat 9), attach a clear 2–3 minute walkthrough video demonstrating the code running.',
              'Submit before 23:59 GMT+3 on Thursday, 8 April 2027 to avoid last-minute uploads.',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-block w-4 h-4 rounded-[3px] border border-slate-500 bg-white shrink-0 mt-0.5"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-3 break-inside-avoid pt-2">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A] border-b border-slate-200 pb-1">
            4. Official Competition Certificate of Achievement Template
          </h2>
          <OfficialCertificateFrame
            compact
            title="Certificate of Commendation & Achievement"
            footerItems={[
              {
                label: 'Host School',
                value: 'Newton International School West Bay',
              },
              {
                label: 'Competition Lead',
                value: 'Mr Mohammed Omar · Computing Competition Office',
              },
              {
                label: 'Grand Finale Venue',
                value: 'Newton International Academy Lusail · 29 April 2027',
              },
            ]}
          >
            <p className="text-xs text-slate-600">Proudly presented to</p>
            <p className="font-serif text-2xl font-bold text-[#0F1D3A] mt-1.5 border-b-2 border-[#C99A2E]/60 inline-block pb-1.5 px-10">
              [Student Full Name]
            </p>
            <p className="text-xs text-slate-700 mt-3 max-w-xl mx-auto leading-relaxed">
              for outstanding creativity, digital craftsmanship, and Qatari cultural heritage
              stewardship in The 5th Annual Computing Competition — The Witnesses (2027).
            </p>
          </OfficialCertificateFrame>
        </section>
      </OfficialDocumentShell>
    );
  }

  // DOC 01 — Master Faculty Reference Manual (Restricted to Staff)
  if (docId === 'doc-01') {
    return (
      <OfficialDocumentShell
        title="Master Faculty Reference Manual & Operational Handbook"
        subtitle="Operational governance across all ten Newton Group schools, school coordinator responsibilities, safeguarding standards, and Grand Finale logistics."
        categoryLabel="Faculty Restricted Handbook · Pack 01"
        documentCode="NGCC-2027-DOC-01"
        audienceLabel="Newton Computing Faculty & Admins"
        compact={compact}
        metaStrip={[
          { label: 'Participating Schools', value: '10 Newton Group Schools', mono: true },
          { label: 'Host School', value: 'Newton International School West Bay' },
          { label: 'Grand Finale Venue', value: 'Newton International Academy Lusail Auditorium' },
          { label: 'Prize Purse', value: 'QAR 10,800 (27 Winners)', mono: true },
        ]}
      >
        <section className="space-y-2">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A] border-b border-slate-200 pb-1">
            1. Participating Newton Group Schools (All 10 Campuses)
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[10.5px]">
            {NEWTON_SCHOOLS.map((s) => (
              <div key={s.code} className="border border-slate-200 rounded-md px-2.5 py-2 bg-[#F8FAFC]">
                <p className="font-bold text-[#0F1D3A]">{s.name}</p>
                <p className="text-[9.5px] text-[#8C6508] font-medium mt-0.5">
                  {s.role === 'lead'
                    ? 'Host School'
                    : s.role === 'gala'
                      ? 'Grand Finale Venue'
                      : 'Participating School'}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A] border-b border-slate-200 pb-1">
            2. School Computing Coordinator Responsibilities
          </h2>
          <ol className="list-decimal ps-5 space-y-1.5 text-[11.5px] text-slate-700">
            <li>Review and verify your school’s Witness ID applications before the print batch cutoff at Newton International School West Bay.</li>
            <li>Respond promptly to student questions inside the Teachers Panel live inbox and distribute official student and parent packs.</li>
            <li>Pre-moderate every submitted project from your school for working share links, standard filenames, authentic student authorship, transparent AI disclosure, and complete Reflection Logbooks before passing entries to the Judges Panel.</li>
            <li>Verify all signed Ceremony Parental Consent Forms, check student transport coordination, and flag any declared medical or allergy notes for Newton International Academy Lusail Grand Finale stewards.</li>
          </ol>
        </section>

        <section className="space-y-2 break-inside-avoid">
          <h2 className="font-serif text-base font-bold text-[#0F1D3A] border-b border-slate-200 pb-1">
            3. Governance, Judging Integrity &amp; Key Dates
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] text-slate-700">
            <div className="border border-slate-200 rounded-lg p-3 bg-[#FDFBF7] space-y-1">
              <p className="font-bold text-[#0F1D3A]">Schedule Summary</p>
              <ul className="space-y-1">
                {keyDates.map((stage) => (
                  <li key={stage.num}>
                    <span className="font-mono text-[#8C6508] font-semibold">{stage.date}:</span>{' '}
                    {stage.name}
                  </li>
                ))}
              </ul>
            </div>
            <div className="border border-slate-200 rounded-lg p-3 bg-[#FDFBF7] space-y-1">
              <p className="font-bold text-[#0F1D3A]">Adjudication &amp; Contact</p>
              <p className="leading-snug">
                All entries are judged on the unified 100-mark rubric (Heritage 25 · Technical 35 ·
                Design &amp; UX 25 · Integrity &amp; Logbook 15) across Round 1 (Top 5) and Final
                Round (Top 3). Judges must flag and recuse from marking entries from their home
                school.
              </p>
              <p className="pt-1 font-mono text-[10.5px] text-[#0F1D3A]">
                Official E-mail: {OFFICIAL_MICROSOFT_EMAIL}
              </p>
            </div>
          </div>
        </section>
      </OfficialDocumentShell>
    );
  }

  // DOC 06 — 100-Mark Official Adjudication Rubric & Two-Round Judging Sheet
  return (
    <OfficialDocumentShell
      title="100-Mark Adjudication Rubric & Two-Round Judging Guide"
      subtitle="Official marking criteria used by the Judges Panel across Round 1 evaluation, Top 5 category shortlisting, and Final Round Top 3 podium confirmation."
      categoryLabel="Official Judging Standard · Pack 06"
      documentCode="NGCC-2027-DOC-06"
      audienceLabel="Judges Panel & Computing Faculty"
      compact={compact}
      metaStrip={[
        { label: 'Maximum Mark', value: '100 Marks (25/35/25/15)', mono: true },
        { label: 'Round 1 Cut', value: 'Top 5 per Category', mono: true },
        { label: 'Final Round Cut', value: 'Top 3 Podium Winners', mono: true },
        { label: 'Conflict Rule', value: 'Recuse on Home School' },
      ]}
    >
      <section className="space-y-2">
        <h2 className="font-serif text-base font-bold text-[#0F1D3A] border-b border-slate-200 pb-1">
          1. Four Weighted Rubric Domains (100 Marks Total)
        </h2>
        <table className="w-full text-[11.5px] border border-slate-300 border-collapse">
          <thead>
            <tr className="bg-[#0F1D3A] text-white text-left">
              <th className="border border-slate-300 px-2.5 py-2">Criterion</th>
              <th className="border border-slate-300 px-2.5 py-2 w-24">Max Marks</th>
              <th className="border border-slate-300 px-2.5 py-2">Evidence Looked For by Judges</th>
            </tr>
          </thead>
          <tbody>
            {OFFICIAL_RUBRIC_CRITERIA.map((crit, idx) => (
              <tr key={crit.key} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                <td className="border border-slate-300 px-2.5 py-2 font-bold text-[#0F1D3A]">
                  {crit.title}
                </td>
                <td className="border border-slate-300 px-2.5 py-2 font-mono font-bold text-[#8C6508] tabular-nums">
                  {crit.max} marks
                </td>
                <td className="border border-slate-300 px-2.5 py-2 text-slate-700">{crit.desc}</td>
              </tr>
            ))}
            <tr className="bg-[#FAF6EC] font-bold text-[#0F1D3A]">
              <td className="border border-slate-300 px-2.5 py-1.5">Total Combined Score</td>
              <td className="border border-slate-300 px-2.5 py-1.5 font-mono text-[#8C6508] tabular-nums">
                100 marks
              </td>
              <td className="border border-slate-300 px-2.5 py-1.5 text-[11px] font-normal text-slate-600">
                Matches Judges Panel portal validation (Heritage ≤ 25 · Technical ≤ 35 · Design &amp; UX ≤ 25 · Integrity ≤ 15).
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="space-y-2 break-inside-avoid">
        <h2 className="font-serif text-base font-bold text-[#0F1D3A] border-b border-slate-200 pb-1">
          2. Mastery Performance Bands &amp; Two-Round Judging Protocol
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { band: '85–100', label: 'Distinguished Witness' },
            { band: '70–84', label: 'Accomplished Witness' },
            { band: '50–69', label: 'Emerging Witness' },
            { band: '0–49', label: 'Developing' },
          ].map((tier) => (
            <div key={tier.band} className="border border-slate-200 rounded-lg p-2.5 bg-[#FDFBF7]">
              <p className="font-mono text-xs font-bold text-[#8C6508] tabular-nums">{tier.band}</p>
              <p className="font-serif text-xs font-bold text-[#0F1D3A] mt-0.5">{tier.label}</p>
            </div>
          ))}
        </div>
        <ol className="list-decimal ps-5 space-y-1 text-[11px] text-slate-700 pt-1">
          <li>
            <strong className="text-[#0F1D3A]">Round 1 Shortlisting:</strong> Each moderated entry
            is scored out of 100. The highest-scoring <strong>Top 5 finalists</strong> in each of
            the 9 categories advance to the Final Round.
          </li>
          <li>
            <strong className="text-[#0F1D3A]">Final Round Podium Confirmation:</strong> Finalist
            entries are re-evaluated by the panel to confirm <strong>1st, 2nd, and 3rd Place</strong>{' '}
            winners (27 total winners across 9 categories).
          </li>
          <li>
            <strong className="text-[#0F1D3A]">Conflict-of-Interest Policy:</strong> Judges must
            declare and recuse themselves from scoring entries submitted by pupils from their own
            home school.
          </li>
        </ol>
      </section>

      <section className="border border-slate-300 rounded-lg p-3.5 bg-[#F8FAFC] space-y-2.5 break-inside-avoid">
        <p className="font-serif text-sm font-bold text-[#0F1D3A]">
          3. Offline Judge Marking &amp; Sign-Off Record
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
          <div className="border border-slate-300 bg-white rounded p-2 text-center">
            <p className="text-slate-500">Heritage</p>
            <p className="font-mono font-bold text-[#0F1D3A] mt-1">____ / 25</p>
          </div>
          <div className="border border-slate-300 bg-white rounded p-2 text-center">
            <p className="text-slate-500">Technical</p>
            <p className="font-mono font-bold text-[#0F1D3A] mt-1">____ / 35</p>
          </div>
          <div className="border border-slate-300 bg-white rounded p-2 text-center">
            <p className="text-slate-500">Design &amp; UX</p>
            <p className="font-mono font-bold text-[#0F1D3A] mt-1">____ / 25</p>
          </div>
          <div className="border border-slate-300 bg-white rounded p-2 text-center">
            <p className="text-slate-500">Integrity</p>
            <p className="font-mono font-bold text-[#0F1D3A] mt-1">____ / 15</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1 text-[11px]">
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Total Score:</span>
            <span className="flex-1 border-b border-slate-500 font-mono text-xs text-slate-500">
              ____ / 100
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Judge Name &amp; Sign:</span>
            <span className="flex-1 border-b border-slate-500 min-h-[1.2em]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[#0F1D3A] whitespace-nowrap">Date:</span>
            <span className="flex-1 border-b border-slate-500 font-mono text-xs text-slate-400">
              ____ / ____ / 2027
            </span>
          </div>
        </div>
      </section>
    </OfficialDocumentShell>
  );
}
