import {
  AuthUser,
  ProjectRecord,
  ProjectTypology,
  StudioDiscipline,
  StudioProfile,
  WorldRegion,
} from '../types';

export interface StudioFormInput {
  studioName: string;
  leadArchitect: string;
  city: string;
  country: string;
  discipline: StudioDiscipline;
  bio: string;
  websiteUrl?: string;
  avatarUrl?: string;
  foundedYear?: number;
}

export interface ProjectFormInput {
  title: string;
  typology: ProjectTypology;
  year: number;
  areaSqm: number;
  city: string;
  country: string;
  region: WorldRegion;
  lat: number;
  lng: number;
  addressLabel: string;
  summary: string;
  materials: string[];
  coverImageUrl: string;
  galleryUrls: string[];
  published: boolean;
}

// In-memory session token (intentionally not stored in localStorage/sessionStorage)
let sessionToken: string | null = null;

export function setSessionToken(token: string | null) {
  sessionToken = token;
}

export function getSessionToken(): string | null {
  return sessionToken;
}

export function inferRegionFromCoords(lat: number, lng: number): WorldRegion {
  if (lng >= -25 && lng <= 45 && lat >= 35) return 'Europe';
  if (lng >= -25 && lng <= 60 && lat < 35) return 'Middle East & Africa';
  if (lng > 45) return 'Asia-Pacific';
  if (lat >= 15 && lng < -25) return 'North America';
  return 'Latin America';
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }

  return data;
}

export async function fetchPublishedProjects(): Promise<ProjectRecord[]> {
  const res = await apiRequest<{ projects: ProjectRecord[] }>('/api/projects');
  return res.projects;
}

export async function fetchPublicStudios(): Promise<StudioProfile[]> {
  const res = await apiRequest<{ studios: StudioProfile[] }>('/api/studios');
  return res.studios;
}

export async function registerArchitect(
  email: string,
  password: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await apiRequest<{ token: string; user: AuthUser }>(
    '/api/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }
  );
  setSessionToken(res.token);
  return res;
}

export async function loginArchitect(
  email: string,
  password: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await apiRequest<{ token: string; user: AuthUser }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }
  );
  setSessionToken(res.token);
  return res;
}

export async function logoutArchitect(): Promise<void> {
  if (sessionToken) {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
  }
  setSessionToken(null);
}

export async function fetchMyWorkspace(): Promise<{
  user: AuthUser;
  studio: StudioProfile | null;
  myProjects: ProjectRecord[];
}> {
  return apiRequest('/api/auth/me');
}

export async function saveStudioProfile(
  input: StudioFormInput
): Promise<StudioProfile> {
  const res = await apiRequest<{ studio: StudioProfile }>('/api/studios/me', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  return res.studio;
}

export async function saveProjectRecord(
  input: ProjectFormInput,
  existingProjectId?: string
): Promise<ProjectRecord> {
  if (existingProjectId) {
    const res = await apiRequest<{ project: ProjectRecord }>(
      `/api/projects/${encodeURIComponent(existingProjectId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(input),
      }
    );
    return res.project;
  }

  const res = await apiRequest<{ project: ProjectRecord }>('/api/projects', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.project;
}

export async function deleteProjectRecord(projectId: string): Promise<void> {
  await apiRequest(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
  });
}
