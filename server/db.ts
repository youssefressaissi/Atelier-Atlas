import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SHOWCASE_PROJECTS, SHOWCASE_STUDIOS } from '../src/data/showcaseData.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'atelier-atlas.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'architect',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS studios (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL UNIQUE,
    studio_name TEXT NOT NULL,
    lead_architect TEXT NOT NULL,
    city TEXT NOT NULL,
    country TEXT NOT NULL,
    discipline TEXT NOT NULL,
    bio TEXT NOT NULL,
    website_url TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    founded_year INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    studio_id TEXT NOT NULL,
    studio_name TEXT NOT NULL,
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
    FOREIGN KEY (studio_id) REFERENCES studios(id) ON DELETE CASCADE
  );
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

export function mapStudioRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    studioName: String(row.studio_name),
    leadArchitect: String(row.lead_architect),
    city: String(row.city),
    country: String(row.country),
    discipline: String(row.discipline),
    bio: String(row.bio),
    websiteUrl: String(row.website_url || ''),
    avatarUrl: String(row.avatar_url || ''),
    foundedYear:
      typeof row.founded_year === 'number' ? row.founded_year : undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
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

export function mapProjectRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    studioId: String(row.studio_id),
    studioName: String(row.studio_name),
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

// Seed curated editorial showcase entries once when database is empty
function seedShowcaseData() {
  const studioCountRow = db
    .prepare('SELECT COUNT(*) as count FROM studios')
    .get() as { count: number } | undefined;

  if ((studioCountRow?.count ?? 0) > 0) return;

  const now = new Date().toISOString();
  const insertStudio = db.prepare(`
    INSERT OR IGNORE INTO studios (
      id, owner_id, studio_name, lead_architect, city, country,
      discipline, bio, website_url, avatar_url, founded_year, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const s of SHOWCASE_STUDIOS) {
    insertStudio.run(
      s.id,
      s.ownerId,
      s.studioName,
      s.leadArchitect,
      s.city,
      s.country,
      s.discipline,
      s.bio,
      s.websiteUrl ?? '',
      s.avatarUrl ?? '',
      s.foundedYear ?? null,
      now,
      now
    );
  }

  const insertProject = db.prepare(`
    INSERT OR IGNORE INTO projects (
      id, owner_id, studio_id, studio_name, title, typology, year, area_sqm,
      city, country, region, lat, lng, address_label, summary,
      materials_json, cover_image_url, gallery_urls_json, published, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const p of SHOWCASE_PROJECTS) {
    insertProject.run(
      p.id,
      p.ownerId,
      p.studioId,
      p.studioName,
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

seedShowcaseData();
