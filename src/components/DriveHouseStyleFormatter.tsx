import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Loader2,
  Palette,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  DEFAULT_PHASES,
  OFFICIAL_RESOURCES,
  type PhaseItem,
} from '../data/competitionData';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from './Toast';
import { ConfirmDialog, GoogleSignInButton } from './ConfirmDialog';
import {
  formatWorkspaceLinkWithHouseStyle,
  parseGoogleWorkspaceUrl,
  type FormatFileSummary,
  type HouseStyleOptions,
  type WorkspaceFileKind,
} from '../lib/googleDocsHouseStyle';
import { OFFICIAL_DRIVE_IDS } from '../lib/driveDocumentRepair';
import type { SupplementaryResourceRecord } from '../types/portal';

interface FormatterTarget {
  id: string;
  title: string;
  audience: string;
  url: string;
  kind: WorkspaceFileKind;
  fileId: string;
  source: 'official' | 'supplementary' | 'custom';
}

type ItemStatus =
  | { state: 'idle' }
  | { state: 'working' }
  | { state: 'done'; summary: FormatFileSummary }
  | { state: 'error'; message: string };

interface DriveHouseStyleFormatterProps {
  extraResources?: SupplementaryResourceRecord[];
  phases?: PhaseItem[];
  compactHeader?: boolean;
}

function getAuditHintForFile(fileId: string): string | null {
  switch (fileId) {
    case OFFICIAL_DRIVE_IDS.DOC_01:
      return 'Removes 7 duplicate tables & collided drafts, fixes Q14, syncs 6-document suite, 10 schools & Responsible AI policy.';
    case OFFICIAL_DRIVE_IDS.DOC_02:
      return 'Removes stray |---|---| markdown, updates Responsible AI Literacy & small-team rules, syncs Student Hub upload path & 2027 dates.';
    case OFFICIAL_DRIVE_IDS.DOC_03:
      return 'Expands 6-school checklist to all 10 Newton Group schools, fixes NBSBC→NBAB, updates WIT-2027 serials & Responsible AI clause.';
    case OFFICIAL_DRIVE_IDS.DOC_04:
      return 'Fixes all &amp; HTML entities, expands school list to all 10 schools, updates KS1–KS4 AI disclosure wording & 2027 dates.';
    case OFFICIAL_DRIVE_IDS.DOC_05:
      return 'Removes stray markdown, expands full school names, updates NISWB/EXEC/2027 letters, WIT-2027 lanyard & Responsible AI audit.';
    case OFFICIAL_DRIVE_IDS.SHEET_06:
      return 'Rebuilds into 4 official 2027 tabs (removes 2025/KS5 rows), live SUM/Mastery/Rank formulas, QAR 10,800 purse & 54-quest reference.';
    default:
      return null;
  }
}

export function DriveHouseStyleFormatter({
  extraResources = [],
  phases,
  compactHeader = false,
}: DriveHouseStyleFormatterProps) {
  const { driveAccessToken, connectGoogleDrive, signingIn } = useAuth();
  const { showToast } = useToast();

  const [customLinks, setCustomLinks] = useState<FormatterTarget[]>([]);
  const [newUrlInput, setNewUrlInput] = useState('');
  const [newTitleInput, setNewTitleInput] = useState('');

  const allTargets = useMemo<FormatterTarget[]>(() => {
    const seen = new Set<string>();
    const list: FormatterTarget[] = [];

    // Order official packs 01 -> 06 for intuitive admin review
    const orderedOfficial = [...OFFICIAL_RESOURCES].sort((a, b) => a.title.localeCompare(b.title));

    for (const r of orderedOfficial) {
      const parsed = parseGoogleWorkspaceUrl(r.driveUrl);
      if (parsed && !seen.has(parsed.fileId)) {
        seen.add(parsed.fileId);
        list.push({
          id: r.id,
          title: r.title,
          audience: r.audience,
          url: r.driveUrl,
          kind: parsed.kind,
          fileId: parsed.fileId,
          source: 'official',
        });
      }
    }

    for (const r of extraResources) {
      const parsed = parseGoogleWorkspaceUrl(r.driveUrl);
      if (parsed && !seen.has(parsed.fileId)) {
        seen.add(parsed.fileId);
        list.push({
          id: r.id,
          title: r.title,
          audience: r.audience,
          url: r.driveUrl,
          kind: parsed.kind,
          fileId: parsed.fileId,
          source: 'supplementary',
        });
      }
    }

    for (const c of customLinks) {
      if (!seen.has(c.fileId)) {
        seen.add(c.fileId);
        list.push(c);
      }
    }

    return list;
  }, [extraResources, customLinks]);

  const [deselectedIds, setDeselectedIds] = useState<Record<string, boolean>>({});
  const [statuses, setStatuses] = useState<Record<string, ItemStatus>>({});
  const [options, setOptions] = useState<HouseStyleOptions>({
    repairContentAndPolicies: true,
    rebuildCorruptedFiles: true,
    populate2027Dates: true,
    applyTypographyAndTables: true,
    applyLetterheadAndHeaderFooter: true,
    syncInstitutionalWording: true,
  });

  const [runningBatch, setRunningBatch] = useState(false);
  const [pendingTargets, setPendingTargets] = useState<FormatterTarget[] | null>(null);

  const selectedTargets = useMemo(
    () => allTargets.filter((item) => !deselectedIds[item.fileId]),
    [allTargets, deselectedIds],
  );

  const toggleSelect = (fileId: string) => {
    setDeselectedIds((prev) => ({ ...prev, [fileId]: !prev[fileId] }));
  };

  const handleSelectAll = () => setDeselectedIds({});
  const handleSelectNone = () => {
    const map: Record<string, boolean> = {};
    allTargets.forEach((t) => {
      map[t.fileId] = true;
    });
    setDeselectedIds(map);
  };

  const handleAddCustomLink = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseGoogleWorkspaceUrl(newUrlInput);
    if (!parsed) {
      showToast(
        'Please paste a valid Google Docs or Google Sheets link (docs.google.com/document/d/... or /spreadsheets/d/...).',
        'error',
      );
      return;
    }
    if (allTargets.some((t) => t.fileId === parsed.fileId)) {
      showToast('That Google file is already in the list.', 'info');
      setNewUrlInput('');
      setNewTitleInput('');
      return;
    }
    const label =
      newTitleInput.trim() ||
      (parsed.kind === 'doc' ? 'Additional Google Document' : 'Additional Google Spreadsheet');
    setCustomLinks((prev) => [
      ...prev,
      {
        id: `custom-${parsed.fileId}`,
        title: label,
        audience: 'CUSTOM',
        url: parsed.url,
        kind: parsed.kind,
        fileId: parsed.fileId,
        source: 'custom',
      },
    ]);
    setNewUrlInput('');
    setNewTitleInput('');
    showToast('Added Google file to sync queue.', 'success');
  };

  const handleConnectWorkspace = async () => {
    try {
      const token = await connectGoogleDrive();
      if (token) {
        showToast(
          'Google Docs & Google Sheets connected. You can now clean, fix, and style all linked files.',
          'success',
        );
      } else {
        showToast('Could not receive a Google access token. Please try again.', 'error');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.',
        'error',
      );
    }
  };

  const requestFormat = (targets: FormatterTarget[]) => {
    if (targets.length === 0) {
      showToast('Select at least one Google Doc or Sheet to update.', 'error');
      return;
    }
    if (
      !options.repairContentAndPolicies &&
      !options.rebuildCorruptedFiles &&
      !options.populate2027Dates &&
      !options.applyTypographyAndTables &&
      !options.applyLetterheadAndHeaderFooter &&
      !options.syncInstitutionalWording
    ) {
      showToast('Enable at least one repair or formatting option before continuing.', 'error');
      return;
    }
    setPendingTargets(targets);
  };

  const executeFormatTargets = async (targets: FormatterTarget[]) => {
    setPendingTargets(null);
    let token = driveAccessToken;
    if (!token) {
      try {
        token = await connectGoogleDrive();
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Google authorisation is required to edit files.',
          'error',
        );
        return;
      }
    }
    if (!token) {
      showToast('Please connect Google Docs & Sheets first.', 'error');
      return;
    }

    setRunningBatch(true);
    let successCount = 0;
    let errorCount = 0;

    const runOptions: HouseStyleOptions = {
      ...options,
      phases: phases && phases.length >= 9 ? phases : DEFAULT_PHASES,
    };

    for (const target of targets) {
      setStatuses((prev) => ({ ...prev, [target.fileId]: { state: 'working' } }));
      try {
        const summary = await formatWorkspaceLinkWithHouseStyle(
          token,
          target.url,
          target.title,
          runOptions,
        );
        setStatuses((prev) => ({
          ...prev,
          [target.fileId]: { state: 'done', summary },
        }));
        successCount++;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Could not update this Google Drive file.';
        setStatuses((prev) => ({
          ...prev,
          [target.fileId]: { state: 'error', message: msg },
        }));
        errorCount++;
      }
    }

    setRunningBatch(false);
    if (errorCount === 0) {
      showToast(
        `Cleaned, fixed & synced ${successCount} Google Drive file${successCount === 1 ? '' : 's'} successfully.`,
        'success',
      );
    } else if (successCount > 0) {
      showToast(
        `Updated ${successCount} file(s); ${errorCount} needed Editor access or re-connecting Google permissions.`,
        'info',
      );
    } else {
      showToast(
        'Could not update the selected files. Click "Reconnect Google Permissions" and make sure you are signed in with Editor access.',
        'error',
      );
    }
  };

  const formattedCount = allTargets.filter((t) => statuses[t.fileId]?.state === 'done').length;

  const confirmDescription = useMemo(() => {
    if (!pendingTargets) return '';
    const includesDoc01 =
      options.rebuildCorruptedFiles &&
      pendingTargets.some((t) => t.fileId === OFFICIAL_DRIVE_IDS.DOC_01);
    const includesSheet06 =
      options.rebuildCorruptedFiles &&
      pendingTargets.some((t) => t.fileId === OFFICIAL_DRIVE_IDS.SHEET_06);

    const parts: string[] = [];
    if (options.repairContentAndPolicies) {
      parts.push(
        'fix broken &amp; entities and |---| markdown, expand Docs 03 & 04 to all 10 Newton Group schools, enforce full school names, switch to the Responsible AI Literacy & small-team policy, and sync WIT-2027 serials',
      );
    }
    if (includesDoc01) {
      parts.push(
        'replace the duplicated multi-draft body of Doc 01 with a single clean 2026–2027 Master Faculty Reference Manual',
      );
    }
    if (includesSheet06) {
      parts.push(
        'rebuild Sheet 06 into 4 official 2027 tabs (Adjudication 2027 with live formulas & KS1–KS4 validation, Witness ID Registry, QAR 10,800 Prize Purse, and 54-Quest Reference)',
      );
    }
    if (options.populate2027Dates) {
      parts.push('populate the confirmed Jan–Apr 2027 schedule dates in place of [INSERT NEW DATE]');
    }
    if (options.applyTypographyAndTables || options.applyLetterheadAndHeaderFooter) {
      parts.push(
        'apply Deep Heritage Navy & Gold branding, Playfair Display / Plus Jakarta Sans typography, Warm Cream tables, and A4 headers/footers',
      );
    }
    return `This will directly modify the selected Google Drive files to ${parts.join('; ')}. Google Drive keeps automatic Version History so you can inspect or restore earlier versions at any time.`;
  }, [pendingTargets, options]);

  return (
    <section className="bg-white border border-[#C99A2E]/45 rounded-xl overflow-hidden shadow-xs">
      {/* Header Band */}
      <div
        className={`bg-[#0F1D3A] text-white ${
          compactHeader ? 'px-5 py-4' : 'px-6 py-5'
        } flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#C99A2E]`}
      >
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-wider text-[#EAD7A4]">
            <Wrench className="w-3.5 h-3.5" />
            <span>GOOGLE DRIVE REPAIR, POLICY SYNC &amp; HOUSE STYLER</span>
          </div>
          <h2 className="font-serif text-lg sm:text-xl font-bold text-white">
            Clean, Fix &amp; Sync All 6 Official Competition Drive Files
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Repairs every audited inconsistency directly inside your Google Docs and Google Sheet —
            removing Doc 01 duplicate tables, rebuilding Sheet 06 for 2027 (KS1–KS4, all 10 Newton
            Group schools, live formulas &amp; QAR 10,800 prize purse), expanding Docs 03 &amp; 04
            to all 10 schools, fixing <span className="font-mono">&amp;amp;</span> and stray
            markdown, syncing the Responsible AI Literacy policy, and applying unified Navy &amp;
            Gold house styling.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!driveAccessToken ? (
            <GoogleSignInButton
              label={signingIn ? 'Connecting...' : 'Connect Google Docs & Sheets'}
              disabled={signingIn || runningBatch}
              onClick={() => void handleConnectWorkspace()}
            />
          ) : (
            <button
              type="button"
              disabled={signingIn || runningBatch}
              onClick={() => void handleConnectWorkspace()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#EAD7A4] border border-[#C99A2E]/60 rounded-lg hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reconnect Google Permissions</span>
            </button>
          )}
        </div>
      </div>

      {/* Repair & Formatting Options */}
      <div className="p-5 sm:p-6 space-y-5">
        {/* Row 1: Content Audit Repairs & 2027 Sync */}
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#8C6508] mb-2">
            1. Audit Fixes &amp; 2027 Portal Synchronisation
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[#C99A2E]/45 bg-[#FAF6EC] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(options.repairContentAndPolicies)}
                onChange={(e) =>
                  setOptions((prev) => ({
                    ...prev,
                    repairContentAndPolicies: e.target.checked,
                  }))
                }
                className="mt-0.5 accent-[#0F1D3A]"
              />
              <div>
                <p className="text-xs font-bold text-[#0F1D3A] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#8C6508]" />
                  <span>Fix Content, 10 Schools &amp; AI Policy</span>
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  Fixes <span className="font-mono">&amp;amp;</span>, removes{' '}
                  <span className="font-mono">|---|</span>, expands Docs 03–04 to all 10 Newton
                  schools, applies full school names, WIT-2027 serials &amp; Responsible AI
                  Literacy.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[#C99A2E]/45 bg-[#FAF6EC] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(options.rebuildCorruptedFiles)}
                onChange={(e) =>
                  setOptions((prev) => ({
                    ...prev,
                    rebuildCorruptedFiles: e.target.checked,
                  }))
                }
                className="mt-0.5 accent-[#0F1D3A]"
              />
              <div>
                <p className="text-xs font-bold text-[#0F1D3A] flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-[#8C6508]" />
                  <span>Rebuild Doc 01 &amp; Sheet 06 Cleanly</span>
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  Replaces Doc 01’s duplicated drafts with one clean manual &amp; rebuilds Sheet 06
                  into 4 live-formula 2027 tabs (KS1–KS4, no KS5, QAR 10,800 purse).
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[#C99A2E]/45 bg-[#FAF6EC] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(options.populate2027Dates)}
                onChange={(e) =>
                  setOptions((prev) => ({
                    ...prev,
                    populate2027Dates: e.target.checked,
                  }))
                }
                className="mt-0.5 accent-[#0F1D3A]"
              />
              <div>
                <p className="text-xs font-bold text-[#0F1D3A] flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-[#8C6508]" />
                  <span>Populate Confirmed 2027 Dates</span>
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  Replaces <span className="font-mono">[INSERT NEW DATE]</span> with your live
                  Jan–Apr 2027 schedule (uncheck to keep placeholders until SLT locks dates).
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* Row 2: Visual House Styling */}
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            2. Visual House Styling (Deep Heritage Navy &amp; Gold)
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
              <input
                type="checkbox"
                checked={options.applyTypographyAndTables}
                onChange={(e) =>
                  setOptions((prev) => ({ ...prev, applyTypographyAndTables: e.target.checked }))
                }
                className="mt-0.5 accent-[#0F1D3A]"
              />
              <div>
                <p className="text-xs font-bold text-[#0F1D3A] flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-[#0F1D3A]" />
                  <span>Typography, Colours &amp; Tables</span>
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Playfair Display headings, Plus Jakarta Sans prose, Navy table headers &amp; Warm
                  Cream alternating rows.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
              <input
                type="checkbox"
                checked={options.applyLetterheadAndHeaderFooter}
                onChange={(e) =>
                  setOptions((prev) => ({
                    ...prev,
                    applyLetterheadAndHeaderFooter: e.target.checked,
                  }))
                }
                className="mt-0.5 accent-[#0F1D3A]"
              />
              <div>
                <p className="text-xs font-bold text-[#0F1D3A]">
                  A4 Letterhead, Header &amp; Footer
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Sets A4 portrait margins and applies the Newton International School West Bay
                  letterhead, header &amp; footer.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
              <input
                type="checkbox"
                checked={options.syncInstitutionalWording}
                onChange={(e) =>
                  setOptions((prev) => ({ ...prev, syncInstitutionalWording: e.target.checked }))
                }
                className="mt-0.5 accent-[#0F1D3A]"
              />
              <div>
                <p className="text-xs font-bold text-[#0F1D3A]">Sync Official E-mail Label</p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Standardises contact labels to &ldquo;Official E-mail:&rdquo; across all docs and
                  workbook tabs.
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-[#0F1D3A]">
              {selectedTargets.length} of {allTargets.length} Google files selected
            </span>
            {formattedCount > 0 && (
              <span className="font-semibold text-emerald-700">
                · {formattedCount} synced this session
              </span>
            )}
            <button
              type="button"
              onClick={handleSelectAll}
              className="text-[#8C6508] hover:underline font-semibold cursor-pointer"
            >
              Select all
            </button>
            <button
              type="button"
              onClick={handleSelectNone}
              className="text-slate-500 hover:underline font-semibold cursor-pointer"
            >
              Clear
            </button>
          </div>

          <button
            type="button"
            disabled={runningBatch || selectedTargets.length === 0}
            onClick={() => requestFormat(selectedTargets)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F1D3A] text-white text-xs font-semibold hover:bg-[#172A52] transition-colors disabled:opacity-50 cursor-pointer"
          >
            {runningBatch ? (
              <Loader2 className="w-4 h-4 text-[#EAD7A4] animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4 text-[#EAD7A4]" />
            )}
            <span>
              {runningBatch
                ? 'Cleaning & Syncing Drive Files...'
                : `Clean, Fix & Sync All Selected Files (${selectedTargets.length})`}
            </span>
          </button>
        </div>

        {/* File Checklist */}
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
          {allTargets.map((item) => {
            const isChecked = !deselectedIds[item.fileId];
            const st = statuses[item.fileId] || { state: 'idle' };
            const auditHint = getAuditHintForFile(item.fileId);
            return (
              <div
                key={item.fileId}
                className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    disabled={runningBatch}
                    onChange={() => toggleSelect(item.fileId)}
                    className="mt-1 accent-[#0F1D3A] shrink-0"
                  />
                  <div className="w-8 h-8 rounded-lg bg-[#FAF6EC] border border-[#C99A2E]/40 flex items-center justify-center shrink-0 mt-0.5">
                    {item.kind === 'sheet' ? (
                      <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                    ) : (
                      <FileText className="w-4 h-4 text-[#0F1D3A]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F1D3A] leading-snug">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {item.kind === 'sheet' ? 'Google Sheet' : 'Google Doc'} · {item.audience}
                      {item.source === 'official'
                        ? ' · Official Competition Pack'
                        : item.source === 'supplementary'
                          ? ' · Supplementary Resource'
                          : ' · Added Link'}
                    </p>
                    {auditHint && st.state !== 'done' && (
                      <p className="text-[11px] text-[#7A5908] mt-1 leading-relaxed">
                        {auditHint}
                      </p>
                    )}

                    {st.state === 'done' && (
                      <div className="mt-1.5 flex items-start gap-1.5 text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                        <span>
                          <strong>Synced:</strong> {st.summary.changesApplied.join(' · ')}
                        </span>
                      </div>
                    )}

                    {st.state === 'error' && (
                      <div className="mt-1.5 flex items-start gap-1.5 text-[11px] text-red-800 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-red-700 shrink-0 mt-0.5" />
                        <span>{st.message}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                  <button
                    type="button"
                    disabled={runningBatch}
                    onClick={() => requestFormat([item])}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F1D3A] bg-[#FAF6EC] border border-[#C99A2E]/50 rounded-lg hover:bg-[#F3E9CE] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {st.state === 'working' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#A87B0A]" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[#A87B0A]" />
                    )}
                    <span>
                      {st.state === 'working'
                        ? 'Syncing...'
                        : st.state === 'done'
                          ? 'Re-sync'
                          : 'Fix & Sync'}
                    </span>
                  </button>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <span>Open</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add any other Google Doc / Sheet link */}
        <form
          onSubmit={handleAddCustomLink}
          className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5"
        >
          <div className="flex-1">
            <label className="block text-[11px] font-semibold text-[#0F1D3A] mb-1">
              Have another Google Doc or Sheet link to clean or format?
            </label>
            <input
              type="url"
              value={newUrlInput}
              onChange={(e) => setNewUrlInput(e.target.value)}
              placeholder="Paste https://docs.google.com/document/d/... or /spreadsheets/d/..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:w-48">
            <label className="block text-[11px] font-semibold text-[#0F1D3A] mb-1">
              Label (Optional)
            </label>
            <input
              type="text"
              value={newTitleInput}
              onChange={(e) => setNewTitleInput(e.target.value)}
              placeholder="e.g. Judge Briefing"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F1D3A] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#A87B0A]" />
            <span>Add Link</span>
          </button>
        </form>
      </div>

      {/* Mandatory Explicit Confirmation Dialog before modifying Google Docs / Sheets */}
      <ConfirmDialog
        open={Boolean(pendingTargets)}
        title={
          pendingTargets && pendingTargets.length > 1
            ? `Clean, Fix & Sync ${pendingTargets.length} Google Drive Files?`
            : 'Clean, Fix & Sync Google Drive File?'
        }
        description={confirmDescription}
        items={pendingTargets?.map(
          (t) => `${t.kind === 'sheet' ? '[Sheet]' : '[Doc]'} ${t.title}`,
        )}
        confirmLabel="Confirm & Update Drive Files"
        cancelLabel="Cancel"
        tone="primary"
        busy={runningBatch}
        onConfirm={() => {
          if (pendingTargets) {
            void executeFormatTargets(pendingTargets);
          }
        }}
        onCancel={() => setPendingTargets(null)}
      />
    </section>
  );
}
