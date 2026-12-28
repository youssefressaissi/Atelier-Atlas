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
  mapPrivateUserRow,
  mapProjectRow,
  mapPublicUserRow,
  sanitizeId,
  sanitizeUrl,
  slugifyUsername,
  verifyPassword,
} from './server/db.ts';
import {
  DISCIPLINE_OPTIONS,
  FIELD_LIMITS,
  REGION_OPTIONS,
  TYPOLOGY_OPTIONS,
} from './src/types.ts';

interface AuthedUserSummary {
  id: string;
  email: string;
  role: string;
}

interface AuthedRequest extends Request {
  user?: AuthedUserSummary;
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
  return (
    email.length >= 3 &&
    email.length <= 200 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

function ensureUniqueUsername(baseRaw: string, excludeUserId?: string): string {
  const base = slugifyUsername(baseRaw);
  let candidate = base;
  let counter = 1;
  while (true) {
    const existing = excludeUserId
      ? db
          .prepare('SELECT id FROM users WHERE username = ? AND id != ?')
          .get(candidate, excludeUserId)
      : db.prepare('SELECT id FROM users WHERE username = ?').get(candidate);
    if (!existing) return candidate;
    counter += 1;
    candidate = `${base}-${counter}`.slice(0, FIELD_LIMITS.usernameMax);
  }
}

const PROJECT_SELECT_WITH_AUTHOR = `
  SELECT p.*,
         u.display_name AS author_name,
         u.username AS author_username,
         u.avatar_url AS author_avatar_url
  FROM projects p
  JOIN users u ON u.id = p.user_id
`;

// -----------------------------------------------------------------------------
// Health Check
// -----------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, database: 'sqlite', schema: 'users-projects' });
});

// -----------------------------------------------------------------------------
// Image Uploads (stored as BLOBs in SQLite, magic-byte validated, no SVG/HTML)
// -----------------------------------------------------------------------------
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

function detectImageMimeType(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // GIF: GIF87a or GIF89a
  const header6 = buf.subarray(0, 6).toString('ascii');
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

app.post(
  '/api/images',
  requireAuth,
  express.raw({
    type: () => true,
    limit: MAX_IMAGE_BYTES,
  }),
  (req: AuthedRequest, res: Response) => {
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: 'No image data received.' });
      return;
    }
    if (body.length > MAX_IMAGE_BYTES) {
      res.status(413).json({ error: 'Image must be 5 MB or smaller.' });
      return;
    }

    const mimeType = detectImageMimeType(body);
    if (!mimeType) {
      res.status(400).json({
        error: 'Unsupported image format. Please upload a JPEG, PNG, WebP, or GIF image.',
      });
      return;
    }

    const id = `img-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO images (id, owner_id, mime_type, size_bytes, data, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, req.user!.id, mimeType, body.length, body, now);

    res.status(201).json({
      id,
      url: `/api/images/${id}`,
      mimeType,
      sizeBytes: body.length,
    });
  }
);

app.get('/api/images/:id', (req, res) => {
  const imageId = String(req.params.id);
  if (!/^img-[a-z0-9-]+$/.test(imageId)) {
    res.status(400).json({ error: 'Invalid image ID.' });
    return;
  }

  const row = db
    .prepare('SELECT mime_type, data FROM images WHERE id = ?')
    .get(imageId) as { mime_type: string; data: Uint8Array } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Image not found.' });
    return;
  }

  res.setHeader('Content-Type', row.mime_type);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(Buffer.from(row.data));
});

app.delete(
  '/api/images/:id',
  requireAuth,
  (req: AuthedRequest, res: Response) => {
    const imageId = String(req.params.id);
    if (!/^img-[a-z0-9-]+$/.test(imageId)) {
      res.status(400).json({ error: 'Invalid image ID.' });
      return;
    }

    const existing = db
      .prepare('SELECT owner_id FROM images WHERE id = ?')
      .get(imageId) as { owner_id: string } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    if (existing.owner_id !== req.user!.id) {
      res.status(403).json({ error: 'You can only delete your own images.' });
      return;
    }

    db.prepare('DELETE FROM images WHERE id = ? AND owner_id = ?').run(
      imageId,
      req.user!.id
    );
    res.json({ ok: true });
  }
);

// -----------------------------------------------------------------------------
// Authentication (Email & Password with scrypt + hashed Bearer session tokens)
// -----------------------------------------------------------------------------
app.post('/api/auth/register', (req, res) => {
  const email =
    typeof req.body?.email === 'string'
      ? req.body.email.trim().toLowerCase()
      : '';
  const password =
    typeof req.body?.password === 'string' ? req.body.password : '';
  const displayName =
    typeof req.body?.displayName === 'string'
      ? req.body.displayName.trim().slice(0, FIELD_LIMITS.displayNameMax)
      : '';

  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res
      .status(400)
      .json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }
  const safeName =
    displayName.length >= 2
      ? displayName
      : email.split('@')[0].slice(0, FIELD_LIMITS.displayNameMax) || 'Creator';

  const existing = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(email);
  if (existing) {
    res
      .status(409)
      .json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = `usr-${crypto.randomUUID()}`;
  const username = ensureUniqueUsername(safeName);
  const passwordHash = hashPassword(password);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (
      id, username, display_name, email, password_hash, role,
      city, country, discipline, bio, website_url, avatar_url, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, '', '', 'Multidisciplinary', '', '', '', ?, ?)`
  ).run(userId, username, safeName, email, passwordHash, 'creator', now, now);

  const userRow = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(userId) as Record<string, unknown>;
  const session = createSession(userId);

  res.status(201).json({
    token: session.token,
    user: mapPrivateUserRow(userRow),
  });
});

app.post('/api/auth/login', (req, res) => {
  const email =
    typeof req.body?.email === 'string'
      ? req.body.email.trim().toLowerCase()
      : '';
  const password =
    typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const userRow = db
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(email) as Record<string, unknown> | undefined;

  if (
    !userRow ||
    !verifyPassword(password, String(userRow.password_hash || ''))
  ) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const session = createSession(String(userRow.id));
  res.json({
    token: session.token,
    user: mapPrivateUserRow(userRow),
  });
});

app.post(
  '/api/auth/logout',
  requireAuth,
  (req: AuthedRequest, res: Response) => {
    if (req.rawToken) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(
        hashToken(req.rawToken)
      );
    }
    res.json({ ok: true });
  }
);

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const userRow = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(userId) as Record<string, unknown> | undefined;

  if (!userRow) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const projectRows = db
    .prepare(
      `${PROJECT_SELECT_WITH_AUTHOR}
       WHERE p.user_id = ?
       ORDER BY p.updated_at DESC
       LIMIT 200`
    )
    .all(userId) as Record<string, unknown>[];

  res.json({
    user: mapPrivateUserRow(userRow),
    myProjects: projectRows.map(mapProjectRow),
  });
});

// -----------------------------------------------------------------------------
// Users / Creators (Public read with zero PII, owner write)
// -----------------------------------------------------------------------------
app.get('/api/users', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.city, u.country,
              u.discipline, u.bio, u.website_url, u.avatar_url,
              u.created_at, u.updated_at,
              COUNT(CASE WHEN p.published = 1 THEN 1 END) AS project_count
       FROM users u
       LEFT JOIN projects p ON p.user_id = u.id
       GROUP BY u.id
       ORDER BY project_count DESC, u.updated_at DESC
       LIMIT 100`
    )
    .all() as Record<string, unknown>[];

  res.json({ users: rows.map(mapPublicUserRow) });
});

app.get('/api/users/:id/projects', (req, res) => {
  const userId = String(req.params.id);
  const rows = db
    .prepare(
      `${PROJECT_SELECT_WITH_AUTHOR}
       WHERE p.user_id = ? AND p.published = 1
       ORDER BY p.updated_at DESC
       LIMIT 200`
    )
    .all(userId) as Record<string, unknown>[];
  res.json({ projects: rows.map(mapProjectRow) });
});

app.put('/api/users/me', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const body = req.body ?? {};

  const displayName =
    typeof body.displayName === 'string'
      ? body.displayName.trim().slice(0, FIELD_LIMITS.displayNameMax)
      : '';
  const rawUsername =
    typeof body.username === 'string' ? body.username.trim() : '';
  const city =
    typeof body.city === 'string'
      ? body.city.trim().slice(0, FIELD_LIMITS.cityMax)
      : '';
  const country =
    typeof body.country === 'string'
      ? body.country.trim().slice(0, FIELD_LIMITS.countryMax)
      : '';
  const bio =
    typeof body.bio === 'string'
      ? body.bio.trim().slice(0, FIELD_LIMITS.bioMax)
      : '';
  const discipline =
    typeof body.discipline === 'string' &&
    DISCIPLINE_OPTIONS.includes(
      body.discipline as (typeof DISCIPLINE_OPTIONS)[number]
    )
      ? body.discipline
      : 'Multidisciplinary';
  const websiteUrl = sanitizeUrl(body.websiteUrl, FIELD_LIMITS.websiteUrlMax);
  const avatarUrl = sanitizeUrl(body.avatarUrl, FIELD_LIMITS.avatarUrlMax);

  if (displayName.length < 2) {
    res
      .status(400)
      .json({ error: 'Display name must be at least 2 characters.' });
    return;
  }

  const username = ensureUniqueUsername(rawUsername || displayName, userId);
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE users
     SET display_name = ?, username = ?, city = ?, country = ?,
         discipline = ?, bio = ?, website_url = ?, avatar_url = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    displayName,
    username,
    city,
    country,
    discipline,
    bio,
    websiteUrl,
    avatarUrl,
    now,
    userId
  );

  const saved = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(userId) as Record<string, unknown>;
  res.json({ user: mapPrivateUserRow(saved) });
});

// -----------------------------------------------------------------------------
// Projects (Public published feed with optional ?userId=, owner-protected CRUD)
// -----------------------------------------------------------------------------
app.get('/api/projects', (req, res) => {
  const userIdFilter =
    typeof req.query.userId === 'string' ? req.query.userId.trim() : '';

  const rows = userIdFilter
    ? (db
        .prepare(
          `${PROJECT_SELECT_WITH_AUTHOR}
           WHERE p.published = 1 AND p.user_id = ?
           ORDER BY p.updated_at DESC
           LIMIT 200`
        )
        .all(userIdFilter) as Record<string, unknown>[])
    : (db
        .prepare(
          `${PROJECT_SELECT_WITH_AUTHOR}
           WHERE p.published = 1
           ORDER BY p.updated_at DESC
           LIMIT 200`
        )
        .all() as Record<string, unknown>[]);

  res.json({ projects: rows.map(mapProjectRow) });
});

function parseAndValidateProjectBody(body: Record<string, unknown>) {
  const title =
    typeof body.title === 'string'
      ? body.title.trim().slice(0, FIELD_LIMITS.projectTitleMax)
      : '';
  const city =
    typeof body.city === 'string'
      ? body.city.trim().slice(0, FIELD_LIMITS.cityMax)
      : '';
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
    TYPOLOGY_OPTIONS.includes(
      body.typology as (typeof TYPOLOGY_OPTIONS)[number]
    )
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

  if (title.length < 2)
    return { error: 'Project title must be at least 2 characters.' };
  if (city.length < 2 || country.length < 2)
    return { error: 'City and country are required.' };
  if (!typology) return { error: 'Please select a valid typology.' };
  if (!region) return { error: 'Please select a valid world region.' };
  if (summary.length < 10) {
    return {
      error: 'Please include a project description of at least 10 characters.',
    };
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

  const coverImageUrl = sanitizeUrl(
    body.coverImageUrl,
    FIELD_LIMITS.coverImageUrlMax
  );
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
  const userId = req.user!.id;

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
      id, user_id, title, typology, year, area_sqm,
      city, country, region, lat, lng, address_label, summary,
      materials_json, cover_image_url, gallery_urls_json, published, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    projectId,
    userId,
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
    .prepare(`${PROJECT_SELECT_WITH_AUTHOR} WHERE p.id = ?`)
    .get(projectId) as Record<string, unknown>;
  res.status(201).json({ project: mapProjectRow(saved) });
});

app.put(
  '/api/projects/:id',
  requireAuth,
  (req: AuthedRequest, res: Response) => {
    const userId = req.user!.id;
    const projectId = String(req.params.id);
    const existing = db
      .prepare('SELECT user_id FROM projects WHERE id = ?')
      .get(projectId) as { user_id: string } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (existing.user_id !== userId) {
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
       WHERE id = ? AND user_id = ?`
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
      userId
    );

    const saved = db
      .prepare(`${PROJECT_SELECT_WITH_AUTHOR} WHERE p.id = ?`)
      .get(projectId) as Record<string, unknown>;
    res.json({ project: mapProjectRow(saved) });
  }
);

app.delete(
  '/api/projects/:id',
  requireAuth,
  (req: AuthedRequest, res: Response) => {
    const userId = req.user!.id;
    const projectId = String(req.params.id);
    const existing = db
      .prepare('SELECT user_id FROM projects WHERE id = ?')
      .get(projectId) as { user_id: string } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (existing.user_id !== userId) {
      res.status(403).json({ error: 'You can only delete your own projects.' });
      return;
    }

    db.prepare('DELETE FROM projects WHERE id = ? AND user_id = ?').run(
      projectId,
      userId
    );
    res.json({ ok: true });
  }
);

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
        res
          .status(404)
          .send('Build output not found. Run npm run build first.');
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
