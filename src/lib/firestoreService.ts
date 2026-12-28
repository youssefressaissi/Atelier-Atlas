import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isValidImageUrl,
  OperationType,
  sanitizeId,
} from './firebase';
import {
  FIELD_LIMITS,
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

export function inferRegionFromCoords(lat: number, lng: number): WorldRegion {
  if (lng >= -25 && lng <= 45 && lat >= 35) return 'Europe';
  if (lng >= -25 && lng <= 60 && lat < 35) return 'Middle East & Africa';
  if (lng > 45) return 'Asia-Pacific';
  if (lat >= 15 && lng < -25) return 'North America';
  return 'Latin America';
}

export async function fetchPublishedProjects(): Promise<ProjectRecord[]> {
  const path = 'projects';
  try {
    const q = query(
      collection(db, path),
      where('published', '==', true),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMyProjects(uid: string): Promise<ProjectRecord[]> {
  const path = 'projects';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicStudios(): Promise<StudioProfile[]> {
  const path = 'studios';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudioProfile, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStudioById(studioId: string): Promise<StudioProfile | null> {
  const path = `studios/${studioId}`;
  try {
    const snap = await getDoc(doc(db, 'studios', studioId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<StudioProfile, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertArchitectAccount(email: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const path = `users/${uid}/private/account`;
  const ref = doc(db, 'users', uid, 'private', 'account');
  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        email: email.slice(0, 200),
        role: 'architect',
        onboardedAt: serverTimestamp(),
      });
    } else if (existingSnap.data()?.email !== email) {
      await updateDoc(ref, { email: email.slice(0, 200) });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveStudioProfile(
  input: StudioFormInput,
  isNew: boolean
): Promise<StudioProfile> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in to save your studio profile.');

  const studioName = input.studioName.trim().slice(0, FIELD_LIMITS.studioNameMax);
  const leadArchitect = input.leadArchitect.trim().slice(0, FIELD_LIMITS.leadArchitectMax);
  const city = input.city.trim().slice(0, FIELD_LIMITS.cityMax);
  const country = input.country.trim().slice(0, FIELD_LIMITS.countryMax);
  const bio = input.bio.trim().slice(0, FIELD_LIMITS.bioMax);
  const websiteUrl = (input.websiteUrl ?? '').trim().slice(0, FIELD_LIMITS.websiteUrlMax);
  const avatarUrl = (input.avatarUrl ?? '').trim().slice(0, FIELD_LIMITS.avatarUrlMax);

  if (studioName.length < 2 || leadArchitect.length < 2 || city.length < 2 || country.length < 2) {
    throw new Error('Studio name, lead architect, city, and country must each be at least 2 characters.');
  }
  if (!isValidImageUrl(websiteUrl)) {
    throw new Error('Website URL must start with https://');
  }
  if (!isValidImageUrl(avatarUrl)) {
    throw new Error('Avatar image URL must start with https://');
  }

  const payload: Record<string, unknown> = {
    studioName,
    leadArchitect,
    city,
    country,
    discipline: input.discipline,
    bio,
    websiteUrl,
    avatarUrl,
    updatedAt: serverTimestamp(),
  };

  if (
    typeof input.foundedYear === 'number' &&
    Number.isInteger(input.foundedYear) &&
    input.foundedYear >= 1900 &&
    input.foundedYear <= 2100
  ) {
    payload.foundedYear = input.foundedYear;
  }

  const path = `studios/${uid}`;
  const ref = doc(db, 'studios', uid);
  try {
    if (isNew) {
      await setDoc(ref, {
        ...payload,
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }

    return {
      id: uid,
      ownerId: uid,
      studioName,
      leadArchitect,
      city,
      country,
      discipline: input.discipline,
      bio,
      websiteUrl,
      avatarUrl,
      foundedYear: typeof input.foundedYear === 'number' ? input.foundedYear : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function saveProjectRecord(
  studio: StudioProfile,
  input: ProjectFormInput,
  existingProjectId?: string
): Promise<ProjectRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in to publish a project.');

  const title = input.title.trim().slice(0, FIELD_LIMITS.projectTitleMax);
  const city = input.city.trim().slice(0, FIELD_LIMITS.cityMax);
  const country = input.country.trim().slice(0, FIELD_LIMITS.countryMax);
  const addressLabel = input.addressLabel.trim().slice(0, FIELD_LIMITS.addressLabelMax);
  const summary = input.summary.trim().slice(0, FIELD_LIMITS.summaryMax);
  const coverImageUrl = input.coverImageUrl.trim().slice(0, FIELD_LIMITS.coverImageUrlMax);
  const materials = input.materials
    .map((m) => m.trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, FIELD_LIMITS.maxMaterials);
  const galleryUrls = input.galleryUrls
    .map((u) => u.trim().slice(0, FIELD_LIMITS.coverImageUrlMax))
    .filter((u) => u && isValidImageUrl(u))
    .slice(0, FIELD_LIMITS.maxGalleryUrls);

  if (title.length < 2) throw new Error('Project title must be at least 2 characters.');
  if (city.length < 2 || country.length < 2) {
    throw new Error('City and country are required.');
  }
  if (summary.length < 10) {
    throw new Error('Please include a project description of at least 10 characters.');
  }
  if (!isValidImageUrl(coverImageUrl)) {
    throw new Error('Cover image URL must start with https://');
  }
  if (
    !Number.isFinite(input.lat) ||
    !Number.isFinite(input.lng) ||
    input.lat < -90 ||
    input.lat > 90 ||
    input.lng < -180 ||
    input.lng > 180
  ) {
    throw new Error('Please select a valid location on the map.');
  }

  const year = Math.min(2100, Math.max(1900, Math.round(input.year)));
  const areaSqm = Math.min(500000, Math.max(5, Math.round(input.areaSqm)));

  const projectId =
    existingProjectId ||
    sanitizeId(`${title.toLowerCase().replace(/\s+/g, '-')}-${Date.now().toString(36)}`);
  const path = `projects/${projectId}`;
  const ref = doc(db, 'projects', projectId);

  const updatableFields = {
    studioName: studio.studioName.slice(0, FIELD_LIMITS.studioNameMax),
    title,
    typology: input.typology,
    year,
    areaSqm,
    city,
    country,
    region: input.region,
    lat: Number(input.lat.toFixed(6)),
    lng: Number(input.lng.toFixed(6)),
    addressLabel: addressLabel || `${city}, ${country}`,
    summary,
    materials,
    coverImageUrl,
    galleryUrls: galleryUrls.length > 0 ? galleryUrls : coverImageUrl ? [coverImageUrl] : [],
    published: input.published,
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingProjectId) {
      await updateDoc(ref, updatableFields);
    } else {
      await setDoc(ref, {
        ...updatableFields,
        ownerId: uid,
        studioId: studio.id,
        createdAt: serverTimestamp(),
      });
    }

    return {
      id: projectId,
      ownerId: uid,
      studioId: studio.id,
      ...updatableFields,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      existingProjectId ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteProjectRecord(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
