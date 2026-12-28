import React, { FormEvent, useEffect, useState } from 'react';
import {
  Edit3,
  Loader2,
  LogOut,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  AuthUser,
  DISCIPLINE_OPTIONS,
  FIELD_LIMITS,
  ProjectRecord,
  ProjectTypology,
  REGION_OPTIONS,
  StudioDiscipline,
  StudioProfile,
  TYPOLOGY_OPTIONS,
  WorldRegion,
} from '../types';
import {
  deleteProjectRecord,
  ProjectFormInput,
  saveProjectRecord,
  saveStudioProfile,
  StudioFormInput,
} from '../lib/apiClient';
import { PlaceSearchInput, ResolvedPlaceLocation } from './PlaceSearchInput';
import { ArchImage } from './ArchImage';

interface StudioWorkspaceProps {
  user: AuthUser | null;
  authReady: boolean;
  studio: StudioProfile | null;
  myProjects: ProjectRecord[];
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (email: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onStudioSaved: (studio: StudioProfile) => void;
  onProjectSaved: (project: ProjectRecord, isEdit: boolean) => void;
  onProjectDeleted: (projectId: string) => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
  autoOpenProjectForm?: boolean;
  onConsumeAutoOpen?: () => void;
}

const DEFAULT_PROJECT_FORM: ProjectFormInput = {
  title: '',
  typology: 'Residential',
  year: new Date().getFullYear(),
  areaSqm: 220,
  city: '',
  country: '',
  region: 'Europe',
  lat: 48.8566,
  lng: 2.3522,
  addressLabel: '',
  summary: '',
  materials: [],
  coverImageUrl: '',
  galleryUrls: [],
  published: true,
};

export function StudioWorkspace({
  user,
  authReady,
  studio,
  myProjects,
  onLogin,
  onRegister,
  onSignOut,
  onStudioSaved,
  onProjectSaved,
  onProjectDeleted,
  onToast,
  autoOpenProjectForm = false,
  onConsumeAutoOpen,
}: StudioWorkspaceProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Studio profile form state
  const [studioForm, setStudioForm] = useState<StudioFormInput>({
    studioName: '',
    leadArchitect: '',
    city: '',
    country: '',
    discipline: 'Multidisciplinary',
    bio: '',
    websiteUrl: '',
    avatarUrl: '',
    foundedYear: 2020,
  });
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingStudio, setSavingStudio] = useState(false);

  // Project drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [projectForm, setProjectForm] =
    useState<ProjectFormInput>(DEFAULT_PROJECT_FORM);
  const [materialsText, setMaterialsText] = useState('');
  const [galleryText, setGalleryText] = useState('');
  const [savingProject, setSavingProject] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (studio) {
      setStudioForm({
        studioName: studio.studioName,
        leadArchitect: studio.leadArchitect,
        city: studio.city,
        country: studio.country,
        discipline: studio.discipline,
        bio: studio.bio,
        websiteUrl: studio.websiteUrl ?? '',
        avatarUrl: studio.avatarUrl ?? '',
        foundedYear: studio.foundedYear ?? 2020,
      });
    }
  }, [studio]);

  useEffect(() => {
    if (autoOpenProjectForm && studio) {
      openNewProjectDrawer();
      onConsumeAutoOpen?.();
    }
  }, [autoOpenProjectForm, studio]);

  const openNewProjectDrawer = () => {
    setEditingProjectId(null);
    setProjectForm(DEFAULT_PROJECT_FORM);
    setMaterialsText('');
    setGalleryText('');
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEditProjectDrawer = (project: ProjectRecord) => {
    setEditingProjectId(project.id);
    setProjectForm({
      title: project.title,
      typology: project.typology,
      year: project.year,
      areaSqm: project.areaSqm,
      city: project.city,
      country: project.country,
      region: project.region,
      lat: project.lat,
      lng: project.lng,
      addressLabel: project.addressLabel,
      summary: project.summary,
      materials: project.materials,
      coverImageUrl: project.coverImageUrl,
      galleryUrls: project.galleryUrls,
      published: project.published,
    });
    setMaterialsText(project.materials.join(', '));
    setGalleryText(project.galleryUrls.join('\n'));
    setFormError(null);
    setDrawerOpen(true);
  };

  const handlePlaceResolved = (loc: ResolvedPlaceLocation) => {
    setProjectForm((prev) => ({
      ...prev,
      addressLabel: loc.addressLabel,
      city: loc.city,
      country: loc.country,
      region: loc.region,
      lat: loc.lat,
      lng: loc.lng,
    }));
  };

  const handleSaveStudio = async (e: FormEvent) => {
    e.preventDefault();
    setSavingStudio(true);
    setFormError(null);
    try {
      const saved = await saveStudioProfile(studioForm);
      onStudioSaved(saved);
      setEditingProfile(false);
      onToast(
        studio ? 'Studio profile updated.' : 'Studio profile created.',
        'success'
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to save studio profile.';
      setFormError(message);
      onToast('Could not save studio profile.', 'error');
    } finally {
      setSavingStudio(false);
    }
  };

  const handleSaveProject = async (e: FormEvent) => {
    e.preventDefault();
    if (!studio) return;
    setSavingProject(true);
    setFormError(null);
    try {
      const materials = materialsText
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean)
        .slice(0, FIELD_LIMITS.maxMaterials);

      const galleryUrls = galleryText
        .split('\n')
        .map((u) => u.trim())
        .filter(Boolean)
        .slice(0, FIELD_LIMITS.maxGalleryUrls);

      const saved = await saveProjectRecord(
        { ...projectForm, materials, galleryUrls },
        editingProjectId ?? undefined
      );
      onProjectSaved(saved, Boolean(editingProjectId));
      setDrawerOpen(false);
      onToast(
        editingProjectId
          ? 'Project monograph updated.'
          : 'Project pinned to world map.',
        'success'
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to save project.';
      setFormError(message);
      onToast('Could not publish project.', 'error');
    } finally {
      setSavingProject(false);
    }
  };

  const handleDelete = async (projectId: string) => {
    setDeletingId(projectId);
    try {
      await deleteProjectRecord(projectId);
      onProjectDeleted(projectId);
      setConfirmDeleteId(null);
      onToast('Project removed from map.', 'success');
    } catch (err) {
      console.error(err);
      onToast('Failed to delete project.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  if (!authReady) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-[#C9A96E]" />
      </div>
    );
  }

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const email = authEmail.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    if (authMode === 'register' && authPassword.length < 8) {
      setAuthError('Password must be at least 8 characters long.');
      return;
    }
    if (!authPassword) {
      setAuthError('Please enter your password.');
      return;
    }

    setAuthSubmitting(true);
    try {
      if (authMode === 'register') {
        await onRegister(email, authPassword);
      } else {
        await onLogin(email, authPassword);
      }
      setAuthPassword('');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Authentication failed.'
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  // Signed-out state
  if (!user) {
    return (
      <section className="mx-auto max-w-md py-16">
        <div className="text-center">
          <p className="text-xs text-[#C9A96E]">Architect Portal</p>
          <h2 className="mt-3 font-display text-4xl font-normal text-[#F4F2EE] sm:text-5xl">
            Pin your studio&apos;s work on the world map
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[#9A968F]">
            Sign in or create a local architect account to manage your studio profile and publish monographs directly to the Atelier Atlas SQLite database.
          </p>
        </div>

        <div className="mt-8 border border-white/[0.1] bg-[#0D0D0F] p-6 sm:p-8">
          <div className="flex border-b border-white/[0.09] pb-4 text-xs">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError(null);
              }}
              className={`mr-6 pb-1 transition-colors ${
                authMode === 'login'
                  ? 'border-b border-[#C9A96E] font-medium text-[#F4F2EE]'
                  : 'text-[#9A968F] hover:text-[#F4F2EE]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError(null);
              }}
              className={`pb-1 transition-colors ${
                authMode === 'register'
                  ? 'border-b border-[#C9A96E] font-medium text-[#F4F2EE]'
                  : 'text-[#9A968F] hover:text-[#F4F2EE]'
              }`}
            >
              Create Account
            </button>
          </div>

          {authError && (
            <div className="mt-5 border border-red-400/30 bg-[#1B1112] px-4 py-3 text-xs text-red-200">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-5">
            <label className="block">
              <span className="text-xs text-[#9A968F]">Email Address</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="architect@studio.com"
                className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2.5 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs text-[#9A968F]">
                Password{authMode === 'register' ? ' (min 8 characters)' : ''}
              </span>
              <input
                type="password"
                required
                autoComplete={
                  authMode === 'register' ? 'new-password' : 'current-password'
                }
                minLength={authMode === 'register' ? 8 : 1}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2.5 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
              />
            </label>

            <button
              type="submit"
              disabled={authSubmitting}
              className="flex w-full items-center justify-center gap-2 bg-[#C9A96E] px-6 py-3 text-xs font-medium text-[#080808] transition-colors hover:bg-[#D8BA82] disabled:opacity-60"
            >
              {authSubmitting && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {authMode === 'register'
                ? 'Create Architect Account'
                : 'Sign In to Studio'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  // First-time onboarding OR edit studio profile
  if (!studio || editingProfile) {
    return (
      <section className="mx-auto max-w-2xl py-10">
        <div className="flex items-start justify-between border-b border-white/[0.09] pb-6">
          <div>
            <p className="text-xs text-[#C9A96E]">
              {studio ? 'Studio Settings' : 'Studio Onboarding'}
            </p>
            <h2 className="mt-2 font-display text-4xl font-normal text-[#F4F2EE]">
              {studio ? 'Edit studio profile' : 'Create your studio profile'}
            </h2>
            <p className="mt-2 text-sm text-[#9A968F]">
              Public details shown alongside your pinned projects. Your email stays strictly private.
            </p>
          </div>
          {studio && (
            <button
              type="button"
              onClick={() => setEditingProfile(false)}
              className="border border-white/15 px-4 py-2 text-xs text-[#F4F2EE] hover:border-[#C9A96E]"
            >
              Cancel
            </button>
          )}
        </div>

        {formError && (
          <div className="mt-6 border border-red-400/30 bg-[#1B1112] px-4 py-3 text-xs text-red-200">
            {formError}
          </div>
        )}

        <form onSubmit={handleSaveStudio} className="mt-8 space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-[#9A968F]">Studio Name</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={FIELD_LIMITS.studioNameMax}
                value={studioForm.studioName}
                onChange={(e) =>
                  setStudioForm((p) => ({ ...p, studioName: e.target.value }))
                }
                placeholder="e.g. Atelier Sorel"
                className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2.5 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#9A968F]">Lead Architect</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={FIELD_LIMITS.leadArchitectMax}
                value={studioForm.leadArchitect}
                onChange={(e) =>
                  setStudioForm((p) => ({ ...p, leadArchitect: e.target.value }))
                }
                placeholder="Principal designer name"
                className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2.5 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
              />
            </label>
          </div>

          <div className="grid gap-5 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs text-[#9A968F]">City</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={FIELD_LIMITS.cityMax}
                value={studioForm.city}
                onChange={(e) =>
                  setStudioForm((p) => ({ ...p, city: e.target.value }))
                }
                className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2.5 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#9A968F]">Country</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={FIELD_LIMITS.countryMax}
                value={studioForm.country}
                onChange={(e) =>
                  setStudioForm((p) => ({ ...p, country: e.target.value }))
                }
                className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2.5 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#9A968F]">Founded</span>
              <input
                type="number"
                min={1900}
                max={2100}
                value={studioForm.foundedYear ?? ''}
                onChange={(e) =>
                  setStudioForm((p) => ({
                    ...p,
                    foundedYear: e.target.value ? Number(e.target.value) : undefined,
                  }))
                }
                className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
              />
            </label>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-[#9A968F]">Primary Discipline</span>
              <select
                value={studioForm.discipline}
                onChange={(e) =>
                  setStudioForm((p) => ({
                    ...p,
                    discipline: e.target.value as StudioDiscipline,
                  }))
                }
                className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2.5 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
              >
                {DISCIPLINE_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-[#9A968F]">
                Studio Website (optional HTTPS)
              </span>
              <input
                type="url"
                maxLength={FIELD_LIMITS.websiteUrlMax}
                value={studioForm.websiteUrl}
                onChange={(e) =>
                  setStudioForm((p) => ({ ...p, websiteUrl: e.target.value }))
                }
                placeholder="https://yourstudio.com"
                className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2.5 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs text-[#9A968F]">
              Studio Portrait / Image URL (optional HTTPS)
            </span>
            <input
              type="url"
              maxLength={FIELD_LIMITS.avatarUrlMax}
              value={studioForm.avatarUrl}
              onChange={(e) =>
                setStudioForm((p) => ({ ...p, avatarUrl: e.target.value }))
              }
              placeholder="https://..."
              className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2.5 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs text-[#9A968F]">Practice Bio</span>
            <textarea
              rows={4}
              maxLength={FIELD_LIMITS.bioMax}
              value={studioForm.bio}
              onChange={(e) =>
                setStudioForm((p) => ({ ...p, bio: e.target.value }))
              }
              placeholder="Describe your design language, materiality, and architectural focus..."
              className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2.5 text-sm leading-relaxed text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
            />
          </label>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={savingStudio}
              className="inline-flex items-center gap-2 bg-[#C9A96E] px-6 py-2.5 text-xs font-medium text-[#080808] transition-colors hover:bg-[#D8BA82] disabled:opacity-60"
            >
              {savingStudio && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {studio ? 'Save Changes' : 'Launch Studio Profile'}
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="px-4 py-2.5 text-xs text-[#9A968F] hover:text-[#F4F2EE]"
            >
              Sign Out
            </button>
          </div>
        </form>
      </section>
    );
  }

  // Signed-in studio management dashboard
  return (
    <section className="py-10">
      <div className="flex flex-col gap-6 border-b border-white/[0.09] pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs text-[#C9A96E]">
            {studio.discipline} · {studio.city}, {studio.country}
          </p>
          <h2 className="mt-2 font-display text-4xl font-normal text-[#F4F2EE] sm:text-5xl">
            {studio.studioName}
          </h2>
          <p className="mt-2 text-sm text-[#9A968F]">
            Principal: {studio.leadArchitect} · {myProjects.length}{' '}
            {myProjects.length === 1 ? 'pinned project' : 'pinned projects'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={openNewProjectDrawer}
            className="inline-flex items-center gap-2 bg-[#C9A96E] px-5 py-2.5 text-xs font-medium text-[#080808] transition-colors hover:bg-[#D8BA82] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Project
          </button>
          <button
            type="button"
            onClick={() => setEditingProfile(true)}
            className="inline-flex items-center gap-1.5 border border-white/15 px-4 py-2.5 text-xs text-[#F4F2EE] transition-colors hover:border-[#C9A96E] whitespace-nowrap"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit Profile
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 border border-white/10 px-4 py-2.5 text-xs text-[#9A968F] transition-colors hover:text-[#F4F2EE] whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {myProjects.length === 0 ? (
        <div className="my-12 border border-dashed border-white/[0.14] bg-[#0D0D0F] p-12 text-center">
          <MapPin
            className="mx-auto mb-3 h-6 w-6 text-[#C9A96E]/80"
            strokeWidth={1.4}
          />
          <h3 className="font-display text-2xl text-[#F4F2EE]">
            No projects pinned yet
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#9A968F]">
            Publish your first completed interior to place a marker on the interactive world map and join the collective discovery gallery.
          </p>
          <button
            type="button"
            onClick={openNewProjectDrawer}
            className="mt-6 bg-[#C9A96E] px-6 py-2.5 text-xs font-medium text-[#080808] hover:bg-[#D8BA82]"
          >
            Publish First Monograph
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {myProjects.map((project) => (
            <article
              key={project.id}
              className="flex flex-col border border-white/[0.09] bg-[#111113]"
            >
              <ArchImage
                src={project.coverImageUrl}
                alt={project.title}
                fallbackTitle={project.title}
                fallbackSubtitle={project.city}
                className="aspect-[4/3] w-full"
              />
              <div className="flex flex-1 flex-col p-5">
                <p className="text-[11px] text-[#9A968F]">
                  {project.typology} · {project.year} ·{' '}
                  {project.published ? 'Published' : 'Draft'}
                </p>
                <h3 className="mt-1 font-display text-2xl text-[#F4F2EE]">
                  {project.title}
                </h3>
                <p className="mt-1 text-xs text-[#9A968F]">
                  {project.city}, {project.country}
                </p>
                <p className="mt-2 font-mono text-[11px] tabular-nums text-[#9A968F]/80">
                  {project.lat.toFixed(4)}, {project.lng.toFixed(4)}
                </p>

                <div className="mt-auto flex items-center justify-between border-t border-white/[0.08] pt-4">
                  <button
                    type="button"
                    onClick={() => openEditProjectDrawer(project)}
                    className="inline-flex items-center gap-1.5 text-xs text-[#C9A96E] hover:text-[#F4F2EE]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>

                  {confirmDeleteId === project.id ? (
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        disabled={deletingId === project.id}
                        onClick={() => void handleDelete(project.id)}
                        className="text-red-300 hover:text-red-200 underline"
                      >
                        {deletingId === project.id ? 'Removing...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-[#9A968F] hover:text-[#F4F2EE]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(project.id)}
                      className="inline-flex items-center gap-1 text-xs text-[#9A968F] hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Slide-over drawer for Add / Edit Project */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingProjectId ? 'Edit project' : 'Add project'}
          className="fixed inset-0 z-50 flex justify-end bg-[#050506]/80 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="h-full w-full max-w-xl overflow-y-auto border-l border-white/[0.12] bg-[#0D0D0F] p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-white/[0.09] pb-5">
              <div>
                <p className="text-xs text-[#C9A96E]">Monograph Entry</p>
                <h3 className="mt-1 font-display text-3xl text-[#F4F2EE]">
                  {editingProjectId ? 'Edit Project' : 'Pin New Project'}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close drawer"
                onClick={() => setDrawerOpen(false)}
                className="flex h-9 w-9 items-center justify-center border border-white/15 text-[#F4F2EE] hover:border-[#C9A96E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="mt-5 border border-red-400/30 bg-[#1B1112] px-4 py-3 text-xs text-red-200">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveProject} className="mt-6 space-y-5">
              <label className="block">
                <span className="text-xs text-[#9A968F]">Project Title</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={FIELD_LIMITS.projectTitleMax}
                  value={projectForm.title}
                  onChange={(e) =>
                    setProjectForm((p) => ({ ...p, title: e.target.value }))
                  }
                  placeholder="e.g. Obsidian Courtyard Residence"
                  className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2.5 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
                />
              </label>

              <div>
                <span className="mb-1.5 block text-xs text-[#9A968F]">
                  Location Search (OpenStreetMap)
                </span>
                <PlaceSearchInput
                  initialValue={projectForm.addressLabel}
                  placeholder="Search street address, district, or city..."
                  onPlaceResolved={handlePlaceResolved}
                />
                {projectForm.city && (
                  <p className="mt-2 font-mono text-[11px] tabular-nums text-[#C9A96E]">
                    {projectForm.city}, {projectForm.country} ·{' '}
                    {projectForm.lat.toFixed(4)}, {projectForm.lng.toFixed(4)}
                  </p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs text-[#9A968F]">City</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={FIELD_LIMITS.cityMax}
                    value={projectForm.city}
                    onChange={(e) =>
                      setProjectForm((p) => ({ ...p, city: e.target.value }))
                    }
                    className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-[#9A968F]">Country</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={FIELD_LIMITS.countryMax}
                    value={projectForm.country}
                    onChange={(e) =>
                      setProjectForm((p) => ({ ...p, country: e.target.value }))
                    }
                    className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs text-[#9A968F]">Typology</span>
                  <select
                    value={projectForm.typology}
                    onChange={(e) =>
                      setProjectForm((p) => ({
                        ...p,
                        typology: e.target.value as ProjectTypology,
                      }))
                    }
                    className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
                  >
                    {TYPOLOGY_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs text-[#9A968F]">World Region</span>
                  <select
                    value={projectForm.region}
                    onChange={(e) =>
                      setProjectForm((p) => ({
                        ...p,
                        region: e.target.value as WorldRegion,
                      }))
                    }
                    className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
                  >
                    {REGION_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs text-[#9A968F]">Completion Year</span>
                  <input
                    type="number"
                    required
                    min={1900}
                    max={2100}
                    value={projectForm.year}
                    onChange={(e) =>
                      setProjectForm((p) => ({
                        ...p,
                        year: Number(e.target.value),
                      }))
                    }
                    className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2 font-mono text-sm tabular-nums text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-[#9A968F]">Floor Area (m²)</span>
                  <input
                    type="number"
                    required
                    min={5}
                    max={500000}
                    value={projectForm.areaSqm}
                    onChange={(e) =>
                      setProjectForm((p) => ({
                        ...p,
                        areaSqm: Number(e.target.value),
                      }))
                    }
                    className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2 font-mono text-sm tabular-nums text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs text-[#9A968F]">
                  Architectural Narrative
                </span>
                <textarea
                  rows={4}
                  required
                  minLength={10}
                  maxLength={FIELD_LIMITS.summaryMax}
                  value={projectForm.summary}
                  onChange={(e) =>
                    setProjectForm((p) => ({ ...p, summary: e.target.value }))
                  }
                  placeholder="Describe the spatial concept, light strategy, and material atmosphere..."
                  className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2.5 text-sm leading-relaxed text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs text-[#9A968F]">
                  Primary Materials (comma separated, max 8)
                </span>
                <input
                  type="text"
                  value={materialsText}
                  onChange={(e) => setMaterialsText(e.target.value)}
                  placeholder="Charred cedar, Honed basalt, Aged brass"
                  className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs text-[#9A968F]">
                  Cover Image URL (HTTPS)
                </span>
                <input
                  type="url"
                  maxLength={FIELD_LIMITS.coverImageUrlMax}
                  value={projectForm.coverImageUrl}
                  onChange={(e) =>
                    setProjectForm((p) => ({
                      ...p,
                      coverImageUrl: e.target.value,
                    }))
                  }
                  placeholder="https://..."
                  className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2 text-sm text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs text-[#9A968F]">
                  Additional Gallery URLs (one HTTPS URL per line, max 6)
                </span>
                <textarea
                  rows={2}
                  value={galleryText}
                  onChange={(e) => setGalleryText(e.target.value)}
                  placeholder="https://..."
                  className="mt-1.5 w-full border border-white/[0.14] bg-[#0F0F11] px-3.5 py-2 text-xs text-[#F4F2EE] focus:border-[#C9A96E] focus:outline-none"
                />
              </label>

              <label className="flex items-center gap-2.5 text-xs text-[#F4F2EE]">
                <input
                  type="checkbox"
                  checked={projectForm.published}
                  onChange={(e) =>
                    setProjectForm((p) => ({
                      ...p,
                      published: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[#C9A96E]"
                />
                Publish immediately to the public world map
              </label>

              <div className="flex items-center gap-3 border-t border-white/[0.09] pt-5">
                <button
                  type="submit"
                  disabled={savingProject}
                  className="inline-flex items-center gap-2 bg-[#C9A96E] px-6 py-2.5 text-xs font-medium text-[#080808] transition-colors hover:bg-[#D8BA82] disabled:opacity-60"
                >
                  {savingProject && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {editingProjectId ? 'Save Changes' : 'Publish to Map'}
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="border border-white/15 px-5 py-2.5 text-xs text-[#F4F2EE] hover:border-white/30"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
