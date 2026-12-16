import React from 'react';
import { LOGO_STACKED, NEWTON_GROUP_BLUE_LOGO } from '../lib/brandAssets';

interface OfficialCertificateFrameProps {
  /** Small uppercase overline above the main title */
  superHeader?: string;
  /** Main serif certificate heading (e.g. "Certificate of Official Witness Registration") */
  title: string;
  /** Competition subtitle below title */
  subtitle?: string;
  /** Certificate body content (recipient name, citation, etc.) */
  children: React.ReactNode;
  /** Optional 3-column metadata / signature footer items */
  footerItems?: Array<{
    label: string;
    value: string;
    mono?: boolean;
  }>;
  /** Compact spacing for preview inside A4 packs */
  compact?: boolean;
}

/**
 * Official Heritage Certificate Frame for "The Witnesses — The 5th Annual Computing Competition".
 * Features:
 *  - Newton Group official blue crest (left) & The Witnesses competition emblem (right)
 *  - Architectural Deep Heritage Navy (#0F1D3A) & Heritage Gold (#C99A2E / #EAD7A4) border system
 *  - 45° golden circuit traces, glowing gold-ringed navy nodes, pointed Qatari arch & chevron
 *    flourishes inspired directly by the lines inside The Witnesses competition logo.
 */
export function OfficialCertificateFrame({
  superHeader = 'THE NEWTON GROUP OF SCHOOLS · DOHA, STATE OF QATAR',
  title,
  subtitle = 'THE 5TH ANNUAL COMPUTING COMPETITION · THE WITNESSES (2027)',
  children,
  footerItems,
  compact = false,
}: OfficialCertificateFrameProps) {
  return (
    <div
      className={`relative mx-auto max-w-4xl bg-gradient-to-b from-white via-[#FFFDF9] to-[#FAF6EC] rounded-2xl overflow-hidden shadow-md print:shadow-none ${
        compact ? 'p-3 sm:p-4' : 'p-3.5 sm:p-5'
      }`}
    >
      {/* Outer Deep Heritage Navy Architectural Frame + Gold Hairline Rules */}
      <div className="relative rounded-xl border-[3px] border-[#0F1D3A] p-1.5 sm:p-2 bg-[#FAF6EC]/60">
        {/* Inner Metallic Heritage Gold Double Border */}
        <div
          className={`relative rounded-lg border-[1.5px] border-[#C99A2E] bg-gradient-to-b from-white via-[#FFFDF8] to-[#FAF6EC]/80 overflow-hidden ${
            compact ? 'px-5 py-6 sm:px-8 sm:py-7' : 'px-6 py-8 sm:px-12 sm:py-11'
          }`}
        >
          {/* Decorative Architectural SVG Overlay — Echoing The Witnesses Logo Lines & Circuit Nodes */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1000 660"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full"
          >
            {/* Fine inner champagne perimeter rule */}
            <rect
              x="14"
              y="14"
              width="972"
              height="632"
              rx="6"
              fill="none"
              stroke="#C99A2E"
              strokeOpacity="0.42"
              strokeWidth="1"
            />

            {/* Top-left Navy & Gold circuit corner */}
            <g>
              <path
                d="M 14 96 L 14 14 L 116 14"
                fill="none"
                stroke="#0F1D3A"
                strokeWidth="3.5"
              />
              <path
                d="M 24 88 L 24 38 L 42 24 L 106 24"
                fill="none"
                stroke="#C99A2E"
                strokeWidth="1.5"
              />
              <path
                d="M 32 70 L 32 44 L 46 32 L 82 32"
                fill="none"
                stroke="#0F1D3A"
                strokeOpacity="0.45"
                strokeWidth="1"
              />
              <circle cx="24" cy="88" r="4.5" fill="#0F1D3A" stroke="#C99A2E" strokeWidth="2" />
              <circle cx="106" cy="24" r="4.5" fill="#0F1D3A" stroke="#C99A2E" strokeWidth="2" />
              <circle cx="42" cy="24" r="2.8" fill="#C99A2E" />
            </g>

            {/* Top-right Navy & Gold circuit corner */}
            <g>
              <path
                d="M 986 96 L 986 14 L 884 14"
                fill="none"
                stroke="#0F1D3A"
                strokeWidth="3.5"
              />
              <path
                d="M 976 88 L 976 38 L 958 24 L 894 24"
                fill="none"
                stroke="#C99A2E"
                strokeWidth="1.5"
              />
              <path
                d="M 968 70 L 968 44 L 954 32 L 918 32"
                fill="none"
                stroke="#0F1D3A"
                strokeOpacity="0.45"
                strokeWidth="1"
              />
              <circle cx="976" cy="88" r="4.5" fill="#0F1D3A" stroke="#C99A2E" strokeWidth="2" />
              <circle cx="894" cy="24" r="4.5" fill="#0F1D3A" stroke="#C99A2E" strokeWidth="2" />
              <circle cx="958" cy="24" r="2.8" fill="#C99A2E" />
            </g>

            {/* Bottom-left Navy & Gold circuit corner */}
            <g>
              <path
                d="M 14 564 L 14 646 L 116 646"
                fill="none"
                stroke="#0F1D3A"
                strokeWidth="3.5"
              />
              <path
                d="M 24 572 L 24 622 L 42 636 L 106 636"
                fill="none"
                stroke="#C99A2E"
                strokeWidth="1.5"
              />
              <path
                d="M 32 590 L 32 616 L 46 628 L 82 628"
                fill="none"
                stroke="#0F1D3A"
                strokeOpacity="0.45"
                strokeWidth="1"
              />
              <circle cx="24" cy="572" r="4.5" fill="#0F1D3A" stroke="#C99A2E" strokeWidth="2" />
              <circle cx="106" cy="636" r="4.5" fill="#0F1D3A" stroke="#C99A2E" strokeWidth="2" />
              <circle cx="42" cy="636" r="2.8" fill="#C99A2E" />
            </g>

            {/* Bottom-right Navy & Gold circuit corner */}
            <g>
              <path
                d="M 986 564 L 986 646 L 884 646"
                fill="none"
                stroke="#0F1D3A"
                strokeWidth="3.5"
              />
              <path
                d="M 976 572 L 976 622 L 958 636 L 894 636"
                fill="none"
                stroke="#C99A2E"
                strokeWidth="1.5"
              />
              <path
                d="M 968 590 L 968 616 L 954 628 L 918 628"
                fill="none"
                stroke="#0F1D3A"
                strokeOpacity="0.45"
                strokeWidth="1"
              />
              <circle cx="976" cy="572" r="4.5" fill="#0F1D3A" stroke="#C99A2E" strokeWidth="2" />
              <circle cx="894" cy="636" r="4.5" fill="#0F1D3A" stroke="#C99A2E" strokeWidth="2" />
              <circle cx="958" cy="636" r="2.8" fill="#C99A2E" />
            </g>

            {/* Top Centreline Chevron / Roof Truss Flourish from The Witnesses Emblem */}
            <g>
              <line x1="250" y1="22" x2="455" y2="22" stroke="#C99A2E" strokeOpacity="0.55" strokeWidth="1" />
              <line x1="545" y1="22" x2="750" y2="22" stroke="#C99A2E" strokeOpacity="0.55" strokeWidth="1" />
              <path
                d="M 455 22 L 478 13 L 500 22 L 522 13 L 545 22"
                fill="none"
                stroke="#C99A2E"
                strokeWidth="1.5"
              />
              <circle cx="500" cy="22" r="5" fill="#0F1D3A" stroke="#C99A2E" strokeWidth="2" />
            </g>

            {/* Bottom Centreline Heritage Base Bar & Central Node (Matching Logo Pedestal) */}
            <g>
              <rect x="260" y="635" width="480" height="8" rx="2" fill="#0F1D3A" />
              <line x1="274" y1="639" x2="484" y2="639" stroke="#EAD7A4" strokeWidth="1.2" />
              <line x1="516" y1="639" x2="726" y2="639" stroke="#EAD7A4" strokeWidth="1.2" />
              <circle cx="500" cy="639" r="5.5" fill="#0F1D3A" stroke="#C99A2E" strokeWidth="2.2" />
            </g>

            {/* Left & Right Midpoint Vertical Pillar Circuit Traces */}
            <g strokeOpacity="0.65">
              <line x1="24" y1="150" x2="24" y2="510" stroke="#C99A2E" strokeWidth="1" />
              <path d="M 24 300 L 34 316 L 24 330 L 34 344 L 24 360" fill="none" stroke="#C99A2E" strokeWidth="1.25" />
              <circle cx="24" cy="330" r="4" fill="#0F1D3A" stroke="#C99A2E" strokeWidth="1.8" />

              <line x1="976" y1="150" x2="976" y2="510" stroke="#C99A2E" strokeWidth="1" />
              <path d="M 976 300 L 966 316 L 976 330 L 966 344 L 976 360" fill="none" stroke="#C99A2E" strokeWidth="1.25" />
              <circle cx="976" cy="330" r="4" fill="#0F1D3A" stroke="#C99A2E" strokeWidth="1.8" />
            </g>
          </svg>

          {/* Inner Content */}
          <div className="relative z-10 text-center">
            {/* Dual Institutional Logos Header */}
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#C99A2E]/35">
              <div className="flex items-center gap-2.5">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white border border-[#0F1D3A]/15 p-1.5 flex items-center justify-center shadow-xs shrink-0">
                  <img
                    src={NEWTON_GROUP_BLUE_LOGO}
                    alt="The Newton Group of Schools Official Crest"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>

              <div className="flex-1 min-w-0 px-2">
                <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] text-[#A87B0A]">
                  {superHeader}
                </p>
                <p className="text-[10px] sm:text-xs font-medium tracking-[0.14em] text-[#0F1D3A]/75 mt-1 uppercase">
                  {subtitle}
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-[#FDFBF7] border border-[#C99A2E]/45 p-1.5 flex items-center justify-center shadow-xs shrink-0">
                  <img
                    src={LOGO_STACKED}
                    alt="The Witnesses Competition Logo"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>
            </div>

            {/* Ornamental Logo-Inspired Gold Divider with Centre Node */}
            <div className="flex items-center justify-center gap-3 mt-5">
              <span className="h-[1px] w-16 sm:w-24 bg-gradient-to-r from-transparent to-[#C99A2E]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#0F1D3A] ring-2 ring-[#C99A2E]" />
              <span className="h-[1px] w-16 sm:w-24 bg-gradient-to-l from-transparent to-[#C99A2E]" />
            </div>

            {/* Certificate Main Title */}
            <h3
              className={`font-serif font-bold text-[#0F1D3A] mt-3.5 ${
                compact ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
              }`}
            >
              {title}
            </h3>

            {/* Recipient & Citation Body */}
            <div className={compact ? 'mt-4' : 'mt-6'}>{children}</div>

            {/* Metadata / Signatures Footer */}
            {footerItems && footerItems.length > 0 && (
              <div className="mt-7 pt-5 border-t border-[#C99A2E]/35 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                {footerItems.map((item) => (
                  <div key={item.label}>
                    <p className="text-slate-500 uppercase tracking-wider text-[10px] font-semibold">
                      {item.label}
                    </p>
                    <p
                      className={`mt-1 text-[#0F1D3A] ${
                        item.mono ? 'font-mono font-bold tabular-nums' : 'font-semibold'
                      }`}
                    >
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
