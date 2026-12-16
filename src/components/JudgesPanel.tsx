import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  Filter,
  KeyRound,
  Medal,
  Printer,
  Save,
  Star,
  Trophy,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  CATEGORIES,
  NEWTON_SCHOOLS,
  computeMasteryTier,
} from '../data/competitionData';
import { useLanguage } from '../i18n/translations';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from './Toast';
import { ConfirmDialog } from './ConfirmDialog';
import { ChangePasswordModal } from './ChangePasswordModal';
import { OfficialDocumentShell } from './OfficialDocumentShell';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  JudgingStage,
  RubricScoreRecord,
  SubmissionRecord,
} from '../types/portal';

type JudgeWorkspaceTab = 'round1' | 'top5' | 'round2' | 'winners';

interface RankedEntry {
  submission: SubmissionRecord;
  r1Scores: RubricScoreRecord[];
  r2Scores: RubricScoreRecord[];
  r1Average: number | null;
  r2Average: number | null;
  myR1Score: RubricScoreRecord | null;
  myR2Score: RubricScoreRecord | null;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function toCsvCell(val: unknown): string {
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

export function JudgesPanel() {
  const { t } = useLanguage();
  const { user, authReady, isJudge, isFacultyAdmin, facultyProfile } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<JudgeWorkspaceTab>('round1');
  const [selectedCategory, setSelectedCategory] = useState<number | 'ALL'>('ALL');
  const [onlyApproved, setOnlyApproved] = useState(false);
  const [changePwOpen, setChangePwOpen] = useState(false);

  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [scores, setScores] = useState<RubricScoreRecord[]>([]);

  // Active Marking Drawer / Card State
  const [markingSubId, setMarkingSubId] = useState<string>('');
  const [heritage, setHeritage] = useState(20);
  const [technical, setTechnical] = useState(28);
  const [designUx, setDesignUx] = useState(20);
  const [integrity, setIntegrity] = useState(12);
  const [remarks, setRemarks] = useState('');
  const [savingMark, setSavingMark] = useState(false);

  // Confirm Dialog for advancing rounds
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    items: string[];
    confirmLabel: string;
    action: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Live subscriptions for Submissions & Scores
  useEffect(() => {
    if (!authReady || !user || !isJudge) return;

    const unsubs = [
      onSnapshot(
        query(collection(db, 'submissions'), limit(250)),
        (snap) =>
          setSubmissions(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubmissionRecord, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, 'submissions'),
      ),
      onSnapshot(
        query(collection(db, 'scores'), limit(500)),
        (snap) =>
          setScores(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RubricScoreRecord, 'id'>) })),
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, 'scores'),
      ),
    ];

    return () => unsubs.forEach((u) => u());
  }, [authReady, user, isJudge]);

  const judgeAssignedCats = facultyProfile?.assignedCategories ?? [];

  // Combine Submissions with Round 1 & Round 2 scores
  const rankedAll: RankedEntry[] = useMemo(() => {
    return submissions
      .filter((s) => (!onlyApproved ? true : s.moderationStatus === 'approved'))
      .map((sub) => {
        const subScores = scores.filter((sc) => sc.submissionId === sub.id);
        const r1Scores = subScores.filter((sc) => (sc.round ?? 1) === 1);
        const r2Scores = subScores.filter((sc) => sc.round === 2);

        const r1Average =
          r1Scores.length > 0
            ? Math.round((r1Scores.reduce((acc, s) => acc + s.total, 0) / r1Scores.length) * 10) / 10
            : null;
        const r2Average =
          r2Scores.length > 0
            ? Math.round((r2Scores.reduce((acc, s) => acc + s.total, 0) / r2Scores.length) * 10) / 10
            : null;

        const myR1Score = r1Scores.find((s) => s.judgeUid === user?.uid) ?? null;
        const myR2Score = r2Scores.find((s) => s.judgeUid === user?.uid) ?? null;

        return {
          submission: sub,
          r1Scores,
          r2Scores,
          r1Average,
          r2Average,
          myR1Score,
          myR2Score,
        };
      });
  }, [submissions, scores, user?.uid, onlyApproved]);

  const visibleCategories = useMemo(() => {
    if (selectedCategory === 'ALL') return CATEGORIES;
    return CATEGORIES.filter((c) => c.num === selectedCategory);
  }, [selectedCategory]);

  // Top 5 calculated per category from Round 1 marks
  const top5ByCategory = useMemo(() => {
    const map = new Map<number, RankedEntry[]>();
    for (const cat of CATEGORIES) {
      const catEntries = rankedAll
        .filter((e) => e.submission.categoryNum === cat.num)
        .sort((a, b) => (b.r1Average ?? -1) - (a.r1Average ?? -1));
      map.set(cat.num, catEntries.slice(0, 5));
    }
    return map;
  }, [rankedAll]);

  // Finalist entries currently in Final Round (explicitly marked finalist_top5 or winners, or top 5 fallback)
  const finalistEntries = useMemo(() => {
    const explicitlyAdvanced = rankedAll.filter(
      (e) =>
        e.submission.judgingStage === 'finalist_top5' ||
        e.submission.judgingStage === 'winner_1st' ||
        e.submission.judgingStage === 'winner_2nd' ||
        e.submission.judgingStage === 'winner_3rd',
    );
    return explicitlyAdvanced;
  }, [rankedAll]);

  // Top 3 Winners per category calculated from Final Round (round 2) marks
  const top3ByCategory = useMemo(() => {
    const map = new Map<number, RankedEntry[]>();
    for (const cat of CATEGORIES) {
      const pool = finalistEntries.filter((e) => e.submission.categoryNum === cat.num);
      const sorted = [...pool].sort((a, b) => {
        const scoreB = b.r2Average ?? b.r1Average ?? -1;
        const scoreA = a.r2Average ?? a.r1Average ?? -1;
        return scoreB - scoreA;
      });
      map.set(cat.num, sorted.slice(0, 3));
    }
    return map;
  }, [finalistEntries]);

  const activeRound: 1 | 2 = activeTab === 'round2' ? 2 : 1;
  const activeMarkingEntry = rankedAll.find((e) => e.submission.id === markingSubId) ?? null;
  const liveTotal = heritage + technical + designUx + integrity;
  const liveTier = computeMasteryTier(liveTotal);

  const selectProjectForMarking = (entry: RankedEntry, round: 1 | 2) => {
    setMarkingSubId(entry.submission.id);
    const existing = round === 1 ? entry.myR1Score : entry.myR2Score;
    if (existing) {
      setHeritage(existing.heritage);
      setTechnical(existing.technical);
      setDesignUx(existing.designUx);
      setIntegrity(existing.integrity);
      setRemarks(existing.remarks);
    } else {
      setHeritage(20);
      setTechnical(28);
      setDesignUx(20);
      setIntegrity(12);
      setRemarks('');
    }
  };

  const handleSaveMark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeMarkingEntry) return;
    const sub = activeMarkingEntry.submission;
    const round = activeRound;
    const scoreDocId = `r${round}_${sub.id}_${user.uid}`.slice(0, 120);
    const existingScore = round === 1 ? activeMarkingEntry.myR1Score : activeMarkingEntry.myR2Score;

    setSavingMark(true);
    try {
      const total = heritage + technical + designUx + integrity;
      const tier = computeMasteryTier(total).label;
      const payload = {
        submissionId: sub.id,
        witnessSerial: sub.witnessSerial,
        pupilName: sub.pupilName,
        campusCode: sub.campusCode,
        categoryNum: sub.categoryNum,
        questId: sub.questId,
        round,
        heritage,
        technical,
        designUx,
        integrity,
        total,
        tier,
        remarks: remarks.trim().slice(0, 800),
        judgeUid: user.uid,
        judgeName: (facultyProfile?.displayName || user.displayName || 'Competition Judge').slice(0, 100),
        updatedAt: serverTimestamp(),
      };

      if (existingScore) {
        await updateDoc(doc(db, 'scores', existingScore.id), payload);
      } else {
        await setDoc(doc(db, 'scores', scoreDocId), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }

      showToast(
        `Saved Round ${round} mark (${total}/100) for ${sub.pupilName}.`,
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `scores/${scoreDocId}`);
    } finally {
      setSavingMark(false);
    }
  };

  // Advance Top 5 per Category to Final Round
  const handleAdvanceTop5ForCategory = (catNum: number | 'ALL') => {
    const catsToProcess =
      catNum === 'ALL' ? CATEGORIES : CATEGORIES.filter((c) => c.num === catNum);
    const toPromote: RankedEntry[] = [];
    for (const c of catsToProcess) {
      const list = (top5ByCategory.get(c.num) ?? []).filter((e) => e.r1Average !== null);
      toPromote.push(...list);
    }

    if (toPromote.length === 0) {
      showToast('Please mark at least one project in Round 1 before filtering the Top 5.', 'error');
      return;
    }

    setConfirmState({
      open: true,
      title: 'Advance Top 5 Projects to Final Round',
      description: `Advance ${toPromote.length} top-scoring project(s) into Round 2 (Final Round Judging)? Judges will then score these shortlisted finalists to choose the Top 3 winners.`,
      items: toPromote.map(
        (e) =>
          `Cat ${e.submission.categoryNum}: ${e.submission.projectTitle || e.submission.standardFilename} — ${e.submission.pupilName} (Avg ${e.r1Average}/100)`,
      ),
      confirmLabel: 'Advance Top 5 to Final Round',
      action: async () => {
        await Promise.all(
          toPromote.map((e) =>
            updateDoc(doc(db, 'submissions', e.submission.id), {
              judgingStage: 'finalist_top5',
              updatedAt: serverTimestamp(),
            }),
          ),
        );
        showToast(`${toPromote.length} finalist(s) advanced to Round 2 Final Judging!`, 'success');
        setActiveTab('round2');
      },
    });
  };

  const handleToggleManualShortlist = async (sub: SubmissionRecord) => {
    const isAlreadyFinalist =
      sub.judgingStage === 'finalist_top5' ||
      sub.judgingStage === 'winner_1st' ||
      sub.judgingStage === 'winner_2nd' ||
      sub.judgingStage === 'winner_3rd';
    const nextStage: JudgingStage = isAlreadyFinalist ? 'submitted' : 'finalist_top5';
    try {
      await updateDoc(doc(db, 'submissions', sub.id), {
        judgingStage: nextStage,
        updatedAt: serverTimestamp(),
      });
      showToast(
        isAlreadyFinalist
          ? `Removed ${sub.pupilName} from Final Round shortlist.`
          : `Added ${sub.pupilName} to Final Round Top 5 shortlist.`,
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `submissions/${sub.id}`);
    }
  };

  // Confirm Top 3 Winners per Category from Final Round
  const handleConfirmTop3Winners = (catNum: number | 'ALL') => {
    const catsToProcess =
      catNum === 'ALL' ? CATEGORIES : CATEGORIES.filter((c) => c.num === catNum);
    const updates: Array<{ entry: RankedEntry; stage: JudgingStage; place: string }> = [];

    for (const c of catsToProcess) {
      const top3 = (top3ByCategory.get(c.num) ?? []).filter(
        (e) => e.r2Average !== null || e.r1Average !== null,
      );
      const stages: Array<{ stage: JudgingStage; place: string }> = [
        { stage: 'winner_1st', place: '1st Place (Gold)' },
        { stage: 'winner_2nd', place: '2nd Place (Silver)' },
        { stage: 'winner_3rd', place: '3rd Place (Bronze)' },
      ];
      top3.forEach((entry, idx) => {
        if (stages[idx]) {
          updates.push({ entry, stage: stages[idx].stage, place: stages[idx].place });
        }
      });
    }

    if (updates.length === 0) {
      showToast('Please advance Top 5 finalists and complete Final Round marks first.', 'error');
      return;
    }

    setConfirmState({
      open: true,
      title: 'Confirm Official Top 3 Winners',
      description: `Lock in the official Top 3 podium winners (${updates.length} prize award(s)) for the NIA-LUSAIL Grand Finale Gala?`,
      items: updates.map(
        (u) =>
          `Cat ${u.entry.submission.categoryNum} · ${u.place}: ${u.entry.submission.pupilName} (${u.entry.submission.campusCode}) — Final Avg ${u.entry.r2Average ?? u.entry.r1Average}/100`,
      ),
      confirmLabel: 'Confirm Top 3 Winners',
      action: async () => {
        await Promise.all(
          updates.map((u) =>
            updateDoc(doc(db, 'submissions', u.entry.submission.id), {
              judgingStage: u.stage,
              updatedAt: serverTimestamp(),
            }),
          ),
        );
        showToast('Official Top 3 winners confirmed!', 'success');
        setActiveTab('winners');
      },
    });
  };

  const handleExportWinnersCsv = () => {
    const rows: unknown[][] = [];
    for (const cat of CATEGORIES) {
      const top3 = top3ByCategory.get(cat.num) ?? [];
      top3.forEach((entry, idx) => {
        const place = idx === 0 ? '1st Place (Gold)' : idx === 1 ? '2nd Place (Silver)' : '3rd Place (Bronze)';
        rows.push([
          `Category ${cat.num} — ${cat.name}`,
          cat.ks,
          place,
          entry.submission.pupilName,
          entry.submission.campusCode,
          entry.submission.questId,
          entry.submission.projectTitle || entry.submission.standardFilename,
          entry.r1Average ?? '',
          entry.r2Average ?? '',
          entry.submission.projectUrl,
        ]);
      });
    }
    const headers = [
      'Category',
      'Key Stage',
      'Award',
      'Student',
      'School',
      'Quest',
      'Project Name',
      'Round 1 Avg',
      'Final Round Avg',
      'Project Link',
    ];
    const csv = [headers.join(','), ...rows.map((r) => r.map(toCsvCell).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `newton_competition_top3_winners_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded Official Top 3 Winners CSV.', 'success');
  };

  const round1List = useMemo(
    () =>
      rankedAll.filter((e) =>
        selectedCategory === 'ALL' ? true : e.submission.categoryNum === selectedCategory,
      ),
    [rankedAll, selectedCategory],
  );

  const round2List = useMemo(
    () =>
      finalistEntries.filter((e) =>
        selectedCategory === 'ALL' ? true : e.submission.categoryNum === selectedCategory,
      ),
    [finalistEntries, selectedCategory],
  );

  const currentMarkingList = activeTab === 'round2' ? round2List : round1List;

  return (
    <div className="w-full">
      {/* Dedicated A4 Official Winners & Finalists Print Sheet — Newton House Style */}
      <div className="hidden print-only">
        <OfficialDocumentShell
          title="Official Competition Results & Top 3 Podium Winners"
          subtitle="Certified two-round adjudication results (Round 1 → Top 5 Finalists → Final Round Top 3 Winners) across all nine Newton Group competition categories."
          categoryLabel="Official Judges Panel Results Sheet"
          documentCode={`NGCC-2027-WIN-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`}
          audienceLabel="NIA-LUSAIL Grand Finale Gala · 29 April 2027"
          metaStrip={[
            { label: 'Total Projects Reviewed', value: String(submissions.length), mono: true },
            { label: 'Total Mark Sheets', value: String(scores.length), mono: true },
            { label: 'Prepared By', value: facultyProfile?.displayName || 'Judges Panel' },
            { label: 'Gala Venue', value: 'NIA-LUSAIL Auditorium' },
          ]}
        >
          <div className="space-y-4">
            {visibleCategories.map((cat) => {
              const winners = top3ByCategory.get(cat.num) ?? [];
              return (
                <div key={cat.num} className="break-inside-avoid border border-slate-300 rounded-lg overflow-hidden">
                  <div className="bg-[#0F1D3A] text-white px-3.5 py-2 flex items-center justify-between text-xs">
                    <span className="font-serif font-bold">
                      Category {cat.num} — {cat.name} ({cat.ks} · {cat.years})
                    </span>
                    <span className="font-mono text-[#EAD7A4] text-[10.5px]">
                      Top 3 Podium
                    </span>
                  </div>
                  {winners.length > 0 ? (
                    <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-[#F8FAFC] text-left border-b border-slate-200">
                          <th className="px-2.5 py-1.5 w-28">Award</th>
                          <th className="px-2.5 py-1.5">Student</th>
                          <th className="px-2.5 py-1.5">Newton School</th>
                          <th className="px-2.5 py-1.5">Project</th>
                          <th className="px-2.5 py-1.5 w-20 text-right">Final Avg</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {winners.map((entry, idx) => {
                          const sub = entry.submission;
                          const place =
                            idx === 0 ? '1st · Gold' : idx === 1 ? '2nd · Silver' : '3rd · Bronze';
                          const schoolName =
                            NEWTON_SCHOOLS.find((s) => s.code === sub.campusCode)?.name ||
                            sub.campusCode;
                          return (
                            <tr key={sub.id}>
                              <td className="px-2.5 py-1.5 font-bold text-[#8C6508]">{place}</td>
                              <td className="px-2.5 py-1.5 font-semibold text-[#0F1D3A]">
                                {sub.pupilName}
                              </td>
                              <td className="px-2.5 py-1.5 text-slate-600">{schoolName}</td>
                              <td className="px-2.5 py-1.5 text-slate-700">
                                {sub.projectTitle || sub.standardFilename}
                              </td>
                              <td className="px-2.5 py-1.5 font-mono font-bold text-right text-[#0F1D3A] tabular-nums">
                                {entry.r2Average ?? entry.r1Average ?? '—'}/100
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  ) : (
                    <p className="px-3.5 py-2.5 text-[11px] text-slate-500">
                      No Top 5 finalists recorded for this category yet.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </OfficialDocumentShell>
      </div>

      <div className="no-print max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Header */}
        <div className="no-print border-b border-slate-200 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-[#A87B0A]">
              <Award className="w-4 h-4" />
              <span>{t('Dedicated Judging Desk · Two-Round Evaluation', 'لوحة التحكيم المستقلة · جولتان')}</span>
            </p>
            <h1 className="font-serif text-3xl font-bold text-[#0F1D3A] mt-1">
              {t('Judges Panel', 'لوحة لجنة التحكيم')}
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Judge: <strong>{facultyProfile?.displayName || 'Competition Judge'}</strong>
              {facultyProfile?.campusCode && ` · Home School: ${facultyProfile.campusCode}`}
              {judgeAssignedCats.length > 0 && ` · Assigned Categories: ${judgeAssignedCats.join(', ')}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedCategory}
              onChange={(e) =>
                setSelectedCategory(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
              }
              className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">All 9 Categories ({submissions.length} projects)</option>
              {CATEGORIES.map((c) => (
                <option key={c.num} value={c.num}>
                  Cat {c.num} · {c.name} ({c.ks})
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 px-3 py-2 border border-slate-200 rounded-lg bg-[#F8FAFC] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyApproved}
                onChange={(e) => setOnlyApproved(e.target.checked)}
              />
              <span>Moderated Only</span>
            </label>

            <button
              type="button"
              onClick={() => setChangePwOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F1D3A] px-3 py-2 border border-slate-300 rounded-lg bg-white hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#B8860B]" />
              <span>Change Password</span>
            </button>
          </div>
        </div>

        {/* 4-Step Judging Pipeline Bar */}
        <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-3">
          {(
            [
              {
                id: 'round1',
                step: 'STAGE 1',
                title: 'Round 1 Marking',
                sub: `${round1List.length} project(s) listed`,
                icon: <Star className="w-4 h-4" />,
              },
              {
                id: 'top5',
                step: 'STAGE 2',
                title: 'Filter Top 5 / Category',
                sub: `${finalistEntries.length} shortlisted`,
                icon: <Filter className="w-4 h-4" />,
              },
              {
                id: 'round2',
                step: 'STAGE 3',
                title: 'Final Round Judging',
                sub: `${round2List.length} finalist(s) to mark`,
                icon: <Award className="w-4 h-4" />,
              },
              {
                id: 'winners',
                step: 'STAGE 4',
                title: 'Top 3 Winners',
                sub: 'Gold · Silver · Bronze',
                icon: <Trophy className="w-4 h-4" />,
              },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setMarkingSubId('');
                }}
                className={`p-4 rounded-xl border text-start transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                    : 'bg-white text-[#0F1D3A] border-slate-200 hover:border-[#A87B0A]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono text-[10px] font-bold tracking-wider ${
                      active ? 'text-[#EAD7A4]' : 'text-[#A87B0A]'
                    }`}
                  >
                    {tab.step}
                  </span>
                  <span className={active ? 'text-[#EAD7A4]' : 'text-slate-400'}>{tab.icon}</span>
                </div>
                <p className="text-sm font-bold mt-1">{tab.title}</p>
                <p className={`text-[11px] mt-0.5 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                  {tab.sub}
                </p>
              </button>
            );
          })}
        </div>

        {/* ==================== ROUND 1 OR ROUND 2 MARKING WORKSPACE ==================== */}
        {(activeTab === 'round1' || activeTab === 'round2') && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Submitted Projects List with Names & Links */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 bg-[#F8FAFC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#0F1D3A]">
                    {activeTab === 'round1'
                      ? `Round 1 Projects to Evaluate (${currentMarkingList.length})`
                      : `Final Round Top 5 Shortlisted Projects (${currentMarkingList.length})`}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Open any project link below, inspect the work, and select it to enter your 100-mark rubric score.
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-200">
                {currentMarkingList.map((entry) => {
                  const sub = entry.submission;
                  const isSelected = sub.id === markingSubId;
                  const myScore = activeTab === 'round1' ? entry.myR1Score : entry.myR2Score;
                  const avgScore = activeTab === 'round1' ? entry.r1Average : entry.r2Average;
                  const sameSchoolConflict =
                    !isFacultyAdmin &&
                    facultyProfile?.campusCode &&
                    sub.campusCode === facultyProfile.campusCode;

                  return (
                    <div
                      key={sub.id}
                      className={`p-4 space-y-2.5 transition-colors ${
                        isSelected ? 'bg-[#F4F7FB]' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] font-semibold text-[#A87B0A]">
                            Cat {sub.categoryNum} · {sub.questId} · {sub.campusCode} · {sub.witnessSerial}
                          </p>
                          <h3 className="text-sm font-bold text-[#0F1D3A] mt-0.5">
                            {sub.projectTitle || sub.standardFilename}
                          </h3>
                          <p className="text-xs text-slate-600">
                            Student: <strong>{sub.pupilName}</strong>
                            {activeTab === 'round2' && entry.r1Average !== null && (
                              <span className="ml-2 font-mono text-slate-500">
                                · Round 1 Avg: {entry.r1Average}/100
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          {avgScore !== null && (
                            <span className="font-mono text-xs font-bold text-[#0F1D3A] tabular-nums">
                              Avg: {avgScore}/100
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => selectProjectForMarking(entry, activeRound)}
                            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                              isSelected
                                ? 'bg-[#0F1D3A] text-white'
                                : myScore
                                  ? 'border border-emerald-700 text-emerald-800 hover:bg-emerald-50'
                                  : 'bg-[#0F1D3A] text-white hover:bg-[#172A52]'
                            }`}
                          >
                            {myScore ? `Edit My Mark (${myScore.total}/100)` : 'Mark Project'}
                          </button>
                        </div>
                      </div>

                      {sameSchoolConflict && (
                        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Fairness Note: This student is from your home school ({sub.campusCode}).
                          </span>
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                        {isSafeHttpUrl(sub.projectUrl) && (
                          <a
                            href={sub.projectUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 font-semibold text-[#0F1D3A] hover:text-[#A87B0A] underline underline-offset-4"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open Project Link</span>
                          </a>
                        )}
                        {sub.walkthroughUrl && isSafeHttpUrl(sub.walkthroughUrl) && (
                          <a
                            href={sub.walkthroughUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-[#0F1D3A] underline underline-offset-4"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Watch Walkthrough</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}

                {currentMarkingList.length === 0 && (
                  <div className="p-8 text-center text-sm text-slate-500">
                    {activeTab === 'round1'
                      ? 'No projects submitted in this category yet.'
                      : 'No finalists advanced to Round 2 yet. Use Stage 2 ("Filter Top 5 / Category") to advance the top 5 projects.'}
                  </div>
                )}
              </div>
            </div>

            {/* Right: 100-Mark Interactive Rubric Scorer */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5 lg:sticky lg:top-20">
              {activeMarkingEntry ? (
                <form onSubmit={(e) => void handleSaveMark(e)} className="space-y-4">
                  <div className="border-b border-slate-200 pb-3">
                    <p className="font-mono text-[11px] font-bold uppercase text-[#A87B0A]">
                      {activeRound === 1 ? 'Round 1 Mark Sheet' : 'Final Round Mark Sheet'}
                    </p>
                    <h3 className="font-serif text-lg font-bold text-[#0F1D3A] mt-0.5">
                      {activeMarkingEntry.submission.projectTitle ||
                        activeMarkingEntry.submission.standardFilename}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {activeMarkingEntry.submission.pupilName} ·{' '}
                      {activeMarkingEntry.submission.campusCode} ·{' '}
                      {activeMarkingEntry.submission.questId}
                    </p>
                  </div>

                  {/* Student Reflection Summary */}
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3">
                    <p className="text-[11px] font-semibold text-slate-500 mb-1">
                      Student Reflection &amp; Logbook Summary
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed max-h-28 overflow-y-auto">
                      {activeMarkingEntry.submission.logbookSummary}
                    </p>
                  </div>

                  {/* 4 Rubric Sliders */}
                  <div className="space-y-3.5">
                    {[
                      {
                        label: 'Heritage & Field Research',
                        max: 25,
                        val: heritage,
                        set: setHeritage,
                      },
                      {
                        label: 'Technical Mastery & Coding',
                        max: 35,
                        val: technical,
                        set: setTechnical,
                      },
                      {
                        label: 'Design, Creativity & Usability',
                        max: 25,
                        val: designUx,
                        set: setDesignUx,
                      },
                      {
                        label: 'Integrity, Originality & Logbook',
                        max: 15,
                        val: integrity,
                        set: setIntegrity,
                      },
                    ].map((crit) => (
                      <div key={crit.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#0F1D3A]">{crit.label}</span>
                          <span className="font-mono font-bold text-[#A87B0A] tabular-nums">
                            {crit.val} / {crit.max}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={crit.max}
                          value={crit.val}
                          onChange={(e) => crit.set(Number(e.target.value))}
                          className="w-full accent-[#0F1D3A]"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Live Score Total */}
                  <div className="bg-[#0F1D3A] text-white rounded-xl p-4 flex items-center justify-between">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-[#EAD7A4]">
                        Total Mark ({liveTier.label})
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Automatically averaged with other judges
                      </p>
                    </div>
                    <p className="font-mono text-3xl font-bold tabular-nums">
                      {liveTotal}
                      <span className="text-sm font-normal text-slate-300">/100</span>
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0F1D3A] mb-1">
                      Judge Remarks &amp; Strengths
                    </label>
                    <textarea
                      rows={3}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Brief constructive feedback for this project..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingMark}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-4 h-4 text-[#EAD7A4]" />
                    <span>
                      {savingMark
                        ? 'Saving Mark...'
                        : `Save Round ${activeRound} Mark (${liveTotal}/100)`}
                    </span>
                  </button>
                </form>
              ) : (
                <div className="py-12 text-center space-y-2">
                  <Award className="w-9 h-9 text-slate-300 mx-auto" />
                  <h3 className="font-serif text-lg font-bold text-[#0F1D3A]">
                    Select a Project to Mark
                  </h3>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                    Choose any project from the list on the left to inspect its Reflection Summary and enter your 100-mark rubric score.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== STAGE 2: FILTER TOP 5 PER CATEGORY ==================== */}
        {activeTab === 'top5' && (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                  Round 1 Results — Filter to Top 5 Projects per Category
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Projects are ranked automatically by their Round 1 average mark. Advance the Top 5 in each category to open Final Round judging.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleAdvanceTop5ForCategory(selectedCategory)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-[#EAD7A4]" />
                <span>
                  {selectedCategory === 'ALL'
                    ? 'Advance Top 5 in All Categories to Final Round'
                    : `Advance Top 5 in Category ${selectedCategory}`}
                </span>
              </button>
            </div>

            {visibleCategories.map((cat) => {
              const top5 = top5ByCategory.get(cat.num) ?? [];
              return (
                <div key={cat.num} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="p-4 bg-[#F8FAFC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-base font-bold text-[#0F1D3A]">
                        Category {cat.num} — {cat.name} ({cat.ks})
                      </h3>
                      <p className="text-xs text-slate-500">
                        Top {top5.length} ranked project(s) from Round 1
                      </p>
                    </div>
                    {top5.some((e) => e.r1Average !== null) && (
                      <button
                        type="button"
                        onClick={() => handleAdvanceTop5ForCategory(cat.num)}
                        className="px-3 py-1.5 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg bg-white hover:bg-slate-50 cursor-pointer"
                      >
                        Advance Cat {cat.num} Top 5
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100">
                    {top5.map((entry, idx) => {
                      const sub = entry.submission;
                      const isShortlisted =
                        sub.judgingStage === 'finalist_top5' ||
                        sub.judgingStage === 'winner_1st' ||
                        sub.judgingStage === 'winner_2nd' ||
                        sub.judgingStage === 'winner_3rd';
                      return (
                        <div
                          key={sub.id}
                          className="p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-7 h-7 rounded-lg bg-[#0F1D3A] text-[#EAD7A4] font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                              #{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#0F1D3A] truncate">
                                {sub.projectTitle || sub.standardFilename}
                              </p>
                              <p className="text-xs text-slate-500">
                                {sub.pupilName} · {sub.campusCode} · {sub.questId} ·{' '}
                                {entry.r1Scores.length} judge mark(s)
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono text-sm font-bold text-[#0F1D3A] tabular-nums">
                              {entry.r1Average !== null ? `${entry.r1Average}/100` : 'Not marked'}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleToggleManualShortlist(sub)}
                              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                                isShortlisted
                                  ? 'bg-emerald-700 text-white'
                                  : 'border border-slate-300 text-[#0F1D3A] hover:bg-slate-50'
                              }`}
                            >
                              {isShortlisted ? 'In Final Round' : 'Add to Final Round'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {top5.length === 0 && (
                      <p className="p-5 text-xs text-slate-500">No submissions in Category {cat.num} yet.</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ==================== STAGE 4: TOP 3 WINNERS PODIUM ==================== */}
        {activeTab === 'winners' && (
          <div className="space-y-6">
            <div className="no-print bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#0F1D3A]">
                  Final Round Results — Top 3 Winners per Category
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Automatically filters the Final Round shortlist down to 1st Place (Gold), 2nd Place (Silver), and 3rd Place (Bronze) winners for the NIA-LUSAIL Gala.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleConfirmTop3Winners(selectedCategory)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] cursor-pointer"
                >
                  <Trophy className="w-4 h-4 text-[#EAD7A4]" />
                  <span>Confirm Official Top 3 Winners</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportWinnersCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Winners Sheet</span>
                </button>
              </div>
            </div>

            {visibleCategories.map((cat) => {
              const winners = top3ByCategory.get(cat.num) ?? [];
              return (
                <div key={cat.num} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="p-4 bg-[#0F1D3A] text-white flex items-center justify-between">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-[#EAD7A4]">
                        Category {cat.num} · {cat.ks} ({cat.years})
                      </p>
                      <h3 className="font-serif text-lg font-bold">{cat.name}</h3>
                    </div>
                    <Trophy className="w-5 h-5 text-[#EAD7A4]" />
                  </div>

                  {winners.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
                      {winners.map((entry, idx) => {
                        const sub = entry.submission;
                        const medalLabel =
                          idx === 0
                            ? '1st Place · Gold Winner'
                            : idx === 1
                              ? '2nd Place · Silver Winner'
                              : '3rd Place · Bronze Winner';
                        const medalColor =
                          idx === 0
                            ? 'text-[#A87B0A]'
                            : idx === 1
                              ? 'text-slate-600'
                              : 'text-amber-800';
                        const schoolName =
                          NEWTON_SCHOOLS.find((s) => s.code === sub.campusCode)?.name ||
                          sub.campusCode;

                        return (
                          <div key={sub.id} className="p-5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 text-xs font-bold ${medalColor}`}
                              >
                                <Medal className="w-4 h-4" />
                                <span>{medalLabel}</span>
                              </span>
                              <span className="font-mono text-sm font-bold text-[#0F1D3A] tabular-nums">
                                {entry.r2Average ?? entry.r1Average ?? '—'}/100
                              </span>
                            </div>
                            <h4 className="font-serif text-base font-bold text-[#0F1D3A]">
                              {sub.pupilName}
                            </h4>
                            <p className="text-xs text-slate-600">
                              {schoolName} ({sub.campusCode}) · {sub.questId}
                            </p>
                            <p className="text-xs font-medium text-slate-800 truncate">
                              {sub.projectTitle || sub.standardFilename}
                            </p>
                            <div className="pt-2 flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100">
                              <span>
                                R1: {entry.r1Average ?? '—'} · Final: {entry.r2Average ?? '—'}
                              </span>
                              {isSafeHttpUrl(sub.projectUrl) && (
                                <a
                                  href={sub.projectUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-semibold text-[#0F1D3A] hover:text-[#A87B0A] underline"
                                >
                                  Open Project
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="p-6 text-xs text-slate-500">
                      No Top 5 finalists advanced for Category {cat.num} yet.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmState?.open)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        items={confirmState?.items}
        confirmLabel={confirmState?.confirmLabel ?? 'Confirm'}
        busy={confirmBusy}
        onConfirm={async () => {
          if (!confirmState) return;
          setConfirmBusy(true);
          try {
            await confirmState.action();
            setConfirmState(null);
          } finally {
            setConfirmBusy(false);
          }
        }}
        onCancel={() => setConfirmState(null)}
      />

      <ChangePasswordModal
        open={changePwOpen}
        onClose={() => setChangePwOpen(false)}
        accountLabel={facultyProfile?.email || user?.email || 'Judge Account'}
      />
    </div>
  );
}
