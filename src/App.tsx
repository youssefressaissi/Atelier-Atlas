import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { ArrowUpRight, Compass, MapPin } from 'lucide-react';
import {
  AppView,
  ProjectFilters,
  ProjectRecord,
  StudioProfile,
} from './types';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  fetchMyProjects,
  fetchPublishedProjects,
  fetchPublicStudios,
  fetchStudioById,
  upsertArchitectAccount,
} from './lib/firestoreService';
import {
  HERO_IMAGE_URL,
  SHOWCASE_PROJECTS,
  SHOWCASE_STUDIOS,
} from './data/showcaseData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { WorldAtlasMap } from './components/WorldAtlasMap';
import { MonographLightbox } from './components/MonographLightbox';
import { StudioModal } from './components/StudioModal';
import { StudioWorkspace } from './components/StudioWorkspace';
import { ArchImage } from './components/ArchImage';

interface ToastState {
  message: string;
  tone: 'success' | 'error';
}

function AtelierAtlasApp() {
  const [activeView, setActiveView] = useState<AppView>('explore');
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Auth & architect account state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [myStudio, setMyStudio] = useState<StudioProfile | null>(null);
  const [myProjects, setMyProjects] = useState<ProjectRecord[]>([]);
  const [autoOpenProjectForm, setAutoOpenProjectForm] = useState(false);

  // Live Firestore collections blended with curated editorial monographs
  const [liveProjects, setLiveProjects] = useState<ProjectRecord[]>([]);
  const [liveStudios, setLiveStudios] = useState<StudioProfile[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // Selection, filtering, modals
  const [filters, setFilters] = useState<ProjectFilters>({
    typology: 'All',
    region: 'All',
    searchQuery: '',
  });
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    SHOWCASE_PROJECTS[0].id
  );
  const [lightboxProject, setLightboxProject] = useState<ProjectRecord | null>(
    null
  );
  const [activeStudioModal, setActiveStudioModal] =
    useState<StudioProfile | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback(
    (message: string, tone: 'success' | 'error' = 'success') => {
      setToast({ message, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 3600);
    },
    []
  );

  // Listen for Google Maps Platform Demo Key quota exhaustion
  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Validate Firestore connectivity & fetch public discovery catalog
  useEffect(() => {
    let active = true;
    void testConnection();

    Promise.all([fetchPublishedProjects(), fetchPublicStudios()])
      .then(([projects, studios]) => {
        if (!active) return;
        setLiveProjects(projects);
        setLiveStudios(studios);
      })
      .catch((err) => {
        console.error('Unable to load public Firestore catalog:', err);
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Auth listener & architect studio loader
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setMyStudio(null);
        setMyProjects([]);
        return;
      }

      if (nextUser.email && nextUser.emailVerified) {
        void upsertArchitectAccount(nextUser.email).catch((err) =>
          console.error('Account sync skipped:', err)
        );
      }

      Promise.all([
        fetchStudioById(nextUser.uid),
        fetchMyProjects(nextUser.uid),
      ])
        .then(([studio, projects]) => {
          setMyStudio(studio);
          setMyProjects(projects);
        })
        .catch((err) => {
          console.error('Failed to load architect workspace:', err);
        });
    });

    return unsubscribe;
  }, []);

  // Merge live Firestore projects ahead of curated showcase monographs (no duplicates)
  const allProjects = useMemo(() => {
    const ids = new Set(liveProjects.map((p) => p.id));
    return [...liveProjects, ...SHOWCASE_PROJECTS.filter((p) => !ids.has(p.id))];
  }, [liveProjects]);

  const allStudios = useMemo(() => {
    const ids = new Set(liveStudios.map((s) => s.id));
    return [...liveStudios, ...SHOWCASE_STUDIOS.filter((s) => !ids.has(s.id))];
  }, [liveStudios]);

  const filteredProjects = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();
    return allProjects.filter((project) => {
      if (filters.typology !== 'All' && project.typology !== filters.typology) {
        return false;
      }
      if (filters.region !== 'All' && project.region !== filters.region) {
        return false;
      }
      if (q) {
        const hay = `${project.title} ${project.studioName} ${project.city} ${project.country} ${project.materials.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allProjects, filters]);

  const uniqueCountries = useMemo(() => {
    return new Set(allProjects.map((p) => p.country)).size;
  }, [allProjects]);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in with Google.', 'success');
    } catch (err) {
      console.error('Sign-in failed:', err);
      showToast('Sign-in canceled or unavailable.', 'error');
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    showToast('Signed out.', 'success');
    setActiveView('explore');
  }, [showToast]);

  const handlePrimaryAction = useCallback(() => {
    if (!user) {
      setActiveView('studio');
      void handleSignIn();
      return;
    }
    setActiveView('studio');
    if (myStudio) {
      setAutoOpenProjectForm(true);
    }
  }, [user, myStudio, handleSignIn]);

  const handleOpenStudioById = useCallback(
    (studioId: string) => {
      const found = allStudios.find((s) => s.id === studioId) ?? null;
      if (found) setActiveStudioModal(found);
    },
    [allStudios]
  );

  const handleLocateOnMap = useCallback((project: ProjectRecord) => {
    setSelectedProjectId(project.id);
    setActiveView('map');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleStudioSaved = useCallback((studio: StudioProfile) => {
    setMyStudio(studio);
    setLiveStudios((prev) => {
      const rest = prev.filter((s) => s.id !== studio.id);
      return [studio, ...rest];
    });
  }, []);

  const handleProjectSaved = useCallback(
    (project: ProjectRecord, isEdit: boolean) => {
      setMyProjects((prev) =>
        isEdit
          ? prev.map((p) => (p.id === project.id ? project : p))
          : [project, ...prev]
      );
      setLiveProjects((prev) => {
        const without = prev.filter((p) => p.id !== project.id);
        return project.published ? [project, ...without] : without;
      });
      if (project.published) {
        setSelectedProjectId(project.id);
      }
    },
    []
  );

  const handleProjectDeleted = useCallback((projectId: string) => {
    setMyProjects((prev) => prev.filter((p) => p.id !== projectId));
    setLiveProjects((prev) => prev.filter((p) => p.id !== projectId));
    setSelectedProjectId((prev) => (prev === projectId ? null : prev));
  }, []);

  const lightboxStudio = lightboxProject
    ? allStudios.find((s) => s.id === lightboxProject.studioId) ?? null
    : null;

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  return (
    <APIProvider apiKey={mapsApiKey} language="en" region="US">
      <div className="min-h-screen bg-[#080808] text-[#F4F2EE]">
        {/* Case A Demo Key quota banner (non-intrusive sticky top notice) */}
        {quotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner,
              visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        <Header
          activeView={activeView}
          onNavigate={setActiveView}
          onPrimaryAction={handlePrimaryAction}
          isSignedIn={Boolean(user)}
        />

        <main className="mx-auto max-w-[1440px] px-5 sm:px-8">
          {/* EXPLORE VIEW: Split Editorial Hero + Interactive World Atlas + Bento Gallery */}
          {activeView === 'explore' && (
            <>
              {/* Split-screen hero */}
              <section className="grid gap-8 border-b border-white/[0.09] py-10 lg:grid-cols-[1fr_1.15fr] lg:items-stretch lg:gap-12 lg:py-16">
                <div className="flex flex-col justify-center">
                  <p className="text-xs text-[#C9A96E]">
                    Global Interior Architecture Collective
                  </p>
                  <h1 className="mt-4 max-w-xl font-display text-[clamp(2.65rem,5vw,4.35rem)] font-normal leading-[1.03] tracking-tight text-[#F4F2EE]">
                    Interior spaces, anchored to place
                  </h1>
                  <p className="mt-6 max-w-md text-[15px] leading-[1.68] text-[#9A968F]">
                    Explore completed residences, sanctuaries, and galleries pinned by independent architects onto an interactive dark world map.
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setActiveView('map')}
                      className="inline-flex items-center gap-2 bg-[#C9A96E] px-6 py-3 text-xs font-medium text-[#080808] transition-colors duration-200 hover:bg-[#D8BA82] whitespace-nowrap"
                    >
                      Explore World Map
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveView('studio')}
                      className="border border-white/[0.16] px-6 py-3 text-xs font-medium text-[#F4F2EE] transition-colors duration-200 hover:border-[#C9A96E] hover:text-[#C9A96E] whitespace-nowrap"
                    >
                      Submit Your Work
                    </button>
                  </div>
                </div>

                <div className="relative min-h-[320px] overflow-hidden border border-white/[0.09] bg-[#111113] lg:min-h-[460px]">
                  <ArchImage
                    src={HERO_IMAGE_URL}
                    alt="Zurichsee Reading Pavilion moody dark timber and concrete interior"
                    fallbackTitle="Zurichsee Reading Pavilion"
                    fallbackSubtitle="Zurich, Switzerland"
                    loading="eager"
                    className="h-full w-full"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-6">
                    <p className="text-[11px] text-[#F4F2EE]/80">
                      Featured Monograph · Verre Noir · Zurich
                    </p>
                    <p className="mt-0.5 font-display text-2xl text-[#F4F2EE]">
                      Zurichsee Reading Pavilion
                    </p>
                  </div>
                </div>
              </section>

              {/* Full-width quiet metrics strip below hero split */}
              <section
                aria-label="Collective overview"
                className="grid grid-cols-2 gap-6 border-b border-white/[0.09] py-6 sm:grid-cols-4"
              >
                <div>
                  <p className="font-mono text-2xl tabular-nums text-[#F4F2EE]">
                    {allProjects.length}
                  </p>
                  <p className="mt-1 text-xs text-[#9A968F]">Pinned Spaces</p>
                </div>
                <div>
                  <p className="font-mono text-2xl tabular-nums text-[#F4F2EE]">
                    {allStudios.length}
                  </p>
                  <p className="mt-1 text-xs text-[#9A968F]">Partner Studios</p>
                </div>
                <div>
                  <p className="font-mono text-2xl tabular-nums text-[#F4F2EE]">
                    {uniqueCountries}
                  </p>
                  <p className="mt-1 text-xs text-[#9A968F]">Countries</p>
                </div>
                <div>
                  <p className="font-mono text-2xl tabular-nums text-[#F4F2EE]">
                    2026
                  </p>
                  <p className="mt-1 text-xs text-[#9A968F]">Current Edition</p>
                </div>
              </section>

              {/* Interactive Map & Synchronized List Split */}
              <section className="py-12 lg:py-16">
                <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-xs text-[#C9A96E]">Spatial Index</p>
                    <h2 className="mt-1 font-display text-3xl font-normal text-[#F4F2EE] sm:text-4xl">
                      Interactive World Atlas
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView('map')}
                    className="inline-flex items-center gap-1.5 text-xs text-[#C9A96E] hover:text-[#F4F2EE] whitespace-nowrap"
                  >
                    Open Fullscreen Map
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <FilterBar
                  filters={filters}
                  totalCount={filteredProjects.length}
                  onChange={setFilters}
                />

                <div className="mt-6 grid gap-6 lg:grid-cols-[1.55fr_1fr] lg:items-stretch">
                  <WorldAtlasMap
                    projects={filteredProjects}
                    selectedProjectId={selectedProjectId}
                    onSelectProject={setSelectedProjectId}
                    onOpenMonograph={setLightboxProject}
                    className="h-[460px] lg:h-[580px]"
                  />

                  <div className="flex h-[460px] flex-col overflow-y-auto border border-white/[0.09] bg-[#0C0C0E] lg:h-[580px]">
                    {loadingCatalog ? (
                      <div className="space-y-4 p-5">
                        {[1, 2, 3].map((n) => (
                          <div
                            key={n}
                            className="h-24 animate-pulse bg-[#141416]"
                          />
                        ))}
                      </div>
                    ) : filteredProjects.length === 0 ? (
                      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                        <Compass
                          className="mb-3 h-6 w-6 text-[#9A968F]"
                          strokeWidth={1.3}
                        />
                        <p className="font-display text-xl text-[#F4F2EE]">
                          No matching spaces
                        </p>
                        <p className="mt-1 text-xs text-[#9A968F]">
                          Try broadening your region or typology filters.
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setFilters({
                              typology: 'All',
                              region: 'All',
                              searchQuery: '',
                            })
                          }
                          className="mt-4 border border-white/15 px-4 py-2 text-xs text-[#C9A96E] hover:border-[#C9A96E]"
                        >
                          Reset Filters
                        </button>
                      </div>
                    ) : (
                      <ul className="divide-y divide-white/[0.07]">
                        {filteredProjects.map((project) => {
                          const active = project.id === selectedProjectId;
                          return (
                            <li key={project.id}>
                              <button
                                type="button"
                                onClick={() => setSelectedProjectId(project.id)}
                                className={`grid w-full grid-cols-[96px_1fr] gap-4 p-4 text-left transition-colors ${
                                  active
                                    ? 'bg-[#171614]'
                                    : 'hover:bg-[#121214]'
                                }`}
                              >
                                <ArchImage
                                  src={project.coverImageUrl}
                                  alt={project.title}
                                  fallbackTitle={project.city}
                                  className="aspect-[4/3] w-full"
                                />
                                <div className="flex min-w-0 flex-col justify-between">
                                  <div>
                                    <p className="truncate text-[11px] text-[#9A968F]">
                                      {project.typology} · {project.year}
                                    </p>
                                    <h3
                                      className={`mt-0.5 truncate font-display text-xl ${
                                        active
                                          ? 'text-[#C9A96E]'
                                          : 'text-[#F4F2EE]'
                                      }`}
                                    >
                                      {project.title}
                                    </h3>
                                    <p className="mt-0.5 truncate text-xs text-[#9A968F]">
                                      {project.studioName} · {project.city},{' '}
                                      {project.country}
                                    </p>
                                  </div>
                                  <div className="mt-2 flex items-center justify-between">
                                    <span className="font-mono text-[11px] tabular-nums text-[#9A968F]/80">
                                      {project.areaSqm.toLocaleString()} m²
                                    </span>
                                    <span
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setLightboxProject(project);
                                      }}
                                      role="button"
                                      tabIndex={0}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.stopPropagation();
                                          setLightboxProject(project);
                                        }
                                      }}
                                      className="text-[11px] font-medium text-[#C9A96E] hover:text-[#F4F2EE]"
                                    >
                                      Monograph
                                    </span>
                                  </div>
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </section>

              {/* Editorial Gallery Grid */}
              <section className="border-t border-white/[0.09] py-12 lg:py-16">
                <div className="mb-8 flex items-end justify-between">
                  <div>
                    <p className="text-xs text-[#C9A96E]">Selected Archive</p>
                    <h2 className="mt-1 font-display text-3xl font-normal text-[#F4F2EE] sm:text-4xl">
                      Recent Monographs
                    </h2>
                  </div>
                </div>

                <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredProjects.map((project, idx) => (
                    <article
                      key={project.id}
                      className={`group flex flex-col ${
                        idx === 0 && filteredProjects.length >= 4
                          ? 'sm:col-span-2 lg:col-span-2'
                          : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxProject(project)}
                        className={`relative w-full overflow-hidden border border-white/[0.08] bg-[#121214] text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A96E] ${
                          idx === 0 && filteredProjects.length >= 4
                            ? 'aspect-[16/9]'
                            : 'aspect-[4/3]'
                        }`}
                      >
                        <ArchImage
                          src={project.coverImageUrl}
                          alt={project.title}
                          fallbackTitle={project.title}
                          fallbackSubtitle={`${project.city}, ${project.country}`}
                          className="h-full w-full transition-transform duration-700 ease-atelier group-hover:scale-[1.03]"
                        />
                      </button>

                      <div className="mt-4 flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-xs text-[#9A968F]">
                            {project.typology} · {project.city},{' '}
                            {project.country} · {project.year}
                          </p>
                          <button
                            type="button"
                            onClick={() => setLightboxProject(project)}
                            className="mt-1 block text-left font-display text-2xl text-[#F4F2EE] transition-colors group-hover:text-[#C9A96E]"
                          >
                            {project.title}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenStudioById(project.studioId)
                            }
                            className="mt-0.5 text-xs text-[#9A968F] hover:text-[#F4F2EE]"
                          >
                            {project.studioName}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleLocateOnMap(project)}
                          aria-label={`Locate ${project.title} on map`}
                          className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center border border-white/[0.12] text-[#9A968F] transition-colors hover:border-[#C9A96E] hover:text-[#C9A96E]"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </>
          )}

          {/* FULLSCREEN WORLD MAP VIEW */}
          {activeView === 'map' && (
            <section className="py-8">
              <div className="mb-5">
                <p className="text-xs text-[#C9A96E]">Global Discovery</p>
                <h1 className="mt-1 font-display text-3xl font-normal text-[#F4F2EE] sm:text-4xl">
                  World Architecture Map
                </h1>
              </div>

              <FilterBar
                filters={filters}
                totalCount={filteredProjects.length}
                onChange={setFilters}
              />

              <div className="mt-6">
                <WorldAtlasMap
                  projects={filteredProjects}
                  selectedProjectId={selectedProjectId}
                  onSelectProject={setSelectedProjectId}
                  onOpenMonograph={setLightboxProject}
                  className="h-[calc(100vh-260px)] min-h-[520px]"
                />
              </div>
            </section>
          )}

          {/* ARCHITECTS DIRECTORY VIEW */}
          {activeView === 'architects' && (
            <section className="py-12">
              <div className="border-b border-white/[0.09] pb-8">
                <p className="text-xs text-[#C9A96E]">Collective Directory</p>
                <h1 className="mt-2 font-display text-4xl font-normal text-[#F4F2EE] sm:text-5xl">
                  Partner Architects &amp; Studios
                </h1>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#9A968F]">
                  Independent practices contributing completed residential, hospitality, cultural, and retail spaces across the globe.
                </p>
              </div>

              <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
                {allStudios.map((studio) => {
                  const count = allProjects.filter(
                    (p) => p.studioId === studio.id
                  ).length;
                  return (
                    <button
                      key={studio.id}
                      type="button"
                      onClick={() => setActiveStudioModal(studio)}
                      className="group flex flex-col border border-white/[0.09] bg-[#0F0F11] p-6 text-left transition-colors hover:border-[#C9A96E]/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A96E]"
                    >
                      <div className="flex items-start gap-4">
                        <div className="h-20 w-20 shrink-0 overflow-hidden border border-white/[0.1] bg-[#161618]">
                          <ArchImage
                            src={studio.avatarUrl ?? ''}
                            alt={studio.studioName}
                            fallbackTitle={studio.studioName.slice(0, 2)}
                            className="h-full w-full"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#9A968F]">
                            {studio.discipline} · {studio.city}
                          </p>
                          <h2 className="mt-1 font-display text-2xl text-[#F4F2EE] transition-colors group-hover:text-[#C9A96E]">
                            {studio.studioName}
                          </h2>
                          <p className="mt-0.5 text-xs text-[#9A968F]">
                            {studio.leadArchitect}
                          </p>
                        </div>
                      </div>

                      <p className="mt-5 line-clamp-3 text-sm leading-relaxed text-[#9A968F]">
                        {studio.bio}
                      </p>

                      <div className="mt-auto flex items-center justify-between border-t border-white/[0.08] pt-4 text-xs">
                        <span className="font-mono tabular-nums text-[#9A968F]">
                          {count} {count === 1 ? 'work' : 'works'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#C9A96E]">
                          View Profile
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* ARCHITECT STUDIO PORTAL */}
          {activeView === 'studio' && (
            <StudioWorkspace
              user={user}
              authReady={authReady}
              studio={myStudio}
              myProjects={myProjects}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onStudioSaved={handleStudioSaved}
              onProjectSaved={handleProjectSaved}
              onProjectDeleted={handleProjectDeleted}
              onToast={showToast}
              autoOpenProjectForm={autoOpenProjectForm}
              onConsumeAutoOpen={() => setAutoOpenProjectForm(false)}
            />
          )}
        </main>

        {/* Quiet architectural footer */}
        <footer className="mt-16 border-t border-white/[0.09] bg-[#060607]">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-5 py-8 text-xs text-[#9A968F] sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <p className="font-display text-lg text-[#F4F2EE]">Atelier Atlas</p>
            <p>
              Global Interior Architecture Collective ·{' '}
              <button
                type="button"
                onClick={() => setActiveView('studio')}
                className="text-[#C9A96E] hover:text-[#F4F2EE]"
              >
                Submit a Space
              </button>
            </p>
          </div>
        </footer>

        {/* Fullscreen Project Monograph Lightbox */}
        <MonographLightbox
          project={lightboxProject}
          studio={lightboxStudio}
          onClose={() => setLightboxProject(null)}
          onOpenStudio={handleOpenStudioById}
          onLocateOnMap={handleLocateOnMap}
        />

        {/* Architect Studio Profile Modal */}
        <StudioModal
          studio={activeStudioModal}
          projects={allProjects}
          onClose={() => setActiveStudioModal(null)}
          onOpenMonograph={setLightboxProject}
        />

        {/* Subtle toast confirmation */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed right-6 bottom-6 z-50 border px-4 py-3 text-xs shadow-2xl ${
              toast.tone === 'error'
                ? 'border-red-400/40 bg-[#1B1112] text-red-200'
                : 'border-[#C9A96E]/50 bg-[#121214] text-[#F4F2EE]'
            }`}
          >
            {toast.message}
          </div>
        )}
      </div>
    </APIProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AtelierAtlasApp />
    </ErrorBoundary>
  );
}
