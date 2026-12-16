import { useState } from 'react';
import { CheckCircle2, FlipHorizontal2, Phone, ShieldCheck, User } from 'lucide-react';
import { LANDMARKS, NEWTON_SCHOOLS, QUESTS } from '../data/competitionData';
import { OFFICIAL_MICROSOFT_EMAIL } from '../contexts/AuthContext';
import { LOGO_MARK, SCHOOL_LOGO_NIS } from '../lib/brandAssets';
import type { WitnessStatus } from '../types/portal';

export interface WitnessIdCardProps {
  serial: string;
  pupilName: string;
  yearGroup: string;
  keyStage: string;
  campusCode: string;
  categoryNum: number;
  questId: string;
  photoDataUrl?: string;
  parentName?: string;
  parentPhone?: string;
  status?: WitnessStatus;
  reviewedBy?: string;
  batchLabel?: string;
  side?: 'front' | 'back' | 'duplex';
  interactiveFlip?: boolean;
  showLanyardSlot?: boolean;
  showCropMarks?: boolean;
  compact?: boolean;
}

const STATUS_META: Record<
  WitnessStatus,
  { label: string; colorClass: string }
> = {
  submitted: { label: 'PENDING REVIEW', colorClass: 'text-amber-700' },
  revision_requested: { label: 'REVISION NEEDED', colorClass: 'text-rose-700' },
  verified: { label: 'VERIFIED PARTICIPANT', colorClass: 'text-emerald-700' },
  printed: { label: 'ISSUED · LAMINATED', colorClass: 'text-[#0F1D3A]' },
  dispatched: { label: 'DISPATCHED', colorClass: 'text-emerald-800' },
};

function CropMarksOverlay() {
  return (
    <>
      <span aria-hidden="true" className="pointer-events-none absolute -top-2 -left-2 w-2.5 h-2.5 border-t border-l border-slate-500" />
      <span aria-hidden="true" className="pointer-events-none absolute -top-2 -right-2 w-2.5 h-2.5 border-t border-r border-slate-500" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-2 -left-2 w-2.5 h-2.5 border-b border-l border-slate-500" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-2 -right-2 w-2.5 h-2.5 border-b border-r border-slate-500" />
    </>
  );
}

export function WitnessIdCard({
  serial,
  pupilName,
  yearGroup,
  keyStage,
  campusCode,
  categoryNum,
  questId,
  photoDataUrl,
  parentName,
  parentPhone,
  status,
  reviewedBy,
  batchLabel,
  side = 'front',
  interactiveFlip = false,
  showLanyardSlot = true,
  showCropMarks = false,
  compact = false,
}: WitnessIdCardProps) {
  const [activeFace, setActiveFace] = useState<'front' | 'back'>(side === 'back' ? 'back' : 'front');

  const school = NEWTON_SCHOOLS.find((s) => s.code === campusCode);
  const quest = QUESTS.find((q) => q.id === questId);
  const landmark = LANDMARKS.find((l) => l.code === quest?.witness);
  const displaySerial = serial || 'WIT-2027-PREVIEW';
  const statusInfo = status ? STATUS_META[status] : null;
  const isApproved = status === 'verified' || status === 'printed' || status === 'dispatched';

  const initials = (pupilName || 'NW')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const renderFront = () => (
    <div
      dir="ltr"
      className={`relative bg-[#FDFBF7] border border-[#0F1D3A]/30 rounded-xl overflow-hidden text-left select-none flex flex-col justify-between shadow-sm ${
        compact ? 'w-full' : 'w-full max-w-[420px]'
      }`}
    >
      {/* Top Diplomatic Navy Header with Dual Crests */}
      <div className="relative bg-[#0F1D3A] text-white px-4 pt-3 pb-2.5">
        {showLanyardSlot && (
          <div className="flex justify-center mb-2">
            <span
              aria-hidden="true"
              className="block w-12 h-2 rounded-full bg-white/95 border border-slate-400/70"
            />
          </div>
        )}
        <div className="flex items-center justify-between gap-2.5">
          <div className="w-9 h-9 rounded-md bg-[#FDFBF7] border border-[#C99A2E] p-0.5 flex items-center justify-center shrink-0">
            <img
              src={LOGO_MARK}
              alt="The Witnesses Crest"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>

          <div className="min-w-0 flex-1 text-center">
            <p className="text-[8.5px] tracking-[0.14em] uppercase text-[#EAD7A4] font-semibold truncate">
              The 5th Annual Computing Competition
            </p>
            <p className="font-serif text-[14px] font-bold tracking-tight text-white leading-tight mt-0.5">
              OFFICIAL STUDENT WITNESS ID
            </p>
            <p className="text-[8px] text-slate-300 truncate mt-0.5">
              Hosted by Newton International School West Bay
            </p>
          </div>

          <div className="w-9 h-9 rounded-md bg-white border border-[#C99A2E]/90 p-0.5 flex items-center justify-center shrink-0">
            <img
              src={SCHOOL_LOGO_NIS}
              alt="Newton International School West Bay"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
        </div>
      </div>

      {/* Heritage Gold Foil Accent Rule */}
      <div className="h-[3px] w-full bg-gradient-to-r from-[#8C6508] via-[#EAD7A4] to-[#8C6508]" />

      {/* Archival Ivory Identity Body (Visual Identification — Zero Barcodes) */}
      <div className={`relative ${compact ? 'p-3' : 'p-4'} flex items-stretch gap-3.5 bg-[#FDFBF7]`}>
        {/* Subtle Architectural Guilloché Lattice */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.045]"
        >
          <defs>
            <pattern id={`geo-${displaySerial}`} width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M12 0 L24 12 L12 24 L0 12 Z" fill="none" stroke="#0F1D3A" strokeWidth="0.8" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#geo-${displaySerial})`} />
        </svg>

        {/* Left Portrait & Readable ID Column */}
        <div className="relative shrink-0 flex flex-col items-center gap-1.5 z-10">
          <div
            className={`${
              compact ? 'w-[78px] h-[98px]' : 'w-[92px] h-[116px]'
            } rounded-lg p-[2px] bg-gradient-to-b from-[#C99A2E] via-[#EAD7A4] to-[#8C6508]`}
          >
            <div className="w-full h-full rounded-[6px] bg-[#EEF2F7] overflow-hidden flex flex-col items-center justify-center relative">
              {photoDataUrl ? (
                <img
                  src={photoDataUrl}
                  alt={pupilName || 'Student portrait'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-400">
                  <User className="w-7 h-7" />
                  <span className="font-serif text-[10px] font-bold text-[#0F1D3A]/60 mt-0.5">
                    {initials || 'ID'}
                  </span>
                </div>
              )}
              {quest?.witness && (
                <span className="absolute bottom-1 right-1 bg-[#0F1D3A]/90 text-[#EAD7A4] font-mono text-[8px] font-bold px-1.5 py-0.5 rounded">
                  {quest.witness}
                </span>
              )}
            </div>
          </div>

          <div className="text-center leading-tight">
            <p className="font-mono text-[8.5px] font-bold text-[#0F1D3A] tracking-wider tabular-nums">
              {displaySerial}
            </p>
            <p className="text-[7.5px] uppercase tracking-widest text-[#8C6508] font-semibold mt-0.5">
              2026–2027 Season
            </p>
          </div>
        </div>

        {/* Right Identity Details */}
        <div className="relative z-10 min-w-0 flex-1 flex flex-col justify-between gap-2">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[8.5px] uppercase tracking-[0.14em] text-[#8C6508] font-semibold">
                Official Student Participant
              </p>
              {isApproved && (
                <span className="inline-flex items-center gap-0.5 text-[8.5px] font-bold text-emerald-700 shrink-0">
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  VERIFIED
                </span>
              )}
            </div>
            <p className="font-serif text-[15px] font-bold text-[#0F1D3A] leading-snug break-words line-clamp-2 mt-0.5">
              {pupilName || 'Student Full Name'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] pt-1.5 border-t border-slate-200/90">
            <div className="min-w-0">
              <p className="text-[8px] uppercase tracking-wider text-slate-500 font-semibold">School</p>
              <p className="font-semibold text-[#0F1D3A] leading-snug break-words line-clamp-2 mt-0.5">
                {school?.name ?? campusCode}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[8px] uppercase tracking-wider text-slate-500 font-semibold">Year & Stage</p>
              <p className="font-semibold text-[#0F1D3A] tabular-nums leading-snug break-words mt-0.5">
                {yearGroup || 'Year'} · {keyStage}
              </p>
            </div>
          </div>

          <div className="pt-1.5 border-t border-slate-200/90">
            <p className="text-[8px] uppercase tracking-wider text-slate-500 font-semibold">
              Heritage Quest · Category {categoryNum}
            </p>
            <p className="text-[11px] font-semibold text-[#0F1D3A] leading-snug break-words line-clamp-2 mt-0.5">
              {questId} {quest ? `— ${quest.title}` : ''}
            </p>
            {landmark && (
              <p className="text-[9.5px] text-slate-600 leading-snug break-words line-clamp-2 mt-0.5">
                Landmark: {landmark.name}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Institutional Identification Footer Strip */}
      <div className="bg-[#0F1D3A]/[0.05] border-t border-slate-200 px-4 py-2 flex items-center justify-between gap-2 text-[9px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F1D3A] truncate">
          <ShieldCheck className="w-3.5 h-3.5 text-[#B8860B] shrink-0" />
          <span>Cultural Research ID · QNL · NMoQ · QNT</span>
        </span>
        {statusInfo && (
          <span className={`font-mono font-bold tracking-wide shrink-0 ${statusInfo.colorClass}`}>
            {statusInfo.label}
          </span>
        )}
      </div>
    </div>
  );

  const renderBack = () => (
    <div
      dir="ltr"
      className={`relative bg-[#FDFBF7] border border-[#0F1D3A]/30 rounded-xl overflow-hidden text-left select-none flex flex-col justify-between shadow-sm ${
        compact ? 'w-full' : 'w-full max-w-[420px]'
      }`}
    >
      {/* Back Header */}
      <div className="bg-[#0F1D3A] text-white px-4 pt-3 pb-2.5">
        {showLanyardSlot && (
          <div className="flex justify-center mb-2">
            <span
              aria-hidden="true"
              className="block w-12 h-2 rounded-full bg-white/95 border border-slate-400/70"
            />
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <p className="text-[9.5px] font-semibold tracking-[0.12em] uppercase text-[#EAD7A4]">
            Student Identification & Safeguarding
          </p>
          <p className="font-mono text-[9.5px] text-slate-200 tabular-nums">{displaySerial}</p>
        </div>
      </div>
      <div className="h-[2.5px] w-full bg-gradient-to-r from-[#8C6508] via-[#EAD7A4] to-[#8C6508]" />

      {/* Back Body (No QR Code — Clean Official Identification & Host Seal) */}
      <div className={`${compact ? 'p-3' : 'p-4'} space-y-3 text-[10px] text-slate-700 flex-1`}>
        <ul className="space-y-1.5 leading-snug text-[9.5px]">
          <li>
            <strong className="text-[#0F1D3A]">1. Official Identification:</strong> This card identifies the student named on the reverse as a registered participant of <em>The 5th Annual Computing Competition</em>.
          </li>
          <li>
            <strong className="text-[#0F1D3A]">2. Supervised Cultural Visits:</strong> Valid for parent- or school-supervised heritage visits to Qatar National Library (QNL), National Museum of Qatar (NMoQ), and Qatar National Theatre (QNT).
          </li>
          <li>
            <strong className="text-[#0F1D3A]">3. Conduct & Academic Integrity:</strong> Please wear visibly during venue visits and uphold 100% original student authorship.
          </li>
        </ul>

        {/* Emergency Guardian & Host School Strip */}
        <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-slate-200">
          <div className="bg-white border border-slate-200 rounded-lg p-2.5 min-w-0">
            <p className="text-[8px] uppercase tracking-wider text-slate-500 font-semibold">
              Parent / Emergency Contact
            </p>
            <p className="text-[10.5px] font-bold text-[#0F1D3A] leading-snug break-words line-clamp-2 mt-1">
              {parentName || 'Registered Parent / Guardian'}
            </p>
            <p className="font-mono text-[9.5px] text-slate-700 inline-flex items-center gap-1 mt-1 tabular-nums break-all">
              <Phone className="w-2.5 h-2.5 text-[#B8860B] shrink-0" />
              <span>{parentPhone || '+974 (On File)'}</span>
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-2.5 flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-md border border-[#C99A2E]/60 bg-[#FDFBF7] p-0.5 flex items-center justify-center shrink-0">
              <img
                src={SCHOOL_LOGO_NIS}
                alt="Newton International School West Bay"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[7.5px] uppercase tracking-wider text-[#8C6508] font-semibold">
                Competition Host
              </p>
              <p className="text-[9.5px] font-bold text-[#0F1D3A] leading-tight mt-0.5">
                Newton International School West Bay
              </p>
              <p className="text-[8px] text-slate-600 leading-snug break-words mt-0.5">
                {reviewedBy ? `Verified by ${reviewedBy}` : 'Doha, State of Qatar'}
              </p>
              {batchLabel && (
                <p className="font-mono text-[7.5px] text-[#8C6508] mt-0.5 break-words">{batchLabel}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Back Footer */}
      <div className="bg-[#0F1D3A]/[0.05] border-t border-slate-200 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[8px] text-slate-600">
        <span className="leading-snug">If found, return to any Newton Group school reception in Doha.</span>
        <span className="font-mono text-[#0F1D3A] shrink-0">{OFFICIAL_MICROSOFT_EMAIL}</span>
      </div>
    </div>
  );

  // Duplex Fold-Over Lanyard Sheet (Front + Fold Guide + Back side-by-side)
  if (side === 'duplex') {
    return (
      <div className="relative inline-block w-full">
        {showCropMarks && <CropMarksOverlay />}
        <div className="grid grid-cols-2 items-stretch border border-dashed border-slate-400 rounded-xl p-1.5 bg-white gap-0">
          <div className="pe-1.5">{renderFront()}</div>
          <div className="ps-1.5 border-s border-dashed border-slate-400">{renderBack()}</div>
        </div>
      </div>
    );
  }

  const currentSide = interactiveFlip ? activeFace : side;

  return (
    <div className="space-y-2.5 w-full">
      {interactiveFlip && (
        <div className="no-print flex items-center justify-between gap-2 max-w-[420px]">
          <div className="inline-flex items-center p-0.5 bg-[#F4F7FB] border border-slate-200 rounded-lg text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setActiveFace('front')}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                activeFace === 'front'
                  ? 'bg-[#0F1D3A] text-white'
                  : 'text-slate-600 hover:text-[#0F1D3A]'
              }`}
            >
              Front Face
            </button>
            <button
              type="button"
              onClick={() => setActiveFace('back')}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                activeFace === 'back'
                  ? 'bg-[#0F1D3A] text-white'
                  : 'text-slate-600 hover:text-[#0F1D3A]'
              }`}
            >
              Back & Safeguards
            </button>
          </div>
          <button
            type="button"
            onClick={() => setActiveFace((f) => (f === 'front' ? 'back' : 'front'))}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5 text-[#B8860B]" />
            <span>Flip Card</span>
          </button>
        </div>
      )}

      <div className="relative inline-block w-full">
        {showCropMarks && <CropMarksOverlay />}
        {currentSide === 'back' ? renderBack() : renderFront()}
      </div>
    </div>
  );
}
