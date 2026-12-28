import React, { useEffect } from 'react';
import { ArrowUpRight, ExternalLink, X } from 'lucide-react';
import { ProjectRecord, StudioProfile } from '../types';
import { ArchImage } from './ArchImage';

interface StudioModalProps {
  studio: StudioProfile | null;
  projects: ProjectRecord[];
  onClose: () => void;
  onOpenMonograph: (project: ProjectRecord) => void;
}

export function StudioModal({
  studio,
  projects,
  onClose,
  onOpenMonograph,
}: StudioModalProps) {
  useEffect(() => {
    if (!studio) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [studio, onClose]);

  if (!studio) return null;

  const studioProjects = projects.filter((p) => p.studioId === studio.id);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={studio.studioName}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060607]/90 p-4 backdrop-blur-sm sm:p-8"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto border border-white/[0.12] bg-[#0D0D0F] p-6 sm:p-10"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close studio profile"
          className="absolute top-6 right-6 flex h-9 w-9 items-center justify-center border border-white/15 text-[#F4F2EE] transition-colors hover:border-[#C9A96E] hover:text-[#C9A96E]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          <div className="h-24 w-24 shrink-0 overflow-hidden border border-white/[0.12] bg-[#151517]">
            <ArchImage
              src={studio.avatarUrl ?? ''}
              alt={studio.studioName}
              fallbackTitle={studio.studioName.slice(0, 2)}
              className="h-full w-full"
            />
          </div>

          <div className="min-w-0 pr-12">
            <p className="text-xs text-[#9A968F]">
              {studio.discipline} · {studio.city}, {studio.country}
              {studio.foundedYear ? ` · Est. ${studio.foundedYear}` : ''}
            </p>
            <h2 className="mt-2 font-display text-4xl font-normal text-[#F4F2EE]">
              {studio.studioName}
            </h2>
            <p className="mt-1 text-sm text-[#C9A96E]">
              Principal: {studio.leadArchitect}
            </p>
            <p className="mt-4 max-w-[65ch] text-sm leading-relaxed text-[#F4F2EE]/80">
              {studio.bio}
            </p>

            {studio.websiteUrl && studio.websiteUrl.startsWith('https://') && (
              <a
                href={studio.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#C9A96E] transition-colors hover:text-[#F4F2EE]"
              >
                Visit Studio Website
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>

        <div className="mt-10 border-t border-white/[0.09] pt-8">
          <div className="flex items-baseline justify-between">
            <h3 className="font-display text-2xl text-[#F4F2EE]">
              Selected Works
            </h3>
            <span className="font-mono text-xs tabular-nums text-[#9A968F]">
              {studioProjects.length} {studioProjects.length === 1 ? 'project' : 'projects'}
            </span>
          </div>

          {studioProjects.length === 0 ? (
            <p className="mt-6 text-sm text-[#9A968F]">
              No published works from this studio yet.
            </p>
          ) : (
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              {studioProjects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMonograph(project);
                  }}
                  className="group text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A96E]"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden border border-white/[0.08] bg-[#141416]">
                    <ArchImage
                      src={project.coverImageUrl}
                      alt={project.title}
                      fallbackTitle={project.title}
                      className="h-full w-full transition-transform duration-500 ease-atelier group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="mt-3 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-[#9A968F]">
                        {project.typology} · {project.city} · {project.year}
                      </p>
                      <h4 className="mt-0.5 font-display text-xl text-[#F4F2EE] group-hover:text-[#C9A96E] transition-colors">
                        {project.title}
                      </h4>
                    </div>
                    <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-[#9A968F] group-hover:text-[#C9A96E]" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
