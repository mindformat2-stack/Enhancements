import { useMemo } from 'react';
import { CATEGORIES, NEWTON_SCHOOLS } from '../data/competitionData';
import type {
  CeremonyConsentRecord,
  FacultyMemberRecord,
  RubricScoreRecord,
  StudentProfileRecord,
  SubmissionRecord,
  WitnessIdRecord,
} from '../types/portal';

interface CompetitionAnalyticsChartsProps {
  students: StudentProfileRecord[];
  faculty: FacultyMemberRecord[];
  witnessIds: WitnessIdRecord[];
  submissions: SubmissionRecord[];
  scores: RubricScoreRecord[];
  consents: CeremonyConsentRecord[];
  /** Compact print mode removes interactive chrome and optimises for A4 paper */
  forPrint?: boolean;
}

interface DonutSlice {
  label: string;
  value: number;
  colour: string;
}

function DonutChartCard({
  title,
  subtitle,
  slices,
  totalLabel,
}: {
  title: string;
  subtitle: string;
  slices: DonutSlice[];
  totalLabel: string;
}) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const radius = 38;
  const strokeWidth = 12;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;
  const segments = slices
    .filter((s) => s.value > 0)
    .map((s) => {
      const fraction = total > 0 ? s.value / total : 0;
      const dash = fraction * circumference;
      const offset = -cumulative * circumference;
      cumulative += fraction;
      return { ...s, dash, offset };
    });

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 break-inside-avoid">
      <div>
        <h4 className="font-serif text-sm font-bold text-[#0F1D3A]">{title}</h4>
        <p className="text-[11px] text-slate-500">{subtitle}</p>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative w-24 h-24 shrink-0">
          <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" role="img" aria-label={title}>
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke="#E2E8F0"
              strokeWidth={strokeWidth}
            />
            {segments.map((seg) => (
              <circle
                key={seg.label}
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={seg.colour}
                strokeWidth={strokeWidth}
                strokeDasharray={`${seg.dash} ${circumference}`}
                strokeDashoffset={seg.offset}
              />
            ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="font-mono text-base font-bold text-[#0F1D3A] tabular-nums leading-none">
              {total}
            </span>
            <span className="text-[9px] text-slate-500 mt-0.5">{totalLabel}</span>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          {slices.map((s) => {
            const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
            return (
              <div key={s.label} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-slate-700 truncate">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: s.colour }}
                  />
                  <span className="truncate">{s.label}</span>
                </span>
                <span className="font-mono font-semibold text-[#0F1D3A] tabular-nums shrink-0">
                  {s.value} <span className="text-slate-400 font-normal">({pct}%)</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Publication-grade visual analytics suite styled in the Newton Group House Style
 * (Deep Heritage Navy #0F1D3A, Royal Heritage Gold #B8860B, Slate & Emerald).
 * Uses pure inline SVG so both interactive screen views and A4 PDF prints render crisply.
 */
export function CompetitionAnalyticsCharts({
  students,
  faculty,
  witnessIds,
  submissions,
  scores,
  consents,
  forPrint = false,
}: CompetitionAnalyticsChartsProps) {
  const analytics = useMemo(() => {
    const campusData = NEWTON_SCHOOLS.map((school) => ({
      code: school.code,
      name: school.name,
      students: students.filter((s) => s.campusCode === school.code).length,
      witness: witnessIds.filter((w) => w.campusCode === school.code).length,
      submissions: submissions.filter((s) => s.campusCode === school.code).length,
      teachers: faculty.filter((f) => f.role === 'teacher' && f.campusCode === school.code).length,
    }));

    const maxCampusVal = Math.max(
      1,
      ...campusData.map((c) => Math.max(c.students, c.witness, c.submissions)),
    );

    const categoryData = CATEGORIES.map((cat) => {
      const catSubs = submissions.filter((s) => s.categoryNum === cat.num);
      const catScores = scores.filter((sc) => sc.categoryNum === cat.num);
      const avgScore =
        catScores.length > 0
          ? Math.round((catScores.reduce((acc, sc) => acc + sc.total, 0) / catScores.length) * 10) /
            10
          : null;
      return {
        num: cat.num,
        ks: cat.ks,
        name: cat.name,
        students: students.filter((s) => s.categoryNum === cat.num).length,
        submissions: catSubs.length,
        top5: catSubs.filter(
          (s) =>
            s.judgingStage === 'finalist_top5' ||
            s.judgingStage === 'winner_1st' ||
            s.judgingStage === 'winner_2nd' ||
            s.judgingStage === 'winner_3rd',
        ).length,
        winners: catSubs.filter(
          (s) =>
            s.judgingStage === 'winner_1st' ||
            s.judgingStage === 'winner_2nd' ||
            s.judgingStage === 'winner_3rd',
        ).length,
        avgScore,
      };
    });

    const maxCatVal = Math.max(
      1,
      ...categoryData.map((c) => Math.max(c.students, c.submissions)),
    );

    // Competition Pipeline Funnel
    const approvedSubs = submissions.filter((s) => s.moderationStatus === 'approved').length;
    const scoredSubIds = new Set(scores.map((sc) => sc.submissionId)).size;
    const top5Count = submissions.filter(
      (s) =>
        s.judgingStage === 'finalist_top5' ||
        s.judgingStage === 'winner_1st' ||
        s.judgingStage === 'winner_2nd' ||
        s.judgingStage === 'winner_3rd',
    ).length;
    const winnersCount = submissions.filter(
      (s) =>
        s.judgingStage === 'winner_1st' ||
        s.judgingStage === 'winner_2nd' ||
        s.judgingStage === 'winner_3rd',
    ).length;

    const funnelSteps = [
      { label: 'Registered Students', count: students.length, colour: '#0F1D3A' },
      { label: 'Witness IDs Issued', count: witnessIds.length, colour: '#1D3461' },
      { label: 'Projects Submitted', count: submissions.length, colour: '#2D4F8E' },
      { label: 'Approved for Judging', count: approvedSubs, colour: '#8C6508' },
      { label: 'Scored by Judges', count: scoredSubIds, colour: '#B8860B' },
      { label: 'Top 5 Finalists', count: top5Count, colour: '#C99A2E' },
      { label: 'Top 3 Podium Winners', count: winnersCount, colour: '#047857' },
    ];
    const maxFunnel = Math.max(1, ...funnelSteps.map((f) => f.count));

    // Donut 1: Witness ID Pipeline
    const witnessSlices: DonutSlice[] = [
      {
        label: 'Awaiting Check',
        value: witnessIds.filter((w) => w.status === 'submitted').length,
        colour: '#C99A2E',
      },
      {
        label: 'Approved',
        value: witnessIds.filter((w) => w.status === 'verified').length,
        colour: '#0F1D3A',
      },
      {
        label: 'Printed / Dispatched',
        value: witnessIds.filter((w) => w.status === 'printed' || w.status === 'dispatched').length,
        colour: '#047857',
      },
      {
        label: 'Changes Needed',
        value: witnessIds.filter((w) => w.status === 'revision_requested').length,
        colour: '#B91C1C',
      },
    ];

    // Donut 2: Project Moderation
    const submissionSlices: DonutSlice[] = [
      {
        label: 'Approved',
        value: submissions.filter((s) => s.moderationStatus === 'approved').length,
        colour: '#047857',
      },
      {
        label: 'Pending Check',
        value: submissions.filter((s) => s.moderationStatus === 'pending').length,
        colour: '#C99A2E',
      },
      {
        label: 'Revision Requested',
        value: submissions.filter((s) => s.moderationStatus === 'revision_requested').length,
        colour: '#B91C1C',
      },
    ];

    // Donut 3: Ceremony Consents & Medical Readiness
    const consentSlices: DonutSlice[] = [
      {
        label: 'Verified Seats',
        value: consents.filter((c) => c.status === 'teacher_verified').length,
        colour: '#0F1D3A',
      },
      {
        label: 'Awaiting Check',
        value: consents.filter((c) => c.status !== 'teacher_verified').length,
        colour: '#C99A2E',
      },
      {
        label: 'Medical Note Flagged',
        value: consents.filter((c) => c.medicalStatus === 'specified').length,
        colour: '#B91C1C',
      },
    ];

    // Mastery Tier Distribution from Judging Marks
    const masteryBands = [
      {
        label: 'Distinguished Witness (85–100)',
        count: scores.filter((sc) => sc.total >= 85).length,
        colour: '#0F1D3A',
      },
      {
        label: 'Accomplished Witness (70–84)',
        count: scores.filter((sc) => sc.total >= 70 && sc.total < 85).length,
        colour: '#B8860B',
      },
      {
        label: 'Emerging Witness (50–69)',
        count: scores.filter((sc) => sc.total >= 50 && sc.total < 70).length,
        colour: '#475569',
      },
      {
        label: 'Developing (Below 50)',
        count: scores.filter((sc) => sc.total < 50).length,
        colour: '#94A3B8',
      },
    ];
    const overallAvgScore =
      scores.length > 0
        ? Math.round((scores.reduce((sum, s) => sum + s.total, 0) / scores.length) * 10) / 10
        : null;

    return {
      campusData,
      maxCampusVal,
      categoryData,
      maxCatVal,
      funnelSteps,
      maxFunnel,
      witnessSlices,
      submissionSlices,
      consentSlices,
      masteryBands,
      overallAvgScore,
    };
  }, [students, faculty, witnessIds, submissions, scores, consents]);

  return (
    <div className={forPrint ? 'space-y-5' : 'space-y-6'}>
      {/* Chart 1: 10-School Grouped Vertical Bar Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 break-inside-avoid">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10.5px] font-semibold tracking-wider text-[#8C6508]">
              Visual Breakdown 01
            </p>
            <h3 className="font-serif text-base sm:text-lg font-bold text-[#0F1D3A]">
              Participation Across All 10 Newton Schools
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#0F1D3A]" />
              Registered Students
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#C99A2E]" />
              Witness IDs
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#047857]" />
              Submissions
            </span>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 880 232"
            className="w-full min-w-[660px] h-auto"
            role="img"
            aria-label="Bar chart of students, Witness IDs, and project submissions across all 10 Newton schools"
          >
            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = 175 - ratio * 145;
              const val = Math.round(ratio * analytics.maxCampusVal);
              return (
                <g key={ratio}>
                  <line x1="36" x2="868" y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                  <text
                    x="30"
                    y={y + 3}
                    textAnchor="end"
                    fontSize="9.5"
                    fill="#64748B"
                    fontFamily="monospace"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* School Grouped Bars */}
            {analytics.campusData.map((school, idx) => {
              const groupX = 48 + idx * 82;
              const barW = 16;
              const gap = 3;
              const hStudents = (school.students / analytics.maxCampusVal) * 145;
              const hWitness = (school.witness / analytics.maxCampusVal) * 145;
              const hSubs = (school.submissions / analytics.maxCampusVal) * 145;

              return (
                <g key={school.code}>
                  {/* Students */}
                  <rect
                    x={groupX}
                    y={175 - hStudents}
                    width={barW}
                    height={Math.max(hStudents, school.students > 0 ? 3 : 0)}
                    rx="2"
                    fill="#0F1D3A"
                  />
                  {school.students > 0 && (
                    <text
                      x={groupX + barW / 2}
                      y={170 - hStudents}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#0F1D3A"
                      fontFamily="monospace"
                    >
                      {school.students}
                    </text>
                  )}

                  {/* Witness IDs */}
                  <rect
                    x={groupX + barW + gap}
                    y={175 - hWitness}
                    width={barW}
                    height={Math.max(hWitness, school.witness > 0 ? 3 : 0)}
                    rx="2"
                    fill="#C99A2E"
                  />
                  {school.witness > 0 && (
                    <text
                      x={groupX + barW + gap + barW / 2}
                      y={170 - hWitness}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#8C6508"
                      fontFamily="monospace"
                    >
                      {school.witness}
                    </text>
                  )}

                  {/* Submissions */}
                  <rect
                    x={groupX + (barW + gap) * 2}
                    y={175 - hSubs}
                    width={barW}
                    height={Math.max(hSubs, school.submissions > 0 ? 3 : 0)}
                    rx="2"
                    fill="#047857"
                  />
                  {school.submissions > 0 && (
                    <text
                      x={groupX + (barW + gap) * 2 + barW / 2}
                      y={170 - hSubs}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#047857"
                      fontFamily="monospace"
                    >
                      {school.submissions}
                    </text>
                  )}

                  {/* School Label */}
                  <text
                    x={groupX + (barW * 3 + gap * 2) / 2}
                    y="194"
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#0F1D3A"
                  >
                    {school.name}
                  </text>
                  <text
                    x={groupX + (barW * 3 + gap * 2) / 2}
                    y="208"
                    textAnchor="middle"
                    fontSize="8"
                    fill="#64748B"
                    fontFamily="monospace"
                  >
                    {school.code}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Chart 2: 3-Up Status Donut Charts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <DonutChartCard
          title="Witness ID Queue"
          subtitle="Approval & print pipeline"
          slices={analytics.witnessSlices}
          totalLabel="IDs"
        />
        <DonutChartCard
          title="Project Moderation"
          subtitle="School & director checks"
          slices={analytics.submissionSlices}
          totalLabel="Projects"
        />
        <DonutChartCard
          title="Ceremony Consents"
          subtitle="NIA-LUSAIL seat readiness"
          slices={analytics.consentSlices}
          totalLabel="Forms"
        />
      </div>

      {/* Chart 3 & 4: Competition Funnel + Category Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Competition Pipeline Funnel */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 break-inside-avoid">
          <div>
            <p className="text-[10.5px] font-semibold tracking-wider text-[#8C6508]">
              Visual Breakdown 02
            </p>
            <h3 className="font-serif text-base font-bold text-[#0F1D3A]">
              Competition Progression Funnel
            </h3>
            <p className="text-[11px] text-slate-500">
              End-to-end journey from registration through Round 1, Top 5, and Podium Winners.
            </p>
          </div>
          <div className="space-y-2.5">
            {analytics.funnelSteps.map((step) => {
              const pct = Math.max(
                step.count > 0 ? 6 : 0,
                Math.round((step.count / analytics.maxFunnel) * 100),
              );
              return (
                <div key={step.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{step.label}</span>
                    <span className="font-mono font-bold text-[#0F1D3A] tabular-nums">
                      {step.count}
                    </span>
                  </div>
                  <div className="h-3 w-full bg-slate-100 rounded-sm overflow-hidden">
                    <div
                      className="h-full rounded-sm"
                      style={{ width: `${pct}%`, backgroundColor: step.colour }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Category Participation & Average Score */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 break-inside-avoid">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10.5px] font-semibold tracking-wider text-[#8C6508]">
                Visual Breakdown 03
              </p>
              <h3 className="font-serif text-base font-bold text-[#0F1D3A]">
                Entries &amp; Marks Across Categories 1–9
              </h3>
            </div>
            {analytics.overallAvgScore !== null && (
              <div className="text-end shrink-0">
                <p className="text-[10px] text-slate-500">Overall Avg</p>
                <p className="font-mono text-sm font-bold text-[#0F1D3A] tabular-nums">
                  {analytics.overallAvgScore}/100
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            {analytics.categoryData.map((cat) => {
              const studentW = Math.round((cat.students / analytics.maxCatVal) * 100);
              const subW = Math.round((cat.submissions / analytics.maxCatVal) * 100);
              return (
                <div key={cat.num} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#0F1D3A] truncate">
                      <span className="font-mono text-[#8C6508] mr-1">C{cat.num}</span>
                      {cat.ks} · {cat.name}
                    </span>
                    <span className="font-mono text-slate-600 tabular-nums shrink-0">
                      {cat.students} pupils · {cat.submissions} proj
                      {cat.avgScore !== null ? ` · Avg ${cat.avgScore}` : ''}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    <div className="h-2 w-full bg-slate-100 rounded-xs overflow-hidden">
                      <div
                        className="h-full bg-[#0F1D3A]"
                        style={{ width: `${Math.max(cat.students > 0 ? 4 : 0, studentW)}%` }}
                      />
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-xs overflow-hidden">
                      <div
                        className="h-full bg-[#C99A2E]"
                        style={{ width: `${Math.max(cat.submissions > 0 ? 4 : 0, subW)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Chart 5: Judging Mastery Bands (when marks exist) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 break-inside-avoid">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[10.5px] font-semibold tracking-wider text-[#8C6508]">
              Visual Breakdown 04
            </p>
            <h3 className="font-serif text-base font-bold text-[#0F1D3A]">
              Judging Mastery Tier Distribution ({scores.length} Mark Sheets)
            </h3>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            100-Mark Rubric · Heritage (25) + Technical (35) + Design (25) + Reflection (15)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {analytics.masteryBands.map((band) => {
            const share = scores.length > 0 ? Math.round((band.count / scores.length) * 100) : 0;
            return (
              <div
                key={band.label}
                className="border border-slate-200 rounded-lg p-3.5 bg-[#F8FAFC] space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="w-2.5 h-2.5 rounded-xs"
                    style={{ backgroundColor: band.colour }}
                  />
                  <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                    {share}%
                  </span>
                </div>
                <p className="font-mono text-2xl font-bold text-[#0F1D3A] tabular-nums">
                  {band.count}
                </p>
                <p className="text-[11px] text-slate-600 leading-snug">{band.label}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
