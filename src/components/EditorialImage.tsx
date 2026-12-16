import { useState } from 'react';
import { Landmark } from 'lucide-react';

interface EditorialImageProps {
  src: string;
  alt: string;
  aspectClass?: string;
  className?: string;
  imgClassName?: string;
  fallbackTitle?: string;
  caption?: string;
  overlayKicker?: string;
  overlayTitle?: string;
  overlaySubtitle?: string;
}

/**
 * Resilient museum-grade editorial image frame with Zero-Broken-Image fallback
 * and optional measured high-contrast gradient scrim.
 */
export function EditorialImage({
  src,
  alt,
  aspectClass = 'aspect-[16/9]',
  className = '',
  imgClassName = '',
  fallbackTitle,
  caption,
  overlayKicker,
  overlayTitle,
  overlaySubtitle,
}: EditorialImageProps) {
  const [failed, setFailed] = useState(false);
  const hasOverlay = Boolean(overlayKicker || overlayTitle || overlaySubtitle);

  return (
    <figure className={`w-full ${className}`}>
      <div
        className={`relative w-full overflow-hidden bg-[#0F1D3A] ${aspectClass}`}
      >
        {!failed ? (
          <img
            src={src}
            alt={alt}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className={`w-full h-full object-cover ${imgClassName}`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#0F1D3A] via-[#172A52] to-[#0F1D3A] text-white">
            <Landmark className="w-8 h-8 text-[#EAD7A4] mb-2" />
            <p className="font-serif text-sm font-semibold text-white">
              {fallbackTitle || alt}
            </p>
          </div>
        )}

        {hasOverlay && (
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F1D3A]/85 via-[#0F1D3A]/35 to-transparent flex flex-col justify-end p-5 sm:p-6">
            {overlayKicker && (
              <p className="text-[11px] font-semibold tracking-wider text-[#EAD7A4]">
                {overlayKicker}
              </p>
            )}
            {overlayTitle && (
              <p className="font-serif text-lg sm:text-xl font-bold text-white leading-snug mt-0.5 text-balance">
                {overlayTitle}
              </p>
            )}
            {overlaySubtitle && (
              <p className="text-xs text-slate-200 mt-1 max-w-xl leading-relaxed">
                {overlaySubtitle}
              </p>
            )}
          </div>
        )}
      </div>

      {caption && (
        <figcaption className="text-xs font-serif italic text-slate-500 mt-2 leading-relaxed">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
