import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  items?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  items,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <ModalPortal onClose={!busy ? onCancel : undefined} zIndexClass="z-[140]">
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 bg-[#091326]/65 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={() => {
          if (!busy) onCancel();
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white border border-slate-200 rounded-xl max-w-md w-full max-h-[88vh] flex flex-col overflow-hidden shadow-xl"
        >
        <div
          className={`px-6 py-4 flex items-center justify-between shrink-0 ${
            tone === 'danger' ? 'bg-red-950 text-white' : 'bg-[#0F1D3A] text-white'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {tone === 'danger' && <AlertTriangle className="w-4 h-4 text-red-300 shrink-0" />}
            <h3 className="font-serif text-base font-bold">{title}</h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="text-slate-300 hover:text-white cursor-pointer disabled:opacity-50"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          <p className="text-sm text-slate-700 leading-relaxed">{description}</p>

          {items && items.length > 0 && (
            <ul className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5 text-xs text-slate-700 max-h-40 overflow-y-auto">
              {items.map((item, idx) => (
                <li key={idx} className="leading-snug break-words">
                  · {item}
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className={`px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer disabled:opacity-50 ${
                tone === 'danger'
                  ? 'bg-red-700 hover:bg-red-800'
                  : 'bg-[#0F1D3A] hover:bg-[#172A52]'
              }`}
            >
              {busy ? 'Working...' : confirmLabel}
            </button>
          </div>
        </div>
        </div>
      </div>
    </ModalPortal>
  );
}

interface GoogleSignInButtonProps {
  label?: string;
  disabled?: boolean;
  onClick: () => void;
  className?: string;
}

export function GoogleSignInButton({
  label = 'Sign in with Google',
  disabled = false,
  onClick,
  className = '',
}: GoogleSignInButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-3 px-5 py-2.5 bg-white text-[#1F1F1F] border border-[#747775]/45 rounded-lg text-sm font-medium hover:bg-[#F8FAFC] active:bg-slate-100 transition-colors disabled:opacity-50 cursor-pointer ${className}`}
    >
      <svg
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="w-4 h-4 shrink-0"
        aria-hidden="true"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
      <span>{label}</span>
    </button>
  );
}
