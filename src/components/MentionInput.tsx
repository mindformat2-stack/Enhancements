import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AtSign, BookOpen, ShieldCheck, User, Users } from 'lucide-react';

export type MentionCandidateKind = 'student' | 'team' | 'faculty' | 'quest';

export interface MentionCandidate {
  /** Unique identifier for React keys */
  id: string;
  /** Inserted handle text without leading @ (no spaces, e.g. "Omar", "Teacher", "C4-QNL2") */
  handle: string;
  /** Friendly display label shown in the dropdown */
  label: string;
  /** Optional role / school / quest subtitle */
  subtitle?: string;
  kind: MentionCandidateKind;
}

/**
 * Converts a display name (e.g. "Omar Al-Mansoor") into a clean @mention handle
 * without spaces so parsers highlight it unambiguously ("Omar_Al-Mansoor").
 */
export function toMentionHandle(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^\p{L}\p{N}._-]/gu, '');
  return cleaned || 'Member';
}

/**
 * Finds the active @query immediately before the caret if the user is typing a mention.
 */
function findActiveMention(
  text: string,
  caret: number,
): { start: number; end: number; query: string } | null {
  const before = text.slice(0, caret);
  const match = before.match(/(?:^|[\s([{-])@([\p{L}\p{N}._-]{0,40})$/u);
  if (!match) return null;
  const query = match[1] ?? '';
  const start = caret - query.length - 1; // index of '@'
  return { start, end: caret, query };
}

function MentionKindIcon({ kind }: { kind: MentionCandidateKind }) {
  if (kind === 'faculty') return <ShieldCheck className="w-3.5 h-3.5 text-[#A87B0A]" />;
  if (kind === 'team') return <Users className="w-3.5 h-3.5 text-[#0F1D3A]" />;
  if (kind === 'quest') return <BookOpen className="w-3.5 h-3.5 text-[#8C6508]" />;
  return <User className="w-3.5 h-3.5 text-[#0F1D3A]" />;
}

interface MentionInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  candidates: MentionCandidate[];
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
  rows?: number;
  className?: string;
  wrapperClassName?: string;
  ariaLabel?: string;
  disabled?: boolean;
  /** Optional hint shown inside the dropdown header */
  menuTitle?: string;
}

export const MentionInput: React.FC<MentionInputProps> = ({
  value,
  onChange,
  candidates,
  placeholder,
  maxLength = 1500,
  multiline = false,
  rows = 3,
  className = '',
  wrapperClassName = 'flex-1',
  ariaLabel,
  disabled = false,
  menuTitle = 'Mention in conversation',
}) => {
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [caretPos, setCaretPos] = useState<number>(0);
  const [menuDismissedAt, setMenuDismissedAt] = useState<number | null>(null);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  // Deduplicate candidates by lowercase handle
  const uniqueCandidates = useMemo(() => {
    const seen = new Set<string>();
    const out: MentionCandidate[] = [];
    for (const c of candidates) {
      const key = c.handle.toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(c);
    }
    return out;
  }, [candidates]);

  const activeMention = useMemo(() => {
    const found = findActiveMention(value, caretPos);
    if (!found) return null;
    if (menuDismissedAt === found.start) return null;
    return found;
  }, [value, caretPos, menuDismissedAt]);

  const filteredCandidates = useMemo(() => {
    if (!activeMention) return [];
    const q = activeMention.query.toLowerCase();
    if (!q) return uniqueCandidates.slice(0, 8);
    return uniqueCandidates
      .filter(
        (c) =>
          c.handle.toLowerCase().includes(q) ||
          c.label.toLowerCase().includes(q) ||
          (c.subtitle && c.subtitle.toLowerCase().includes(q)),
      )
      .slice(0, 8);
  }, [activeMention, uniqueCandidates]);

  const isOpen = Boolean(activeMention) && filteredCandidates.length > 0 && !disabled;

  useEffect(() => {
    setActiveIndex(0);
  }, [activeMention?.query, activeMention?.start]);

  useEffect(() => {
    const handleOutsideClick = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        if (activeMention) setMenuDismissedAt(activeMention.start);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [activeMention]);

  const insertMention = (candidate: MentionCandidate) => {
    if (!activeMention) return;
    const prefix = value.slice(0, activeMention.start);
    const suffix = value.slice(activeMention.end);
    const spacer = suffix.startsWith(' ') ? '' : ' ';
    const inserted = `@${candidate.handle}${spacer}`;
    const next = (prefix + inserted + suffix).slice(0, maxLength);
    onChange(next);
    const nextCaret = Math.min(prefix.length + inserted.length, maxLength);
    setCaretPos(nextCaret);
    setMenuDismissedAt(null);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const handleInsertAtTrigger = () => {
    if (disabled) return;
    const el = inputRef.current;
    const pos = el?.selectionStart ?? value.length;
    const before = value.slice(0, pos);
    const after = value.slice(pos);
    const needsLeadingSpace = before.length > 0 && !/[\s([{-]$/.test(before);
    const insertion = needsLeadingSpace ? ' @' : '@';
    const next = (before + insertion + after).slice(0, maxLength);
    const nextCaret = Math.min(pos + insertion.length, maxLength);
    onChange(next);
    setMenuDismissedAt(null);
    setCaretPos(nextCaret);
    requestAnimationFrame(() => {
      if (el) {
        el.focus();
        el.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const nextVal = e.target.value;
    const nextPos = e.target.selectionStart ?? nextVal.length;
    setMenuDismissedAt(null);
    setCaretPos(nextPos);
    onChange(nextVal);
  };

  const handleSelectOrClick = (e: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const target = e.currentTarget;
    setCaretPos(target.selectionStart ?? target.value.length);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (!isOpen) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredCandidates.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filteredCandidates.length) % filteredCandidates.length);
      return;
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      const picked = filteredCandidates[activeIndex] ?? filteredCandidates[0];
      if (picked) {
        e.preventDefault();
        insertMention(picked);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (activeMention) setMenuDismissedAt(activeMention.start);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${wrapperClassName}`}>
      {/* Floating @mention picker positioned cleanly above the input */}
      {isOpen && (
        <div
          role="listbox"
          aria-label={menuTitle}
          className="absolute bottom-full left-0 right-0 mb-2 z-50 bg-white border border-[#C99A2E]/60 rounded-xl shadow-xl overflow-hidden"
        >
          <div className="px-3 py-1.5 bg-[#FAF6EC] border-b border-[#C99A2E]/30 flex items-center justify-between text-[11px] font-semibold text-[#8C6508]">
            <span className="inline-flex items-center gap-1.5">
              <AtSign className="w-3 h-3" />
              <span>{menuTitle}</span>
            </span>
            <span className="text-[10px] font-normal text-slate-500">↑↓ · Enter / Click</span>
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
            {filteredCandidates.map((cand, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={cand.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertMention(cand);
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`w-full text-start px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                    selected ? 'bg-[#F4F7FB] text-[#0F1D3A]' : 'bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[#FAF6EC] border border-[#C99A2E]/40 flex items-center justify-center shrink-0">
                      <MentionKindIcon kind={cand.kind} />
                    </span>
                    <span className="min-w-0">
                      <span className="font-semibold text-[#0F1D3A] block truncate">
                        {cand.label}
                      </span>
                      {cand.subtitle && (
                        <span className="text-[10.5px] text-slate-500 block truncate">
                          {cand.subtitle}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#A87B0A] shrink-0">
                    @{cand.handle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="relative flex items-center">
        {multiline ? (
          <textarea
            ref={inputRef as React.RefObject<HTMLTextAreaElement>}
            rows={rows}
            value={value}
            disabled={disabled}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onClick={handleSelectOrClick}
            onKeyUp={handleSelectOrClick}
            placeholder={placeholder}
            maxLength={maxLength}
            aria-label={ariaLabel}
            className={`${className} pe-10`}
          />
        ) : (
          <input
            ref={inputRef as React.RefObject<HTMLInputElement>}
            type="text"
            value={value}
            disabled={disabled}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onClick={handleSelectOrClick}
            onKeyUp={handleSelectOrClick}
            placeholder={placeholder}
            maxLength={maxLength}
            aria-label={ariaLabel}
            className={`${className} pe-10`}
          />
        )}
        {uniqueCandidates.length > 0 && (
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleInsertAtTrigger}
            title="Type @ or click to mention someone"
            aria-label="Insert @ mention"
            className={`absolute end-2 ${
              multiline ? 'top-2.5' : 'top-1/2 -translate-y-1/2'
            } w-7 h-7 rounded-lg flex items-center justify-center text-[#8C6508] hover:bg-[#FAF6EC] hover:text-[#0F1D3A] disabled:opacity-40 transition-colors cursor-pointer`}
          >
            <AtSign className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

/**
 * Checks whether a message text explicitly mentions any of the given handles (case-insensitive).
 */
export function textMentionsAny(text: string, handles: string[]): boolean {
  if (!text || handles.length === 0) return false;
  const lowered = handles.map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (lowered.length === 0) return false;
  const matches = text.match(/(?:^|[\s([{-])@([\p{L}\p{N}._-]{1,40})/gu);
  if (!matches) return false;
  return matches.some((m) => {
    const token = m.slice(m.indexOf('@') + 1).toLowerCase();
    return lowered.includes(token);
  });
}

/**
 * Safely renders message text with highlighted @mention pills (zero raw HTML / XSS-safe).
 */
export const MentionText: React.FC<{
  text: string;
  isDarkBubble?: boolean;
}> = ({ text, isDarkBubble = false }) => {
  const parts = useMemo(() => {
    const regex = /(^|[\s([{-])(@[\p{L}\p{N}._-]{1,40})/gu;
    const nodes: Array<{ key: string; text: string; isMention: boolean }> = [];
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const fullStart = match.index;
      const lead = match[1] ?? '';
      const token = match[2] ?? '';
      const tokenStart = fullStart + lead.length;
      if (tokenStart > lastIdx) {
        nodes.push({
          key: `t-${lastIdx}`,
          text: text.slice(lastIdx, tokenStart),
          isMention: false,
        });
      }
      nodes.push({
        key: `m-${tokenStart}`,
        text: token,
        isMention: true,
      });
      lastIdx = tokenStart + token.length;
    }
    if (lastIdx < text.length) {
      nodes.push({
        key: `t-${lastIdx}`,
        text: text.slice(lastIdx),
        isMention: false,
      });
    }
    return nodes;
  }, [text]);

  return (
    <>
      {parts.map((part) =>
        part.isMention ? (
          <span
            key={part.key}
            className={`inline-block font-semibold px-1.5 py-0.25 rounded-md ${
              isDarkBubble
                ? 'bg-[#C99A2E]/30 text-[#F7E7BD]'
                : 'bg-[#FAF6EC] text-[#0F1D3A] border border-[#C99A2E]/45'
            }`}
          >
            {part.text}
          </span>
        ) : (
          <React.Fragment key={part.key}>{part.text}</React.Fragment>
        ),
      )}
    </>
  );
};
