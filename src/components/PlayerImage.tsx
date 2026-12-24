import { useState, useEffect } from 'react';
import { User } from 'lucide-react';
import { isValidImageUrl } from '../lib/firebase';

interface PlayerImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  imgClassName?: string;
}

export function PlayerImage({
  src,
  alt,
  className = '',
  fallbackLabel,
  imgClassName = 'object-cover object-top',
}: PlayerImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const safeSrc = src && isValidImageUrl(src) ? src : null;

  if (!safeSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#152238] via-[#101C32] to-[#0A1326] text-slate-400 select-none ${className}`}
        aria-label={alt}
      >
        <User className="w-1/3 h-1/3 max-w-14 max-h-14 text-slate-500 mb-2" strokeWidth={1.5} />
        {fallbackLabel && (
          <span className="font-display font-semibold text-sm text-slate-300 px-3 text-center truncate max-w-full">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${imgClassName} ${className}`}
    />
  );
}
