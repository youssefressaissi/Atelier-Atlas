import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, MapPin, X } from 'lucide-react';
import { ProjectRecord, PublicUserProfile } from '../types';
import { ArchImage } from './ArchImage';

interface MonographLightboxProps {
  project: ProjectRecord | null;
  author?: PublicUserProfile | null;
  onClose: () => void;
  onViewCreatorMap: (userId: string) => void;
  onLocateOnMap: (project: ProjectRecord) => void;
  isBookmarked?: boolean;
  onToggleBookmark?: (projectId: string) => void;
}

export function MonographLightbox({
  project,
  author,
  onClose,
  onViewCreatorMap,
  onLocateOnMap,
  isBookmarked = false,
  onToggleBookmark,
}: MonographLightboxProps) {
  const [imageIndex, setImageIndex] = useState(0);

  const images =
    project && project.galleryUrls.length > 0
      ? project.galleryUrls
      : project?.coverImageUrl
      ? [project.coverImageUrl]
      : [];

  useEffect(() => {
    setImageIndex(0);
  }, [project?.id]);

  useEffect(() => {
    if (!project) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && images.length > 1) {
        setImageIndex((prev) => (prev + 1) % images.length);
      }
      if (e.key === 'ArrowLeft' && images.length > 1) {
        setImageIndex((prev) => (prev - 1 + images.length) % images.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [project, images.length, onClose]);

  if (!project) return null;

  const activeImage = images[imageIndex] ?? project.coverImageUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={project.title}
      className="fixed inset-0 z-[1100] flex flex-col overflow-y-auto bg-[#060607]/98 backdrop-blur-sm"
    >
      {/* Top control bar */}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-white/[0.08] bg-[#060607]/90 px-5 py-4 backdrop-blur-md sm:px-8">
        <div className="flex items-center gap-3 text-xs text-[#9A968F] min-w-0">
          <span className="truncate text-[#F4F2EE] font-medium">
            {project.authorName}
          </span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">
            {project.city}, {project.country}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {onToggleBookmark && (
            <button
              type="button"
              onClick={() => onToggleBookmark(project.id)}
              aria-label={isBookmarked ? 'Remove bookmark' : 'Save project'}
              className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs transition-colors whitespace-nowrap ${
                isBookmarked
                  ? 'border-[#C9A96E] bg-[#C9A96E]/10 text-[#C9A96E]'
                  : 'border-white/15 text-[#F4F2EE] hover:border-[#C9A96E]'
              }`}
            >
              <Bookmark
                className="h-3.5 w-3.5"
                fill={isBookmarked ? 'currentColor' : 'none'}
              />
              {isBookmarked ? 'Saved' : 'Save'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose();
              onLocateOnMap(project);
            }}
            className="hidden sm:inline-flex items-center gap-1.5 border border-white/15 px-3 py-1.5 text-xs text-[#F4F2EE] transition-colors hover:border-[#C9A96E] hover:text-[#C9A96E] whitespace-nowrap"
          >
            <MapPin className="h-3.5 w-3.5" />
            Show on Map
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close monograph"
            className="flex h-9 w-9 items-center justify-center border border-white/15 text-[#F4F2EE] transition-colors hover:border-[#C9A96E] hover:text-[#C9A96E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="mx-auto grid w-full max-w-[1360px] flex-1 gap-10 px-5 py-8 sm:px-8 lg:grid-cols-[1.45fr_1fr] lg:items-start lg:py-12">
        {/* Left: Hero gallery image */}
        <div>
          <div className="relative aspect-[4/3] w-full overflow-hidden border border-white/[0.08] bg-[#101012]">
            <ArchImage
              src={activeImage}
              alt={`${project.title} — frame ${imageIndex + 1}`}
              fallbackTitle={project.title}
              fallbackSubtitle={`${project.city}, ${project.country}`}
              loading="eager"
              className="h-full w-full"
            />
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={() =>
                    setImageIndex((prev) => (prev - 1 + images.length) % images.length)
                  }
                  className="absolute top-1/2 left-4 flex h-10 w-10 -translate-y-1/2 items-center justify-center border border-white/20 bg-[#080808]/80 text-[#F4F2EE] transition-colors hover:border-[#C9A96E] hover:text-[#C9A96E]"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={() => setImageIndex((prev) => (prev + 1) % images.length)}
                  className="absolute top-1/2 right-4 flex h-10 w-10 -translate-y-1/2 items-center justify-center border border-white/20 bg-[#080808]/80 text-[#F4F2EE] transition-colors hover:border-[#C9A96E] hover:text-[#C9A96E]"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
                <div className="pointer-events-none absolute right-4 bottom-4 bg-[#080808]/80 px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#F4F2EE]">
                  {imageIndex + 1} / {images.length}
                </div>
              </>
            )}
          </div>

          {images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {images.map((url, idx) => (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  onClick={() => setImageIndex(idx)}
                  aria-label={`View image ${idx + 1}`}
                  className={`h-16 w-24 shrink-0 overflow-hidden border transition-colors ${
                    idx === imageIndex
                      ? 'border-[#C9A96E]'
                      : 'border-white/10 opacity-60 hover:opacity-100'
                  }`}
                >
                  <ArchImage src={url} alt="" className="h-full w-full" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Editorial specs and narrative */}
        <div className="flex flex-col">
          <p className="text-xs text-[#9A968F]">
            {project.typology} · {project.region} · {project.year}
          </p>
          <h2 className="mt-3 font-display text-4xl font-normal leading-[1.08] text-[#F4F2EE] sm:text-5xl">
            {project.title}
          </h2>
          <p className="mt-3 text-sm text-[#C9A96E]">{project.addressLabel}</p>

          <p className="mt-6 max-w-[60ch] text-[15px] leading-[1.7] text-[#F4F2EE]/85">
            {project.summary}
          </p>

          {/* Aligned tabular specifications */}
          <dl className="mt-8 grid grid-cols-2 gap-y-5 border-y border-white/[0.09] py-6">
            <div>
              <dt className="text-xs text-[#9A968F]">Completion</dt>
              <dd className="mt-1 font-mono text-sm tabular-nums text-[#F4F2EE]">
                {project.year}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#9A968F]">Floor Area</dt>
              <dd className="mt-1 font-mono text-sm tabular-nums text-[#F4F2EE]">
                {project.areaSqm.toLocaleString()} m²
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#9A968F]">Coordinates</dt>
              <dd className="mt-1 font-mono text-xs tabular-nums text-[#F4F2EE]">
                {project.lat.toFixed(4)}, {project.lng.toFixed(4)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#9A968F]">Typology</dt>
              <dd className="mt-1 text-sm text-[#F4F2EE]">{project.typology}</dd>
            </div>
          </dl>

          {/* Unboxed material palette */}
          {project.materials.length > 0 && (
            <div className="mt-6">
              <h3 className="text-xs text-[#9A968F]">Primary Materials</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#F4F2EE]/90">
                {project.materials.join(' · ')}
              </p>
            </div>
          )}

          {/* Creator attribution card */}
          <div className="mt-8 flex items-center justify-between gap-4 border border-white/[0.09] bg-[#111113] p-5">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="h-11 w-11 shrink-0 overflow-hidden border border-white/[0.12] bg-[#18181A]">
                <ArchImage
                  src={author?.avatarUrl || project.authorAvatarUrl || ''}
                  alt={project.authorName}
                  fallbackTitle={project.authorName.slice(0, 2)}
                  className="h-full w-full"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-[#9A968F]">Created by</p>
                <p className="mt-0.5 truncate font-display text-2xl leading-tight text-[#F4F2EE]">
                  {project.authorName}
                </p>
                {author && (author.city || author.country) && (
                  <p className="mt-0.5 truncate text-xs text-[#9A968F]">
                    {[author.city, author.country].filter(Boolean).join(', ')}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onViewCreatorMap(project.userId);
              }}
              className="border border-white/20 px-4 py-2 text-xs text-[#F4F2EE] transition-colors hover:border-[#C9A96E] hover:text-[#C9A96E] whitespace-nowrap shrink-0"
            >
              View Creator&apos;s Map
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
