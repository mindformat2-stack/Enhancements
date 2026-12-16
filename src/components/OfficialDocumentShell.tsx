import React from 'react';
import { OFFICIAL_MICROSOFT_EMAIL } from '../contexts/AuthContext';
import { LOGO_MARK, SCHOOL_LOGO_NIS } from '../lib/brandAssets';
import { useLanguage } from '../i18n/translations';

export interface DocumentMetaItem {
  label: string;
  value: string;
  mono?: boolean;
}

interface OfficialDocumentShellProps {
  /** Primary document title in Playfair Display serif */
  title: string;
  /** Optional subtitle below the main title */
  subtitle?: string;
  /** Short classification line above the title (e.g. "Official Competition Form") */
  categoryLabel?: string;
  /** Standardised document reference code (e.g. "NGCC-2027-FRM-01") */
  documentCode: string;
  /** Audience or status line shown on the right of the letterhead */
  audienceLabel?: string;
  /** Optional secondary stamp line (e.g. "Seat Confirmed · Verified") */
  verificationNote?: string;
  /** Optional key/value summary strip immediately below the letterhead */
  metaStrip?: DocumentMetaItem[];
  /** Compact mode for on-screen live preview panels */
  compact?: boolean;
  /** Optional custom footer content above the institutional rule */
  footerNote?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Official Newton Group House Style Document Shell ("The Witnesses · 5th Annual").
 * Provides unified Deep Heritage Navy (#0F1D3A), Royal Heritage Gold (#B8860B/#C99A2E),
 * Playfair Display editorial serif headings, Plus Jakarta Sans prose, and crisp A4
 * print geometry across every form, report, certificate, guide, and handout.
 */
export function OfficialDocumentShell({
  title,
  subtitle,
  categoryLabel,
  documentCode,
  audienceLabel,
  verificationNote,
  metaStrip,
  compact = false,
  footerNote,
  children,
}: OfficialDocumentShellProps) {
  const { lang, t } = useLanguage();

  return (
    <article
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className={`bg-white text-[#0F172A] border border-slate-300 mx-auto overflow-hidden ${
        compact
          ? 'rounded-xl text-[11.5px] leading-relaxed'
          : 'rounded-none sm:rounded-xl print:rounded-none text-[12.5px] leading-[1.55] max-w-[210mm]'
      }`}
    >
      {/* Top Heritage Navy Brand Header Band */}
      <header className="bg-[#0F1D3A] text-white">
        <div
          className={`${
            compact ? 'px-5 py-4' : 'px-7 sm:px-9 py-5'
          } flex flex-wrap items-start justify-between gap-4`}
        >
          {/* Left: Official Competition Crest, Host School Crest & Institutional Wordmark */}
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex items-center gap-2 shrink-0">
              <div className="w-12 h-12 rounded-lg border border-[#C99A2E] bg-[#FDFBF7] p-1 flex items-center justify-center">
                <img
                  src={LOGO_MARK}
                  alt="The Witnesses Emblem"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="w-12 h-12 rounded-lg border border-[#C99A2E]/80 bg-white p-1 flex items-center justify-center">
                <img
                  src={SCHOOL_LOGO_NIS}
                  alt="Newton International School West Bay"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.14em] text-[#EAD7A4]">
                {t(
                  'THE 5TH ANNUAL COMPUTING COMPETITION',
                  'المسابقة السنوية الخامسة للحوسبة',
                )}
              </p>
              <p className="font-serif text-sm font-bold text-white mt-0.5">
                {t(
                  'The Witnesses — A Digital Journey Through Heritage',
                  'الشهود — رحلة رقمية في رحاب التراث القطري',
                )}
              </p>
              <p className="text-[10.5px] text-slate-300 mt-0.5">
                {t(
                  'Hosted by Newton International School West Bay · Doha, State of Qatar',
                  'باستضافة مدرسة نيوتن الدولية — الخليج الغربي · الدوحة، دولة قطر',
                )}
              </p>
            </div>
          </div>

          {/* Right: Standardised Reference Block */}
          <div className="text-end shrink-0 space-y-0.5">
            <p className="font-mono text-[10.5px] font-bold tracking-wider text-[#EAD7A4] tabular-nums">
              {documentCode}
            </p>
            {audienceLabel && (
              <p className="text-[10.5px] text-slate-200 font-medium">{audienceLabel}</p>
            )}
            <p className="font-mono text-[9.5px] text-slate-300 tabular-nums">
              {t('Academic Edition 2026–2027', 'النسخة الأكاديمية 2026–2027')}
            </p>
          </div>
        </div>

        {/* Royal Heritage Gold Double Rule */}
        <div className="h-[3px] w-full bg-gradient-to-r from-[#8C6508] via-[#EAD7A4] to-[#8C6508]" />
      </header>

      {/* Editorial Document Title Band */}
      <div
        className={`${
          compact ? 'px-5 pt-4 pb-3' : 'px-7 sm:px-9 pt-6 pb-4'
        } border-b border-slate-200 bg-[#FDFBF7] flex flex-wrap items-end justify-between gap-4`}
      >
        <div className="min-w-0">
          {categoryLabel && (
            <p className="text-[10.5px] font-semibold tracking-wider text-[#8C6508]">
              {categoryLabel}
            </p>
          )}
          <h1
            className={`font-serif font-bold text-[#0F1D3A] mt-0.5 ${
              compact ? 'text-lg' : 'text-2xl sm:text-[26px] leading-tight'
            }`}
          >
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">{subtitle}</p>
          )}
        </div>
        {verificationNote && (
          <div className="border border-emerald-700/40 bg-emerald-50 px-3 py-1.5 rounded-md text-end shrink-0">
            <p className="text-[10px] font-semibold text-emerald-800">{verificationNote}</p>
          </div>
        )}
      </div>

      {/* Optional Metadata Strip */}
      {metaStrip && metaStrip.length > 0 && (
        <div
          className={`${
            compact ? 'px-5 py-2.5' : 'px-7 sm:px-9 py-3'
          } bg-[#F8FAFC] border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-2`}
        >
          {metaStrip.map((item) => (
            <div key={item.label} className="min-w-0">
              <p className="text-[9.5px] font-semibold text-slate-500">{item.label}</p>
              <p
                className={`text-xs font-semibold text-[#0F1D3A] leading-snug break-words mt-0.5 ${
                  item.mono ? 'font-mono tabular-nums' : ''
                }`}
              >
                {item.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Main Document Body */}
      <div className={compact ? 'p-5 space-y-4' : 'px-7 sm:px-9 py-6 space-y-5'}>{children}</div>

      {/* Institutional House-Style Footer */}
      <footer
        className={`${
          compact ? 'px-5 py-3.5' : 'px-7 sm:px-9 py-4'
        } border-t border-slate-200 bg-[#F8FAFC] space-y-2.5`}
      >
        {footerNote && <div className="pb-2 border-b border-slate-200">{footerNote}</div>}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-serif font-bold text-[#0F1D3A]">
              {t(
                'The Witnesses · The 5th Annual Computing Competition · Hosted by Newton International School West Bay',
                'الشهود · المسابقة السنوية الخامسة للحوسبة · باستضافة مدرسة نيوتن الدولية — الخليج الغربي',
              )}
            </span>
            <span aria-hidden="true">·</span>
            <span>{t('Official E-mail:', 'البريد الرسمي:')}</span>
            <span className="font-mono text-[#0F1D3A]">{OFFICIAL_MICROSOFT_EMAIL}</span>
          </div>
          <span className="font-mono tabular-nums text-slate-500">
            {documentCode} · {new Date().toLocaleDateString('en-GB')}
          </span>
        </div>
      </footer>
    </article>
  );
}
