import { useEffect, useState } from 'react';
import { Award, Plus, Save, Sparkles, Trash2, Trophy, Users } from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CATEGORIES, NEWTON_SCHOOLS, QUESTS, type KeyStage } from '../data/competitionData';
import { OFFICIAL_MICROSOFT_EMAIL, useAuth } from '../contexts/AuthContext';
import { useToast } from './Toast';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  CampusCoordinatorEntry,
  CoordinatorsConfigDoc,
  ShowcaseConfigDoc,
  ShowcaseWinnerEntry,
  SubmissionRecord,
} from '../types/portal';

interface AdminDirectoryShowcaseManagerProps {
  submissions: SubmissionRecord[];
}

function buildDefaultCoordinators(): Record<string, CampusCoordinatorEntry> {
  const map: Record<string, CampusCoordinatorEntry> = {};
  for (const school of NEWTON_SCHOOLS) {
    map[school.code] = {
      campusCode: school.code,
      coordinatorName:
        school.code === 'NISWB'
          ? 'Mr Mohammed Omar'
          : `${school.name.replace('Newton ', '')} Computing Lead`,
      roleTitle:
        school.code === 'NISWB'
          ? 'Competition Lead & Computing Coordinator'
          : 'Campus Computing Coordinator',
      email: OFFICIAL_MICROSOFT_EMAIL,
      officeHours: 'Sun–Thu · 07:30–14:30',
    };
  }
  return map;
}

export function AdminDirectoryShowcaseManager({
  submissions,
}: AdminDirectoryShowcaseManagerProps) {
  const { user, isFacultyAdmin } = useAuth();
  const { showToast } = useToast();

  // Campus Coordinators state
  const [coordinators, setCoordinators] = useState<Record<string, CampusCoordinatorEntry>>(
    buildDefaultCoordinators,
  );
  const [savingCoordinators, setSavingCoordinators] = useState(false);

  // Hall of Witnesses Showcase state
  const [resultsLive, setResultsLive] = useState(false);
  const [headline, setHeadline] = useState('5th Annual Laureates & Winning Projects (2026–2027)');
  const [headlineAr, setHeadlineAr] = useState('الفائزون والمشاريع الفائزة في المسابقة السنوية الخامسة (2026–2027)');
  const [winners, setWinners] = useState<ShowcaseWinnerEntry[]>([]);
  const [savingShowcase, setSavingShowcase] = useState(false);

  // Add manual showcase entry form
  const [newRank, setNewRank] = useState<ShowcaseWinnerEntry['rank']>('1st');
  const [newPupil, setNewPupil] = useState('');
  const [newCampus, setNewCampus] = useState('NISWB');
  const [newQuestId, setNewQuestId] = useState(QUESTS[0].id);
  const [newTitle, setNewTitle] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [newUrl, setNewUrl] = useState('');

  useEffect(() => {
    let active = true;
    const loadConfigs = async () => {
      try {
        const [coordSnap, showcaseSnap] = await Promise.all([
          getDoc(doc(db, 'config', 'coordinators')),
          getDoc(doc(db, 'config', 'showcase')),
        ]);
        if (!active) return;
        if (coordSnap.exists()) {
          const data = coordSnap.data() as CoordinatorsConfigDoc;
          if (data.entries && typeof data.entries === 'object') {
            setCoordinators((prev) => ({ ...prev, ...data.entries }));
          }
        }
        if (showcaseSnap.exists()) {
          const data = showcaseSnap.data() as ShowcaseConfigDoc;
          setResultsLive(Boolean(data.resultsLive));
          if (data.headline) setHeadline(data.headline);
          if (typeof data.headlineAr === 'string') setHeadlineAr(data.headlineAr);
          if (Array.isArray(data.winners)) setWinners(data.winners);
        }
      } catch {
        // Fallback to defaults if config documents have not been created yet
      }
    };
    void loadConfigs();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveCoordinators = async () => {
    if (!user || !isFacultyAdmin) return;
    setSavingCoordinators(true);
    try {
      const sanitized: Record<string, CampusCoordinatorEntry> = {};
      for (const school of NEWTON_SCHOOLS) {
        const entry = coordinators[school.code];
        sanitized[school.code] = {
          campusCode: school.code,
          coordinatorName: (entry?.coordinatorName || 'Computing Coordinator').trim().slice(0, 100),
          roleTitle: (entry?.roleTitle || 'Campus Computing Coordinator').trim().slice(0, 100),
          email: (entry?.email || OFFICIAL_MICROSOFT_EMAIL).trim().slice(0, 160),
          officeHours: (entry?.officeHours || '').trim().slice(0, 80),
        };
      }
      await setDoc(doc(db, 'config', 'coordinators'), {
        entries: sanitized,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      showToast('Campus Computing Coordinators Directory published live.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'config/coordinators');
    } finally {
      setSavingCoordinators(false);
    }
  };

  const handleAddWinnerEntry = () => {
    if (newPupil.trim().length < 2 || newTitle.trim().length < 2) {
      showToast('Enter student name and project title before adding.', 'error');
      return;
    }
    const q = QUESTS.find((item) => item.id === newQuestId) ?? QUESTS[0];
    const entry: ShowcaseWinnerEntry = {
      id: `win-${Date.now().toString(36)}`,
      edition: '5th',
      rank: newRank,
      pupilName: newPupil.trim().slice(0, 100),
      campusCode: newCampus,
      keyStage: q.ks,
      categoryNum: q.catNum,
      questId: q.id,
      projectTitle: newTitle.trim().slice(0, 140),
      summary: newSummary.trim().slice(0, 280),
      projectUrl: newUrl.trim().slice(0, 400),
    };
    setWinners((prev) => [entry, ...prev]);
    setNewPupil('');
    setNewTitle('');
    setNewSummary('');
    setNewUrl('');
  };

  const handleImportFromJudging = () => {
    const stageToRank: Record<string, ShowcaseWinnerEntry['rank']> = {
      winner_1st: '1st',
      winner_2nd: '2nd',
      winner_3rd: '3rd',
      finalist_top5: 'Finalist',
    };
    const winningSubs = submissions.filter(
      (s) => s.judgingStage && s.judgingStage in stageToRank,
    );
    if (winningSubs.length === 0) {
      showToast('No submissions have been promoted to Finalist or Winner stages yet.', 'info');
      return;
    }
    const existingIds = new Set(winners.map((w) => w.id));
    const imported: ShowcaseWinnerEntry[] = winningSubs
      .filter((s) => !existingIds.has(s.id))
      .map((s) => ({
        id: s.id,
        edition: '5th',
        rank: stageToRank[s.judgingStage!] ?? 'Finalist',
        pupilName: s.pupilName.slice(0, 100),
        campusCode: s.campusCode,
        keyStage: s.keyStage as KeyStage,
        categoryNum: s.categoryNum,
        questId: s.questId,
        projectTitle: (s.projectTitle || s.questId).slice(0, 140),
        summary: s.logbookSummary.slice(0, 240),
        projectUrl: s.projectUrl.slice(0, 400),
      }));

    if (imported.length === 0) {
      showToast('All judged winners are already listed in the Hall of Witnesses.', 'info');
      return;
    }
    setWinners((prev) => [...imported, ...prev].slice(0, 60));
    showToast(`Imported ${imported.length} judged laureate(s). Click Save Showcase to publish.`, 'success');
  };

  const handleSaveShowcase = async () => {
    if (!user || !isFacultyAdmin) return;
    setSavingShowcase(true);
    try {
      await setDoc(doc(db, 'config', 'showcase'), {
        resultsLive,
        headline: headline.trim().slice(0, 180) || '5th Annual Laureates & Winning Projects',
        headlineAr: headlineAr.trim().slice(0, 180),
        winners: winners.slice(0, 60),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      showToast(
        resultsLive
          ? 'Hall of Witnesses published LIVE on the public website!'
          : 'Hall of Witnesses draft saved (hidden until Results Live is enabled).',
        'success',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'config/showcase');
    } finally {
      setSavingShowcase(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Campus Computing Coordinators Directory Manager */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#0F1D3A] flex items-center gap-2">
              <Users className="w-5 h-5 text-[#A87B0A]" />
              <span>Campus Computing Coordinators Directory (All 10 Schools)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Published live inside Section 07 of the Homepage so parents and students always know who to reach at their branch.
            </p>
          </div>
          <button
            type="button"
            disabled={savingCoordinators}
            onClick={() => void handleSaveCoordinators()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#EAD7A4]" />
            <span>{savingCoordinators ? 'Saving...' : 'Publish Coordinators Directory'}</span>
          </button>
        </div>

        <div className="divide-y divide-slate-200">
          {NEWTON_SCHOOLS.map((school) => {
            const entry = coordinators[school.code] ?? {
              campusCode: school.code,
              coordinatorName: '',
              roleTitle: 'Campus Computing Coordinator',
              email: OFFICIAL_MICROSOFT_EMAIL,
              officeHours: '',
            };
            return (
              <div
                key={school.code}
                className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
              >
                <div className="lg:col-span-4">
                  <p className="text-sm font-bold text-[#0F1D3A]">{school.name}</p>
                  <p className="font-mono text-[11px] text-slate-500">{school.code}</p>
                </div>
                <div className="lg:col-span-4">
                  <input
                    type="text"
                    value={entry.coordinatorName}
                    onChange={(e) =>
                      setCoordinators((prev) => ({
                        ...prev,
                        [school.code]: { ...entry, coordinatorName: e.target.value },
                      }))
                    }
                    placeholder="Coordinator Full Name"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="lg:col-span-4">
                  <input
                    type="email"
                    dir="ltr"
                    value={entry.email}
                    onChange={(e) =>
                      setCoordinators((prev) => ({
                        ...prev,
                        [school.code]: { ...entry, email: e.target.value },
                      }))
                    }
                    placeholder={OFFICIAL_MICROSOFT_EMAIL}
                    className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Hall of Witnesses Public Showcase Publisher */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#0F1D3A] flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#A87B0A]" />
              <span>Hall of Witnesses · Public Winners Showcase</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Prepare winners in advance, import promoted finalists from judging, and toggle Results Live on Gala Day.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleImportFromJudging}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D3A] bg-[#FAF6EC] border border-[#C99A2E]/60 rounded-lg hover:bg-[#F3E9CE] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#A87B0A]" />
              <span>Import from Judging</span>
            </button>
            <button
              type="button"
              disabled={savingShowcase}
              onClick={() => void handleSaveShowcase()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[#EAD7A4]" />
              <span>{savingShowcase ? 'Publishing...' : 'Save & Publish Showcase'}</span>
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Publish Live Toggle + Headings */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-[#F8FAFC] border border-slate-200 rounded-xl p-4">
            <label className="md:col-span-4 flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={resultsLive}
                onChange={(e) => setResultsLive(e.target.checked)}
                className="w-4 h-4 accent-[#0F1D3A]"
              />
              <div>
                <p className="text-xs font-bold text-[#0F1D3A]">Publish 5th Annual Results Live</p>
                <p className="text-[11px] text-slate-500">
                  {resultsLive ? 'Visible now in public Hall of Witnesses' : 'Hidden until Gala announcement'}
                </p>
              </div>
            </label>
            <div className="md:col-span-4">
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="English showcase headline"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="md:col-span-4">
              <input
                type="text"
                dir="rtl"
                value={headlineAr}
                onChange={(e) => setHeadlineAr(e.target.value)}
                placeholder="العنوان بالعربية"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Add Winner Form */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <p className="text-xs font-bold text-[#0F1D3A]">Add Winner or Featured Finalist</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <select
                value={newRank}
                onChange={(e) => setNewRank(e.target.value as ShowcaseWinnerEntry['rank'])}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="1st">1st Place (QAR 600)</option>
                <option value="2nd">2nd Place (QAR 400)</option>
                <option value="3rd">3rd Place (QAR 200)</option>
                <option value="Finalist">Finalist</option>
              </select>
              <input
                type="text"
                value={newPupil}
                onChange={(e) => setNewPupil(e.target.value)}
                placeholder="Student Full Name *"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <select
                value={newCampus}
                onChange={(e) => setNewCampus(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {NEWTON_SCHOOLS.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={newQuestId}
                onChange={(e) => setNewQuestId(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {QUESTS.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.id} ({q.ks} Cat {q.catNum})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Winning Project Title *"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                placeholder="Short judge highlight (optional)"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <div className="flex gap-2">
                <input
                  type="url"
                  dir="ltr"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https:// showcase link (optional)"
                  className="flex-1 min-w-0 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddWinnerEntry}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#0F1D3A] rounded-lg hover:bg-[#172A52] shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#EAD7A4]" />
                  <span>Add</span>
                </button>
              </div>
            </div>
          </div>

          {/* Current Winners List */}
          {winners.length > 0 ? (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {winners.map((w) => {
                const school = NEWTON_SCHOOLS.find((s) => s.code === w.campusCode);
                const cat = CATEGORIES.find((c) => c.num === w.categoryNum);
                return (
                  <div key={w.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-[#0F1D3A] flex items-center gap-2">
                        <Award className="w-3.5 h-3.5 text-[#A87B0A] shrink-0" />
                        <span>{w.rank} · {w.pupilName} — {w.projectTitle}</span>
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        {school?.name ?? w.campusCode} · {w.keyStage} {cat?.name ?? ''} ({w.questId})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWinners((prev) => prev.filter((item) => item.id !== w.id))}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label="Remove winner entry"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-500 text-center py-4">
              No 5th Annual winners added yet. Use “Import from Judging” or the form above when ready.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
