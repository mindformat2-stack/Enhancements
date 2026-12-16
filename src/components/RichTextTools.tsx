import React, { useRef, useState } from 'react';
import {
  Bold,
  Eraser,
  Eye,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Underline,
} from 'lucide-react';

/**
 * Validates that a link href uses only safe http/https protocols.
 */
function isSafeLinkUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Renders inline formatting tokens (**bold**, *italic*, __underline__, [label](url))
 * purely as safe React elements — zero dangerouslySetInnerHTML.
 */
function renderInlineTokens(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex =
    /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const k = `${keyPrefix}-${idx++}`;

    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={k} className="font-bold text-[#0F1D3A]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('__') && token.endsWith('__')) {
      nodes.push(
        <span key={k} className="underline underline-offset-2 decoration-[#B8860B]">
          {token.slice(2, -2)}
        </span>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={k} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (linkMatch && isSafeLinkUrl(linkMatch[2])) {
        nodes.push(
          <a
            key={k}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#0F1D3A] underline decoration-[#C99A2E] underline-offset-2 hover:text-[#8C6508]"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

interface RichTextRendererProps {
  content: string;
  dir?: 'ltr' | 'rtl' | 'auto';
  className?: string;
}

/**
 * Safe React rich-text renderer supporting headings (##), bullet lists (-),
 * numbered lists (1.), highlighted callouts (>), horizontal dividers (---),
 * **bold**, *italic*, __underline__, and safe [link](https://...) syntax.
 */
export function RichTextRenderer({
  content,
  dir = 'auto',
  className = '',
}: RichTextRendererProps) {
  if (!content.trim()) return null;

  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed === '---') {
      blocks.push(<hr key={`hr-${i}`} className="border-t border-slate-200 my-2" />);
      i += 1;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      blocks.push(
        <h4 key={`h-${i}`} className="font-serif text-sm font-bold text-[#0F1D3A] pt-1">
          {renderInlineTokens(trimmed.slice(3), `h-${i}`)}
        </h4>,
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      const startIdx = i;
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <div
          key={`q-${startIdx}`}
          className="px-3.5 py-2.5 rounded-lg bg-[#FDFBF5] border border-[#C99A2E]/45 text-slate-800"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx} className="leading-relaxed">
              {renderInlineTokens(ql, `q-${startIdx}-${idx}`)}
            </p>
          ))}
        </div>,
      );
      continue;
    }

    if (/^[-•]\s+/.test(trimmed)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length && /^[-•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${startIdx}`} className="list-disc ps-5 space-y-1">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineTokens(item, `ul-${startIdx}-${idx}`)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${startIdx}`} className="list-decimal ps-5 space-y-1">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineTokens(item, `ol-${startIdx}-${idx}`)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="leading-relaxed">
        {renderInlineTokens(rawLine, `p-${i}`)}
      </p>,
    );
    i += 1;
  }

  return (
    <div dir={dir} className={`space-y-2 ${className}`}>
      {blocks}
    </div>
  );
}

interface RichTextEditorProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  dir?: 'ltr' | 'rtl';
  rows?: number;
  maxLength?: number;
  required?: boolean;
}

/**
 * Rich text composer with formatting toolbar (Bold, Italic, Underline, Sub-heading,
 * Bullet List, Numbered List, Highlight Box, Safe Link, Divider, Clear, and Live Preview).
 */
export function RichTextEditor({
  label,
  value,
  onChange,
  placeholder,
  dir = 'ltr',
  rows = 5,
  maxLength = 4000,
  required = false,
}: RichTextEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('https://');

  const applyWrap = (prefix: string, suffix: string, fallbackText: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${prefix}${fallbackText}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallbackText;
    const next = `${value.slice(0, start)}${prefix}${selected}${suffix}${value.slice(end)}`;
    onChange(next.slice(0, maxLength));
    window.requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + prefix.length;
      el.setSelectionRange(cursorStart, cursorStart + selected.length);
    });
  };

  const applyLinePrefix = (prefix: string, fallbackText: string) => {
    const el = textareaRef.current;
    if (!el) {
      const lead = value.trim().length > 0 ? '\n' : '';
      onChange(`${value}${lead}${prefix}${fallbackText}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end);
    if (selected) {
      const formatted = selected
        .split('\n')
        .map((line, idx) => {
          const p = prefix === '1. ' ? `${idx + 1}. ` : prefix;
          return `${p}${line}`;
        })
        .join('\n');
      const next = `${value.slice(0, start)}${formatted}${value.slice(end)}`;
      onChange(next.slice(0, maxLength));
    } else {
      const needsNewline = start > 0 && value[start - 1] !== '\n';
      const insertion = `${needsNewline ? '\n' : ''}${prefix}${fallbackText}`;
      const next = `${value.slice(0, start)}${insertion}${value.slice(end)}`;
      onChange(next.slice(0, maxLength));
      window.requestAnimationFrame(() => {
        el.focus();
        const pos = start + (needsNewline ? 1 : 0) + prefix.length;
        el.setSelectionRange(pos, pos + fallbackText.length);
      });
    }
  };

  const handleInsertLink = () => {
    if (!isSafeLinkUrl(linkUrl)) return;
    const labelText = linkLabel.trim() || linkUrl.trim();
    const token = `[${labelText}](${linkUrl.trim()})`;
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const next = `${value.slice(0, start)}${token}${value.slice(end)}`.slice(0, maxLength);
    onChange(next);
    setLinkLabel('');
    setLinkUrl('https://');
    setLinkPopoverOpen(false);
  };

  const handleClearFormatting = () => {
    const stripped = value
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/\*([^*\n]+)\*/g, '$1')
      .replace(/^##\s+/gm, '')
      .replace(/^>\s+/gm, '');
    onChange(stripped);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-[#0F1D3A]">
          {label} {required && <span className="text-[#A87B0A]">*</span>}
        </label>
        <span className="font-mono text-[10.5px] text-slate-400 tabular-nums">
          {value.length}/{maxLength}
        </span>
      </div>

      <div className="border border-slate-300 rounded-xl overflow-hidden bg-white focus-within:border-[#0F1D3A]">
        {/* Formatting Toolbar */}
        <div className="px-2.5 py-1.5 bg-[#F8FAFC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              title="Bold"
              onClick={() => applyWrap('**', '**', dir === 'rtl' ? 'نص عريض' : 'bold text')}
              className="p-1.5 rounded hover:bg-slate-200/70 text-[#0F1D3A] cursor-pointer"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Italic"
              onClick={() => applyWrap('*', '*', dir === 'rtl' ? 'نص مائل' : 'italic text')}
              className="p-1.5 rounded hover:bg-slate-200/70 text-[#0F1D3A] cursor-pointer"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Underline"
              onClick={() => applyWrap('__', '__', dir === 'rtl' ? 'نص تحته خط' : 'underlined text')}
              className="p-1.5 rounded hover:bg-slate-200/70 text-[#0F1D3A] cursor-pointer"
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
            <span aria-hidden="true" className="w-px h-4 bg-slate-300 mx-0.5" />
            <button
              type="button"
              title="Sub-heading"
              onClick={() => applyLinePrefix('## ', dir === 'rtl' ? 'عنوان فرعي' : 'Section Heading')}
              className="p-1.5 rounded hover:bg-slate-200/70 text-[#0F1D3A] cursor-pointer"
            >
              <Heading2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Bullet List"
              onClick={() => applyLinePrefix('- ', dir === 'rtl' ? 'نقطة رئيسية' : 'Key point')}
              className="p-1.5 rounded hover:bg-slate-200/70 text-[#0F1D3A] cursor-pointer"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Numbered List"
              onClick={() => applyLinePrefix('1. ', dir === 'rtl' ? 'الخطوة الأولى' : 'First step')}
              className="p-1.5 rounded hover:bg-slate-200/70 text-[#0F1D3A] cursor-pointer"
            >
              <ListOrdered className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Highlight Callout"
              onClick={() => applyLinePrefix('> ', dir === 'rtl' ? 'ملاحظة مهمة' : 'Important reminder')}
              className="p-1.5 rounded hover:bg-slate-200/70 text-[#0F1D3A] cursor-pointer"
            >
              <Quote className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Insert Horizontal Rule"
              onClick={() => onChange(`${value}${value.trim() ? '\n---\n' : '---\n'}`.slice(0, maxLength))}
              className="p-1.5 rounded hover:bg-slate-200/70 text-[#0F1D3A] cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Insert Web Link"
              onClick={() => setLinkPopoverOpen((v) => !v)}
              className={`p-1.5 rounded cursor-pointer ${
                linkPopoverOpen ? 'bg-[#0F1D3A] text-white' : 'hover:bg-slate-200/70 text-[#0F1D3A]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Clear Formatting"
              onClick={handleClearFormatting}
              className="p-1.5 rounded hover:bg-slate-200/70 text-slate-500 hover:text-[#0F1D3A] cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
              showPreview
                ? 'bg-[#0F1D3A] text-white'
                : 'text-[#0F1D3A] hover:bg-slate-200/70'
            }`}
          >
            <Eye className="w-3 h-3" />
            <span>{showPreview ? 'Edit' : 'Preview'}</span>
          </button>
        </div>

        {/* Inline Link Inserter */}
        {linkPopoverOpen && (
          <div className="px-3 py-2 bg-[#FDFBF5] border-b border-[#C99A2E]/40 flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="Link label (e.g. Official Rubric)"
              className="flex-1 min-w-[140px] px-2.5 py-1 border border-slate-300 rounded bg-white text-xs"
            />
            <input
              type="url"
              dir="ltr"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://..."
              className="flex-1 min-w-[160px] px-2.5 py-1 border border-slate-300 rounded bg-white text-xs font-mono"
            />
            <button
              type="button"
              onClick={handleInsertLink}
              disabled={!isSafeLinkUrl(linkUrl)}
              className="px-3 py-1 rounded bg-[#0F1D3A] text-white font-semibold disabled:opacity-40 cursor-pointer"
            >
              Insert
            </button>
          </div>
        )}

        {/* Editor or Formatted Preview */}
        {showPreview ? (
          <div className="p-4 min-h-[128px] text-xs text-slate-700 bg-white">
            {value.trim() ? (
              <RichTextRenderer content={value} dir={dir} />
            ) : (
              <p className="text-slate-400 italic">Nothing written yet.</p>
            )}
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            rows={rows}
            dir={dir}
            value={value}
            maxLength={maxLength}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full px-3.5 py-3 text-sm text-[#0F172A] bg-white focus:outline-none resize-y"
          />
        )}
      </div>
    </div>
  );
}
