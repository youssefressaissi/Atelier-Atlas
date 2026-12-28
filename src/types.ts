export type ProjectTypology =
  | 'Residential'
  | 'Hospitality'
  | 'Retail'
  | 'Cultural'
  | 'Workspace';

export type CreatorDiscipline = ProjectTypology | 'Multidisciplinary';

export type WorldRegion =
  | 'Europe'
  | 'Asia-Pacific'
  | 'North America'
  | 'Latin America'
  | 'Middle East & Africa';

export type AppView = 'map' | 'creators' | 'profile';

/** Public user profile (never contains email or password hash) */
export interface PublicUserProfile {
  id: string;
  username: string;
  displayName: string;
  city: string;
  country: string;
  discipline: CreatorDiscipline;
  bio: string;
  websiteUrl?: string;
  avatarUrl?: string;
  projectCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

/** Private authenticated user record (returned only to the signed-in owner) */
export interface AuthUser extends PublicUserProfile {
  email: string;
  role: string;
}

export interface ProjectRecord {
  id: string;
  userId: string;
  authorName: string;
  authorUsername: string;
  authorAvatarUrl?: string;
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
  createdAt?: string;
  updatedAt?: string;
}

export interface ProjectFilters {
  typology: ProjectTypology | 'All';
  region: WorldRegion | 'All';
  searchQuery: string;
}

export const TYPOLOGY_OPTIONS: ProjectTypology[] = [
  'Residential',
  'Hospitality',
  'Retail',
  'Cultural',
  'Workspace',
];

export const DISCIPLINE_OPTIONS: CreatorDiscipline[] = [
  'Residential',
  'Hospitality',
  'Retail',
  'Cultural',
  'Workspace',
  'Multidisciplinary',
];

export const REGION_OPTIONS: WorldRegion[] = [
  'Europe',
  'Asia-Pacific',
  'North America',
  'Latin America',
  'Middle East & Africa',
];

export const FIELD_LIMITS = {
  displayNameMax: 80,
  usernameMax: 50,
  cityMax: 80,
  countryMax: 80,
  bioMax: 800,
  websiteUrlMax: 300,
  avatarUrlMax: 500,
  projectTitleMax: 120,
  addressLabelMax: 200,
  summaryMax: 1400,
  coverImageUrlMax: 600,
  maxMaterials: 8,
  maxGalleryUrls: 6,
} as const;
