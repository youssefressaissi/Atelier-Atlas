import React, { useState } from 'react';
import { Compass } from 'lucide-react';

interface ArchImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  fallbackSubtitle?: string;
  loading?: 'lazy' | 'eager';
}

export function ArchImage({
  src,
  alt,
  className = '',
  fallbackTitle,
  fallbackSubtitle,
  loading = 'lazy',
}: ArchImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#191816] via-[#121213] to-[#0b0b0c] text-center p-6 ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(201,169,110,0.12),transparent_60%)]" />
        <Compass className="relative mb-3 h-6 w-6 text-[#C9A96E]/70" strokeWidth={1.25} />
        {fallbackTitle && (
          <p className="relative font-display text-xl tracking-wide text-[#F4F2EE]/90">
            {fallbackTitle}
          </p>
        )}
        {fallbackSubtitle && (
          <p className="relative mt-1 text-xs text-[#9A968F]">{fallbackSubtitle}</p>
        )}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#111113] ${className}`}>
      {!loaded && (
        <div className="absolute inset-0 animate-pulse bg-[#161618]" aria-hidden="true" />
      )}
      <img
        src={src}
        alt={alt}
        loading={loading}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover transition-opacity duration-500 ease-atelier ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
