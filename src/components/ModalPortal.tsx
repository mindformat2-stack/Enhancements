import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface ModalPortalProps {
  children: React.ReactNode;
  onClose?: () => void;
  zIndexClass?: string;
}

/**
 * Renders modal overlays directly into document.body so they can never be
 * clipped or painted underneath sticky headers, footers, or parent stacking contexts.
 */
export function ModalPortal({ children, onClose, zIndexClass = 'z-[120]' }: ModalPortalProps) {
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className={`relative ${zIndexClass}`}>{children}</div>,
    document.body,
  );
}
