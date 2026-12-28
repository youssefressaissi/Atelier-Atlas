import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Compass,
  ExternalLink,
  Globe,
  MapPin,
} from 'lucide-react';
import {
  AppView,
  AuthUser,
  ProjectFilters,
  ProjectRecord,
  PublicUserProfile,
} from './types';
import {
  fetchMyWorkspace,
  fetchPublishedProjects,
  fetchPublicUsers,
  loginUser,
  logoutUser,
  registerUser,
} from './lib/apiClient';
import { SHOWCASE_PROJECTS, SHOWCASE_USERS } from './data/showcaseData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { WorldAtlasMap } from './components/WorldAtlasMap';
import { MonographLightbox } from './components/MonographLightbox';
import { CreatorWorkspace } from './components/CreatorWorkspace';
import { ArchImage } from './components/ArchImage';

interface ToastState {
  message: string;
  tone: 'success' | 'error';
}

function AtelierAtlasApp() {
  // Landing directly on the interactive world map
  const [activeView, setActiveView] = useState<AppView>('map');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  // Authenticated user state (session token lives in JS memory only)
  const [user, setUser] = useState<AuthUser | null>(null);
  const [myProjects, setMyProjects] = useState<ProjectRecord[]>([]);
  const [autoOpenProjectForm, setAutoOpenProjectForm] = useState(false);

  // Public catalog from SQLite (fallback to showcase data only if API unreachable)
  const [liveProjects, setLiveProjects] = useState<ProjectRecord[]>([]);
  const [liveUsers, setLiveUsers] = useState<PublicUserProfile[]>([]);
  const [apiLoaded, setApiLoaded] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // Filters, map selection, and lightbox
  const [filters, setFilters] = useState<ProjectFilters>({
    typology: 'All',
    region: 'All',
    searchQuery: '',
  });
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null
  );
  const [lightboxProject, setLightboxProject] = useState<ProjectRecord | null>(
    null
  );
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

  // Fetch public catalog from SQLite API on boot
  useEffect(() => {
    let active = true;

    Promise.all([fetchPublishedProjects(), fetchPublicUsers()])
      .then(([projects, users]) => {
        if (!active) return;
        setLiveProjects(projects);
        setLiveUsers(users);
        setApiLoaded(true);
      })
      .catch((err) => {
        console.error('Unable to load catalog from local API:', err);
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const refreshPublicCatalog = useCallback(async () => {
    try {
      const [projects, users] = await Promise.all([
        fetchPublishedProjects(),
        fetchPublicUsers(),
      ]);
      setLiveProjects(projects);
      setLiveUsers(users);
      setApiLoaded(true);
    } catch (err) {
      console.error('Failed to refresh public catalog:', err);
    }
  }, []);

  const allProjects = useMemo(() => {
    return apiLoaded ? liveProjects : SHOWCASE_PROJECTS;
  }, [apiLoaded, liveProjects]);

  const allUsers = useMemo(() => {
    return apiLoaded ? liveUsers : SHOWCASE_USERS;
  }, [apiLoaded, liveUsers]);

  const selectedCreator = useMemo(() => {
    if (!selectedUserId) return null;
    return allUsers.find((u) => u.id === selectedUserId) ?? null;
  }, [allUsers, selectedUserId]);

  const visibleProjects = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();
    return allProjects.filter((project) => {
      if (selectedUserId && project.userId !== selectedUserId) {
        return false;
      }
      if (filters.typology !== 'All' && project.typology !== filters.typology) {
        return false;
      }
      if (filters.region !== 'All' && project.region !== filters.region) {
        return false;
      }
      if (q) {
        const hay = `${project.title} ${project.authorName} ${project.city} ${project.country} ${project.materials.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allProjects, selectedUserId, filters]);

  const handleSelectCreator = useCallback((userId: string | null) => {
    setSelectedUserId(userId);
    setSelectedProjectId(null);
    setActiveView('map');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleResetToGlobalMap = useCallback(() => {
    setSelectedUserId(null);
    setSelectedProjectId(null);
    setFilters({ typology: 'All', region: 'All', searchQuery: '' });
    setActiveView('map');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleLogin = useCallback(
    async (email: string, password: string) => {
      await loginUser(email, password);
      const workspace = await fetchMyWorkspace();
      setUser(workspace.user);
      setMyProjects(workspace.myProjects);
      showToast('Signed in.', 'success');
    },
    [showToast]
  );

  const handleRegister = useCallback(
    async (email: string, password: string, displayName: string) => {
      const res = await registerUser(email, password, displayName);
      setUser(res.user);
      setMyProjects([]);
      await refreshPublicCatalog();
      showToast('Account created.', 'success');
    },
    [refreshPublicCatalog, showToast]
  );

  const handleSignOut = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setMyProjects([]);
    showToast('Signed out.', 'success');
    setActiveView('map');
  }, [showToast]);

  const handlePrimaryAction = useCallback(() => {
    setActiveView('profile');
    if (user) {
      setAutoOpenProjectForm(true);
    }
  }, [user]);

  const handleLocateOnMap = useCallback((project: ProjectRecord) => {
    setSelectedUserId(null);
    setSelectedProjectId(project.id);
    setActiveView('map');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleProfileSaved = useCallback(
    (updated: AuthUser) => {
      setUser(updated);
      void refreshPublicCatalog();
    },
    [refreshPublicCatalog]
  );

  const handleProjectSaved = useCallback(
    (project: ProjectRecord, isEdit: boolean) => {
      setMyProjects((prev) =>
        isEdit
          ? prev.map((p) => (p.id === project.id ? project : p))
          : [project, ...prev]
      );
      if (project.published) {
        setSelectedProjectId(project.id);
      }
      void refreshPublicCatalog();
    },
    [refreshPublicCatalog]
  );

  const handleProjectDeleted = useCallback(
    (projectId: string) => {
      setMyProjects((prev) => prev.filter((p) => p.id !== projectId));
      setSelectedProjectId((prev) => (prev === projectId ? null : prev));
      void refreshPublicCatalog();
    },
    [refreshPublicCatalog]
  );

  const lightboxAuthor = lightboxProject
    ? allUsers.find((u) => u.id === lightboxProject.userId) ?? null
    : null;

  return (
    <div className="min-h-screen bg-[#080808] text-[#F4F2EE]">
      <Header
        activeView={activeView}
        onNavigate={setActiveView}
        onResetToGlobalMap={handleResetToGlobalMap}
        onPrimaryAction={handlePrimaryAction}
        isSignedIn={Boolean(user)}
      />

      <main className="mx-auto max-w-[1440px] px-5 sm:px-8">
        {/* PRIMARY VIEW: Map-First Global Explorer & Per-User Maps */}
        {activeView === 'map' && (
          <section className="py-6">
            {/* Active user profile banner OR global map header */}
            {selectedCreator ? (
              <div className="mb-5 flex flex-col gap-5 border-b border-white/[0.09] pb-6 md:flex-row md:items-center md:justify-between">
                <div className="flex items-start gap-4">
                  <div className="h-16 w-16 shrink-0 overflow-hidden border border-[#C9A96E]/50 bg-[#141416] sm:h-20 sm:w-20">
                    <ArchImage
                      src={selectedCreator.avatarUrl ?? ''}
                      alt={selectedCreator.displayName}
                      fallbackTitle={selectedCreator.displayName.slice(0, 2)}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-[#C9A96E]">
                      Creator Map · {selectedCreator.discipline}
                      {[selectedCreator.city, selectedCreator.country]
                        .filter(Boolean)
                        .join(', ')
                        ? ` · ${[selectedCreator.city, selectedCreator.country]
                            .filter(Boolean)
                            .join(', ')}`
                        : ''}
                    </p>
                    <h1 className="mt-1 font-display text-3xl font-normal text-[#F4F2EE] sm:text-4xl">
                      {selectedCreator.displayName}
                    </h1>
                    {selectedCreator.bio && (
                      <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#9A968F]">
                        {selectedCreator.bio}
                      </p>
                    )}
                    {selectedCreator.websiteUrl &&
                      selectedCreator.websiteUrl.startsWith('https://') && (
                        <a
                          href={selectedCreator.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-xs text-[#C9A96E] hover:text-[#F4F2EE]"
                        >
                          Visit Website
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleSelectCreator(null)}
                  className="inline-flex shrink-0 items-center gap-2 border border-white/[0.16] px-4 py-2.5 text-xs text-[#F4F2EE] transition-colors hover:border-[#C9A96E] hover:text-[#C9A96E] self-start md:self-auto whitespace-nowrap"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  All Creators Map
                </button>
              </div>
            ) : (
              <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="font-display text-3xl font-normal tracking-tight text-[#F4F2EE] sm:text-4xl">
                    Explore spaces on the map
                  </h1>
                  <p className="mt-1 text-xs text-[#9A968F]">
                    Select a creator below to view only their pinned projects on the globe.
                  </p>
                </div>
                <p className="font-mono text-xs tabular-nums text-[#9A968F]">
                  {allUsers.length} {allUsers.length === 1 ? 'creator' : 'creators'} ·{' '}
                  {allProjects.length} {allProjects.length === 1 ? 'project' : 'projects'}
                </p>
              </div>
            )}

            {/* Horizontal Behance-like creator selector strip */}
            <div
              role="tablist"
              aria-label="Filter map by creator"
              className="no-scrollbar mb-5 flex items-center gap-2 overflow-x-auto pb-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedUserId === null}
                onClick={() => handleSelectCreator(null)}
                className={`inline-flex shrink-0 items-center gap-2 border px-3.5 py-2 text-xs transition-colors whitespace-nowrap ${
                  selectedUserId === null
                    ? 'border-[#C9A96E] bg-[#C9A96E] font-medium text-[#080808]'
                    : 'border-white/[0.12] bg-[#0F0F11] text-[#F4F2EE] hover:border-[#C9A96E]/60'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                All Creators
              </button>

              {allUsers.map((creator) => {
                const active = selectedUserId === creator.id;
                const count = allProjects.filter(
                  (p) => p.userId === creator.id
                ).length;
                return (
                  <button
                    key={creator.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleSelectCreator(creator.id)}
                    className={`inline-flex shrink-0 items-center gap-2.5 border py-1.5 pr-3.5 pl-1.5 text-xs transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#C9A96E] bg-[#1A1814] font-medium text-[#C9A96E]'
                        : 'border-white/[0.1] bg-[#0F0F11] text-[#F4F2EE]/90 hover:border-white/30'
                    }`}
                  >
                    <span className="h-6 w-6 shrink-0 overflow-hidden bg-[#18181A]">
                      <ArchImage
                        src={creator.avatarUrl ?? ''}
                        alt=""
                        fallbackTitle={creator.displayName.slice(0, 1)}
                        className="h-full w-full"
                      />
                    </span>
                    <span>{creator.displayName}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        active ? 'text-[#C9A96E]/80' : 'text-[#9A968F]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Interactive World Map */}
            <WorldAtlasMap
              projects={visibleProjects}
              selectedProjectId={selectedProjectId}
              focusScopeKey={selectedUserId ?? 'all'}
              onSelectProject={setSelectedProjectId}
              onOpenMonograph={setLightboxProject}
              onSelectCreator={handleSelectCreator}
              className="h-[calc(100vh-290px)] min-h-[440px] max-h-[680px]"
            />

            {/* Synchronized FilterBar & Behance-style Project Grid */}
            <div className="mt-10">
              <FilterBar
                filters={filters}
                totalCount={visibleProjects.length}
                onChange={setFilters}
              />

              {loadingCatalog ? (
                <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="aspect-[4/3] animate-pulse bg-[#141416]" />
                  ))}
                </div>
              ) : visibleProjects.length === 0 ? (
                <div className="mt-10 border border-dashed border-white/[0.12] bg-[#0C0C0E] p-12 text-center">
                  <Compass
                    className="mx-auto mb-3 h-6 w-6 text-[#9A968F]"
                    strokeWidth={1.3}
                  />
                  <h2 className="font-display text-2xl text-[#F4F2EE]">
                    {selectedCreator
                      ? `${selectedCreator.displayName} hasn't pinned any matching projects yet`
                      : 'No matching projects'}
                  </h2>
                  <p className="mt-2 text-xs text-[#9A968F]">
                    Try clearing your filters or return to all creators.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetToGlobalMap}
                    className="mt-5 border border-white/15 px-4 py-2 text-xs text-[#C9A96E] hover:border-[#C9A96E]"
                  >
                    Show All Projects
                  </button>
                </div>
              ) : (
                <div className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleProjects.map((project) => (
                    <article key={project.id} className="group flex flex-col">
                      <button
                        type="button"
                        onClick={() => setLightboxProject(project)}
                        className="relative aspect-[4/3] w-full overflow-hidden border border-white/[0.08] bg-[#121214] text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A96E]"
                      >
                        <ArchImage
                          src={project.coverImageUrl}
                          alt={project.title}
                          fallbackTitle={project.title}
                          fallbackSubtitle={`${project.city}, ${project.country}`}
                          className="h-full w-full transition-transform duration-700 ease-atelier group-hover:scale-[1.03]"
                        />
                      </button>

                      <div className="mt-3.5 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-[#9A968F]">
                            {project.typology} · {project.city}, {project.country} ·{' '}
                            {project.year}
                          </p>
                          <button
                            type="button"
                            onClick={() => setLightboxProject(project)}
                            className="mt-0.5 block truncate text-left font-display text-2xl text-[#F4F2EE] transition-colors group-hover:text-[#C9A96E]"
                          >
                            {project.title}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectCreator(project.userId)}
                            className="mt-1 inline-flex items-center gap-2 text-xs text-[#9A968F] transition-colors hover:text-[#F4F2EE]"
                          >
                            <span className="h-4 w-4 overflow-hidden bg-[#18181A]">
                              <ArchImage
                                src={project.authorAvatarUrl ?? ''}
                                alt=""
                                fallbackTitle={project.authorName.slice(0, 1)}
                                className="h-full w-full"
                              />
                            </span>
                            {project.authorName}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProjectId(project.id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          aria-label={`Focus ${project.title} on map`}
                          className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center border border-white/[0.12] text-[#9A968F] transition-colors hover:border-[#C9A96E] hover:text-[#C9A96E]"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* CREATORS DIRECTORY: Pick any user to open their personal globe */}
        {activeView === 'creators' && (
          <section className="py-10">
            <div className="border-b border-white/[0.09] pb-8">
              <p className="text-xs text-[#C9A96E]">Community Directory</p>
              <h1 className="mt-2 font-display text-4xl font-normal text-[#F4F2EE] sm:text-5xl">
                Creators &amp; Their Maps
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#9A968F]">
                Select any creator below to open their profile and inspect only their pinned projects on the world map.
              </p>
            </div>

            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {allUsers.map((creator) => {
                const count = allProjects.filter(
                  (p) => p.userId === creator.id
                ).length;
                const loc = [creator.city, creator.country]
                  .filter(Boolean)
                  .join(', ');
                return (
                  <button
                    key={creator.id}
                    type="button"
                    onClick={() => handleSelectCreator(creator.id)}
                    className="group flex flex-col border border-white/[0.09] bg-[#0F0F11] p-6 text-left transition-colors hover:border-[#C9A96E]/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A96E]"
                  >
                    <div className="flex items-start gap-4">
                      <div className="h-20 w-20 shrink-0 overflow-hidden border border-white/[0.1] bg-[#161618]">
                        <ArchImage
                          src={creator.avatarUrl ?? ''}
                          alt={creator.displayName}
                          fallbackTitle={creator.displayName.slice(0, 2)}
                          className="h-full w-full"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#9A968F]">
                          {creator.discipline}
                          {loc ? ` · ${loc}` : ''}
                        </p>
                        <h2 className="mt-1 font-display text-2xl text-[#F4F2EE] transition-colors group-hover:text-[#C9A96E]">
                          {creator.displayName}
                        </h2>
                        <p className="mt-0.5 text-xs text-[#9A968F]">
                          @{creator.username}
                        </p>
                      </div>
                    </div>

                    {creator.bio && (
                      <p className="mt-5 line-clamp-3 text-sm leading-relaxed text-[#9A968F]">
                        {creator.bio}
                      </p>
                    )}

                    <div className="mt-auto flex items-center justify-between border-t border-white/[0.08] pt-4 text-xs">
                      <span className="font-mono tabular-nums text-[#9A968F]">
                        {count} {count === 1 ? 'project' : 'projects'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#C9A96E]">
                        Open User&apos;s Map
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* MY PROFILE & PROJECT MANAGEMENT */}
        {activeView === 'profile' && (
          <CreatorWorkspace
            user={user}
            myProjects={myProjects}
            onLogin={handleLogin}
            onRegister={handleRegister}
            onSignOut={handleSignOut}
            onProfileSaved={handleProfileSaved}
            onProjectSaved={handleProjectSaved}
            onProjectDeleted={handleProjectDeleted}
            onViewMyPublicMap={() => {
              if (user) {
                void refreshPublicCatalog();
                handleSelectCreator(user.id);
              }
            }}
            onToast={showToast}
            autoOpenProjectForm={autoOpenProjectForm}
            onConsumeAutoOpen={() => setAutoOpenProjectForm(false)}
          />
        )}
      </main>

      {/* Quiet footer */}
      <footer className="mt-16 border-t border-white/[0.09] bg-[#060607]">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-5 py-8 text-xs text-[#9A968F] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p className="font-display text-lg text-[#F4F2EE]">Atelier Atlas</p>
          <p>
            Global portfolio map ·{' '}
            <button
              type="button"
              onClick={() => setActiveView('profile')}
              className="text-[#C9A96E] hover:text-[#F4F2EE]"
            >
              {user ? 'Manage Your Projects' : 'Create Your Map'}
            </button>
          </p>
        </div>
      </footer>

      {/* Project Lightbox */}
      <MonographLightbox
        project={lightboxProject}
        author={lightboxAuthor}
        onClose={() => setLightboxProject(null)}
        onViewCreatorMap={(userId) => handleSelectCreator(userId)}
        onLocateOnMap={handleLocateOnMap}
      />

      {/* Toast confirmation */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-6 bottom-6 z-[1200] border px-4 py-3 text-xs shadow-2xl ${
            toast.tone === 'error'
              ? 'border-red-400/40 bg-[#1B1112] text-red-200'
              : 'border-[#C9A96E]/50 bg-[#121214] text-[#F4F2EE]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AtelierAtlasApp />
    </ErrorBoundary>
  );
}
