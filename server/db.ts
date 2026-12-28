import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SHOWCASE_PROJECTS, SHOWCASE_USERS } from '../src/data/showcaseData.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'atelier-atlas.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
`);

// Auto-upgrade legacy schema that had a separate `studios` table
function migrateLegacySchemaIfNeeded() {
  const userCols = db.prepare('PRAGMA table_info(users)').all() as { name: string }[];
  const hasLegacyStudios = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'studios'")
    .get();

  const isLegacyUsers =
    userCols.length > 0 && !userCols.some((c) => c.name === 'display_name');

  if (hasLegacyStudios || isLegacyUsers) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      DROP TABLE IF EXISTS projects;
      DROP TABLE IF EXISTS studios;
      DROP TABLE IF EXISTS sessions;
      DROP TABLE IF EXISTS users;
      PRAGMA foreign_keys = ON;
    `);
  }
}

migrateLegacySchemaIfNeeded();

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'creator',
    city TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT '',
    discipline TEXT NOT NULL DEFAULT 'Multidisciplinary',
    bio TEXT NOT NULL DEFAULT '',
    website_url TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    typology TEXT NOT NULL,
    year INTEGER NOT NULL,
    area_sqm INTEGER NOT NULL,
    city TEXT NOT NULL,
    country TEXT NOT NULL,
    region TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    address_label TEXT NOT NULL,
    summary TEXT NOT NULL,
    materials_json TEXT NOT NULL,
    cover_image_url TEXT NOT NULL,
    gallery_urls_json TEXT NOT NULL,
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);

  CREATE TABLE IF NOT EXISTS images (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    data BLOB NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_images_owner_id ON images(owner_id);
`);

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const expected = Buffer.from(keyHex, 'hex');
    const actual = crypto.scryptSync(password, salt, 64);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createSession(userId: string): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = new Date();
  const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7); // 7 days

  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, userId, expires.toISOString(), now.toISOString());

  return { token, expiresAt: expires.toISOString() };
}

export function sanitizeUrl(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, maxLen);
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/images/')) return trimmed;
  if (/^\/api\/images\/[a-z0-9-]+$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizeId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 128);
}

export function slugifyUsername(raw: string): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'creator';
}

/** Map a user row strictly to public fields (never includes email or password_hash) */
export function mapPublicUserRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    city: String(row.city || ''),
    country: String(row.country || ''),
    discipline: String(row.discipline || 'Multidisciplinary'),
    bio: String(row.bio || ''),
    websiteUrl: String(row.website_url || ''),
    avatarUrl: String(row.avatar_url || ''),
    projectCount:
      typeof row.project_count === 'number' ? row.project_count : undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

/** Map a user row for the authenticated owner only */
export function mapPrivateUserRow(row: Record<string, unknown>) {
  return {
    ...mapPublicUserRow(row),
    email: String(row.email),
    role: String(row.role || 'creator'),
  };
}

function safeParseStringArray(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === 'string');
  } catch {
    return [];
  }
}

/** Map a project row joined with its author's public fields */
export function mapProjectRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    authorName: String(row.author_name || 'Creator'),
    authorUsername: String(row.author_username || ''),
    authorAvatarUrl: String(row.author_avatar_url || ''),
    title: String(row.title),
    typology: String(row.typology),
    year: Number(row.year),
    areaSqm: Number(row.area_sqm),
    city: String(row.city),
    country: String(row.country),
    region: String(row.region),
    lat: Number(row.lat),
    lng: Number(row.lng),
    addressLabel: String(row.address_label),
    summary: String(row.summary),
    materials: safeParseStringArray(row.materials_json),
    coverImageUrl: String(row.cover_image_url),
    galleryUrls: safeParseStringArray(row.gallery_urls_json),
    published: Number(row.published) === 1,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

// Seed initial showcase users and linked projects once when database is empty
function seedInitialData() {
  const userCountRow = db
    .prepare('SELECT COUNT(*) as count FROM users')
    .get() as { count: number } | undefined;

  if ((userCountRow?.count ?? 0) > 0) return;

  const now = new Date().toISOString();
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (
      id, username, display_name, email, password_hash, role,
      city, country, discipline, bio, website_url, avatar_url, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const u of SHOWCASE_USERS) {
    // Showcase accounts use an unguessable random password hash so they are public demo portfolios
    const randomPassword = crypto.randomBytes(32).toString('hex');
    insertUser.run(
      u.id,
      u.username,
      u.displayName,
      `${u.username}@showcase.local`,
      hashPassword(randomPassword),
      'creator',
      u.city,
      u.country,
      u.discipline,
      u.bio,
      u.websiteUrl ?? '',
      u.avatarUrl ?? '',
      now,
      now
    );
  }

  const insertProject = db.prepare(`
    INSERT OR IGNORE INTO projects (
      id, user_id, title, typology, year, area_sqm,
      city, country, region, lat, lng, address_label, summary,
      materials_json, cover_image_url, gallery_urls_json, published, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const p of SHOWCASE_PROJECTS) {
    insertProject.run(
      p.id,
      p.userId,
      p.title,
      p.typology,
      p.year,
      p.areaSqm,
      p.city,
      p.country,
      p.region,
      p.lat,
      p.lng,
      p.addressLabel,
      p.summary,
      JSON.stringify(p.materials),
      p.coverImageUrl,
      JSON.stringify(p.galleryUrls),
      p.published ? 1 : 0,
      now,
      now
    );
  }
}

seedInitialData();
