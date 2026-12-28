import type {
  AuthUser,
  CreatorDiscipline,
  ProjectRecord,
  ProjectTypology,
  PublicUserProfile,
  WorldRegion,
} from '../types';

export interface ProfileFormInput {
  displayName: string;
  username: string;
  city: string;
  country: string;
  discipline: CreatorDiscipline;
  bio: string;
  websiteUrl?: string;
  avatarUrl?: string;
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

export async function fetchPublishedProjects(
  userId?: string
): Promise<ProjectRecord[]> {
  const query = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await apiRequest<{ projects: ProjectRecord[] }>(
    `/api/projects${query}`
  );
  return res.projects;
}

export async function fetchPublicUsers(): Promise<PublicUserProfile[]> {
  const res = await apiRequest<{ users: PublicUserProfile[] }>('/api/users');
  return res.users;
}

export async function registerUser(
  email: string,
  password: string,
  displayName: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await apiRequest<{ token: string; user: AuthUser }>(
    '/api/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    }
  );
  setSessionToken(res.token);
  return res;
}

export async function loginUser(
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

export async function logoutUser(): Promise<void> {
  if (sessionToken) {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
  }
  setSessionToken(null);
}

export async function fetchMyWorkspace(): Promise<{
  user: AuthUser;
  myProjects: ProjectRecord[];
}> {
  return apiRequest('/api/auth/me');
}

export async function saveMyProfile(
  input: ProfileFormInput
): Promise<AuthUser> {
  const res = await apiRequest<{ user: AuthUser }>('/api/users/me', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  return res.user;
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

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export async function uploadImageFile(file: File): Promise<{
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
}> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Please choose a JPEG, PNG, WebP, or GIF image.');
  }
  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Image must be between 1 byte and 5 MB.');
  }

  const headers: Record<string, string> = {
    'Content-Type': file.type,
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }

  const res = await fetch('/api/images', {
    method: 'POST',
    headers,
    body: file,
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    id?: string;
    url?: string;
    mimeType?: string;
    sizeBytes?: number;
  };

  if (!res.ok || !data.url || !data.id) {
    throw new Error(data.error || `Image upload failed (${res.status})`);
  }

  return {
    id: data.id,
    url: data.url,
    mimeType: data.mimeType || file.type,
    sizeBytes: data.sizeBytes || file.size,
  };
}
