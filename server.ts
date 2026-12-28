import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  createSession,
  db,
  hashPassword,
  hashToken,
  mapProjectRow,
  mapStudioRow,
  sanitizeId,
  sanitizeUrl,
  verifyPassword,
} from './server/db.ts';
import {
  DISCIPLINE_OPTIONS,
  FIELD_LIMITS,
  REGION_OPTIONS,
  TYPOLOGY_OPTIONS,
} from './src/types.ts';

interface AuthUser {
  id: string;
  email: string;
  role: string;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
  rawToken?: string;
}

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const rawToken = extractBearerToken(req);
  if (!rawToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.role, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as
    | { id: string; email: string; role: string; expires_at: string }
    | undefined;

  if (!row) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  req.user = { id: row.id, email: row.email, role: row.role };
  req.rawToken = rawToken;
  next();
}

function isValidEmail(email: string): boolean {
  return email.length >= 3 && email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// -----------------------------------------------------------------------------
// Health Check
// -----------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, database: 'sqlite' });
});

// -----------------------------------------------------------------------------
// Authentication (Email & Password with scrypt + hashed Bearer session tokens)
// -----------------------------------------------------------------------------
app.post('/api/auth/register', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = `usr-${crypto.randomUUID()}`;
  const passwordHash = hashPassword(password);
  const now = new Date().toISOString();

  db.prepare(
    'INSERT INTO users (id, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(userId, email, passwordHash, 'architect', now);

  const session = createSession(userId);
  res.status(201).json({
    token: session.token,
    user: { id: userId, email, role: 'architect' },
  });
});

app.post('/api/auth/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const userRow = db
    .prepare('SELECT id, email, password_hash, role FROM users WHERE email = ?')
    .get(email) as
    | { id: string; email: string; password_hash: string; role: string }
    | undefined;

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const session = createSession(userRow.id);
  res.json({
    token: session.token,
    user: { id: userRow.id, email: userRow.email, role: userRow.role },
  });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
  if (req.rawToken) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(req.rawToken));
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const studioRow = db
    .prepare('SELECT * FROM studios WHERE owner_id = ?')
    .get(user.id) as Record<string, unknown> | undefined;

  const projectRows = db
    .prepare('SELECT * FROM projects WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 100')
    .all(user.id) as Record<string, unknown>[];

  res.json({
    user,
    studio: studioRow ? mapStudioRow(studioRow) : null,
    myProjects: projectRows.map(mapProjectRow),
  });
});

// -----------------------------------------------------------------------------
// Studios (Public read with zero PII, owner write)
// -----------------------------------------------------------------------------
app.get('/api/studios', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM studios ORDER BY updated_at DESC LIMIT 100')
    .all() as Record<string, unknown>[];
  res.json({ studios: rows.map(mapStudioRow) });
});

app.put('/api/studios/me', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const body = req.body ?? {};

  const studioName =
    typeof body.studioName === 'string'
      ? body.studioName.trim().slice(0, FIELD_LIMITS.studioNameMax)
      : '';
  const leadArchitect =
    typeof body.leadArchitect === 'string'
      ? body.leadArchitect.trim().slice(0, FIELD_LIMITS.leadArchitectMax)
      : '';
  const city =
    typeof body.city === 'string' ? body.city.trim().slice(0, FIELD_LIMITS.cityMax) : '';
  const country =
    typeof body.country === 'string'
      ? body.country.trim().slice(0, FIELD_LIMITS.countryMax)
      : '';
  const bio =
    typeof body.bio === 'string' ? body.bio.trim().slice(0, FIELD_LIMITS.bioMax) : '';
  const discipline =
    typeof body.discipline === 'string' &&
    DISCIPLINE_OPTIONS.includes(body.discipline as (typeof DISCIPLINE_OPTIONS)[number])
      ? body.discipline
      : 'Multidisciplinary';
  const websiteUrl = sanitizeUrl(body.websiteUrl, FIELD_LIMITS.websiteUrlMax);
  const avatarUrl = sanitizeUrl(body.avatarUrl, FIELD_LIMITS.avatarUrlMax);
  const foundedYear =
    typeof body.foundedYear === 'number' &&
    Number.isInteger(body.foundedYear) &&
    body.foundedYear >= 1900 &&
    body.foundedYear <= 2100
      ? body.foundedYear
      : null;

  if (studioName.length < 2 || leadArchitect.length < 2 || city.length < 2 || country.length < 2) {
    res.status(400).json({
      error: 'Studio name, lead architect, city, and country must each be at least 2 characters.',
    });
    return;
  }

  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT id FROM studios WHERE owner_id = ?')
    .get(user.id) as { id: string } | undefined;

  let studioId: string;
  if (existing) {
    studioId = existing.id;
    db.prepare(
      `UPDATE studios
       SET studio_name = ?, lead_architect = ?, city = ?, country = ?,
           discipline = ?, bio = ?, website_url = ?, avatar_url = ?,
           founded_year = ?, updated_at = ?
       WHERE id = ? AND owner_id = ?`
    ).run(
      studioName,
      leadArchitect,
      city,
      country,
      discipline,
      bio,
      websiteUrl,
      avatarUrl,
      foundedYear,
      now,
      studioId,
      user.id
    );
    // Keep studio name in sync on owned projects
    db.prepare('UPDATE projects SET studio_name = ? WHERE studio_id = ? AND owner_id = ?').run(
      studioName,
      studioId,
      user.id
    );
  } else {
    studioId = sanitizeId(`studio-${studioName}-${crypto.randomBytes(3).toString('hex')}`);
    db.prepare(
      `INSERT INTO studios (
        id, owner_id, studio_name, lead_architect, city, country,
        discipline, bio, website_url, avatar_url, founded_year, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      studioId,
      user.id,
      studioName,
      leadArchitect,
      city,
      country,
      discipline,
      bio,
      websiteUrl,
      avatarUrl,
      foundedYear,
      now,
      now
    );
  }

  const saved = db
    .prepare('SELECT * FROM studios WHERE id = ?')
    .get(studioId) as Record<string, unknown>;
  res.json({ studio: mapStudioRow(saved) });
});

// -----------------------------------------------------------------------------
// Projects (Public published feed, owner-protected CRUD)
// -----------------------------------------------------------------------------
app.get('/api/projects', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM projects WHERE published = 1 ORDER BY updated_at DESC LIMIT 100')
    .all() as Record<string, unknown>[];
  res.json({ projects: rows.map(mapProjectRow) });
});

function parseAndValidateProjectBody(body: Record<string, unknown>) {
  const title =
    typeof body.title === 'string'
      ? body.title.trim().slice(0, FIELD_LIMITS.projectTitleMax)
      : '';
  const city =
    typeof body.city === 'string' ? body.city.trim().slice(0, FIELD_LIMITS.cityMax) : '';
  const country =
    typeof body.country === 'string'
      ? body.country.trim().slice(0, FIELD_LIMITS.countryMax)
      : '';
  const addressLabel =
    typeof body.addressLabel === 'string'
      ? body.addressLabel.trim().slice(0, FIELD_LIMITS.addressLabelMax)
      : '';
  const summary =
    typeof body.summary === 'string'
      ? body.summary.trim().slice(0, FIELD_LIMITS.summaryMax)
      : '';
  const typology =
    typeof body.typology === 'string' &&
    TYPOLOGY_OPTIONS.includes(body.typology as (typeof TYPOLOGY_OPTIONS)[number])
      ? body.typology
      : null;
  const region =
    typeof body.region === 'string' &&
    REGION_OPTIONS.includes(body.region as (typeof REGION_OPTIONS)[number])
      ? body.region
      : null;
  const year = Number(body.year);
  const areaSqm = Number(body.areaSqm);
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  const published = body.published === false ? 0 : 1;

  if (title.length < 2) return { error: 'Project title must be at least 2 characters.' };
  if (city.length < 2 || country.length < 2) return { error: 'City and country are required.' };
  if (!typology) return { error: 'Please select a valid typology.' };
  if (!region) return { error: 'Please select a valid world region.' };
  if (summary.length < 10) {
    return { error: 'Please include a project description of at least 10 characters.' };
  }
  if (!Number.isFinite(year) || year < 1900 || year > 2100) {
    return { error: 'Completion year must be between 1900 and 2100.' };
  }
  if (!Number.isFinite(areaSqm) || areaSqm < 5 || areaSqm > 500000) {
    return { error: 'Floor area must be between 5 and 500,000 m².' };
  }
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return { error: 'Please select a valid location on the map.' };
  }

  const materials = Array.isArray(body.materials)
    ? body.materials
        .filter((v): v is string => typeof v === 'string')
        .map((m) => m.trim().slice(0, 100))
        .filter(Boolean)
        .slice(0, FIELD_LIMITS.maxMaterials)
    : [];

  const coverImageUrl = sanitizeUrl(body.coverImageUrl, FIELD_LIMITS.coverImageUrlMax);
  const rawGallery = Array.isArray(body.galleryUrls)
    ? body.galleryUrls
        .map((u) => sanitizeUrl(u, FIELD_LIMITS.coverImageUrlMax))
        .filter(Boolean)
        .slice(0, FIELD_LIMITS.maxGalleryUrls)
    : [];
  const galleryUrls =
    rawGallery.length > 0 ? rawGallery : coverImageUrl ? [coverImageUrl] : [];

  return {
    data: {
      title,
      typology,
      year: Math.round(year),
      areaSqm: Math.round(areaSqm),
      city,
      country,
      region,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      addressLabel: addressLabel || `${city}, ${country}`,
      summary,
      materials,
      coverImageUrl,
      galleryUrls,
      published,
    },
  };
}

app.post('/api/projects', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const studio = db
    .prepare('SELECT id, studio_name FROM studios WHERE owner_id = ?')
    .get(user.id) as { id: string; studio_name: string } | undefined;

  if (!studio) {
    res.status(400).json({ error: 'Create your studio profile before publishing a project.' });
    return;
  }

  const parsed = parseAndValidateProjectBody(req.body ?? {});
  if ('error' in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  const d = parsed.data;
  const projectId = sanitizeId(`proj-${d.title}-${Date.now().toString(36)}`);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO projects (
      id, owner_id, studio_id, studio_name, title, typology, year, area_sqm,
      city, country, region, lat, lng, address_label, summary,
      materials_json, cover_image_url, gallery_urls_json, published, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    projectId,
    user.id,
    studio.id,
    studio.studio_name,
    d.title,
    d.typology,
    d.year,
    d.areaSqm,
    d.city,
    d.country,
    d.region,
    d.lat,
    d.lng,
    d.addressLabel,
    d.summary,
    JSON.stringify(d.materials),
    d.coverImageUrl,
    JSON.stringify(d.galleryUrls),
    d.published,
    now,
    now
  );

  const saved = db
    .prepare('SELECT * FROM projects WHERE id = ?')
    .get(projectId) as Record<string, unknown>;
  res.status(201).json({ project: mapProjectRow(saved) });
});

app.put('/api/projects/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const projectId = req.params.id;
  const existing = db
    .prepare('SELECT owner_id, studio_name FROM projects WHERE id = ?')
    .get(projectId) as { owner_id: string; studio_name: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  if (existing.owner_id !== user.id) {
    res.status(403).json({ error: 'You can only edit your own projects.' });
    return;
  }

  const parsed = parseAndValidateProjectBody(req.body ?? {});
  if ('error' in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  const d = parsed.data;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE projects
     SET title = ?, typology = ?, year = ?, area_sqm = ?,
         city = ?, country = ?, region = ?, lat = ?, lng = ?,
         address_label = ?, summary = ?, materials_json = ?,
         cover_image_url = ?, gallery_urls_json = ?, published = ?, updated_at = ?
     WHERE id = ? AND owner_id = ?`
  ).run(
    d.title,
    d.typology,
    d.year,
    d.areaSqm,
    d.city,
    d.country,
    d.region,
    d.lat,
    d.lng,
    d.addressLabel,
    d.summary,
    JSON.stringify(d.materials),
    d.coverImageUrl,
    JSON.stringify(d.galleryUrls),
    d.published,
    now,
    projectId,
    user.id
  );

  const saved = db
    .prepare('SELECT * FROM projects WHERE id = ?')
    .get(projectId) as Record<string, unknown>;
  res.json({ project: mapProjectRow(saved) });
});

app.delete('/api/projects/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const projectId = req.params.id;
  const existing = db
    .prepare('SELECT owner_id FROM projects WHERE id = ?')
    .get(projectId) as { owner_id: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  if (existing.owner_id !== user.id) {
    res.status(403).json({ error: 'You can only delete your own projects.' });
    return;
  }

  db.prepare('DELETE FROM projects WHERE id = ? AND owner_id = ?').run(projectId, user.id);
  res.json({ ok: true });
});

// -----------------------------------------------------------------------------
// Vite Dev Middleware / Production Static Assets
// -----------------------------------------------------------------------------
async function startServer() {
  const httpServer = http.createServer(app);

  if (IS_PROD) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Atelier Atlas running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
