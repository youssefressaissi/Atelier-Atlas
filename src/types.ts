export type ProjectTypology =
  | 'Residential'
  | 'Hospitality'
  | 'Retail'
  | 'Cultural'
  | 'Workspace';

export type StudioDiscipline = ProjectTypology | 'Multidisciplinary';

export type WorldRegion =
  | 'Europe'
  | 'Asia-Pacific'
  | 'North America'
  | 'Latin America'
  | 'Middle East & Africa';

export type AppView = 'explore' | 'map' | 'architects' | 'studio';

export interface AuthUser {
  id: string;
  email: string;
  role: string;
}

export interface StudioProfile {
  id: string;
  ownerId: string;
  studioName: string;
  leadArchitect: string;
  city: string;
  country: string;
  discipline: StudioDiscipline;
  bio: string;
  websiteUrl?: string;
  avatarUrl?: string;
  foundedYear?: number;
  createdAt?: string;
  updatedAt?: string;
  isSeededPreview?: boolean;
}

export interface ProjectRecord {
  id: string;
  ownerId: string;
  studioId: string;
  studioName: string;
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
  isSeededPreview?: boolean;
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

export const DISCIPLINE_OPTIONS: StudioDiscipline[] = [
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
  studioNameMax: 100,
  leadArchitectMax: 100,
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
