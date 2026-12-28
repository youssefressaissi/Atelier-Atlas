# Atelier Atlas

A dark, editorial portfolio platform where architects and designers pin completed spaces onto an interactive world map. Every user gets their own personal map—visitors land directly on the global atlas and can select any creator to view only that person's pinned projects.

No paid APIs, no cloud database, no credit card, and no `.env` keys required.

## Features

- **Map-First Explorer:** Opens directly onto a dark interactive world map (Leaflet + Esri World Dark Gray Base) showing all published projects with synchronized filtering by typology, region, and search.
- **Per-User Maps:** Select any creator from the top strip, a project card, the project lightbox, or the **Creators** directory to view their profile and smoothly frame only their pinned projects on the map.
- **Free Location Search:** Powered by OpenStreetMap Nominatim—no Google Maps API key or billing account required.
- **Creator Accounts:** Local email and password sign-up/sign-in (`My Profile`) with salted `scrypt` password hashing and server-side hashed Bearer session tokens kept in browser memory.
- **Built-in Image Uploads:** Upload profile avatars, project cover photos, and project galleries (JPEG, PNG, WebP, or GIF, up to 5 MB) directly into SQLite `BLOB` storage with drag-and-drop and live previews, or paste an external URL.
- **Project Lightbox:** Fullscreen multi-image viewer with specs, materials, keyboard navigation (`Escape`, `←`, `→`), and a direct link to the creator's map.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Leaflet, Lucide icons
- **Backend:** Express 4 (served together with Vite middleware via `server.ts`)
- **Database:** Built-in Node.js SQLite (`node:sqlite` `DatabaseSync`) persisted to `data/atelier-atlas.db`
- **Maps & Geocoding:** Leaflet + Esri World Dark Gray Base tiles + OpenStreetMap Nominatim

## Running Locally

**Requirements:** Node.js **22+** (required for built-in `node:sqlite`).

```bash
git clone <your-repo-url>
cd Atelier-Atlas
npm install
npm run dev
```

Open `http://localhost:3000`. On first run, the server automatically creates and seeds `data/atelier-atlas.db` with 6 example creators and 6 linked projects.

### Other Commands

- `npm run build` — Build the production frontend into `dist/`
- `npm run lint` — Type-check with `tsc --noEmit`
- `NODE_ENV=production node server.ts` — Serve the built app and API together

## Database Schema (`data/atelier-atlas.db`)

The database contains **4 tables**:

| Table | Purpose |
| :--- | :--- |
| `users` | Creator profiles (`id`, `username`, `display_name`, private `email`, `password_hash`, `role`, `city`, `country`, `discipline`, `bio`, `website_url`, `avatar_url`, timestamps) |
| `sessions` | Hashed 7-day Bearer login session tokens linked to `users(id)` |
| `projects` | Pinned spaces linked directly to `users(id)` (`title`, `typology`, `year`, `area_sqm`, `city`, `country`, `region`, `lat`, `lng`, `address_label`, `summary`, `materials_json`, `cover_image_url`, `gallery_urls_json`, `published`, timestamps) |
| `images` | Uploaded image binaries (`id`, `owner_id`, `mime_type`, `size_bytes`, `data` `BLOB`, `created_at`) |

`data/*.db*` is gitignored so your local data stays private.

### Inspecting the Database

- **VS Code:** Install the **SQLite Viewer** extension and click `data/atelier-atlas.db`.
- **Desktop GUI (Fedora):** `sudo dnf install sqlitebrowser` and open `data/atelier-atlas.db`.
- **CLI:** `sqlite3 data/atelier-atlas.db`, then run `.tables` or `SELECT display_name, city FROM users;`.
- **Browser JSON:** While running, visit `http://localhost:3000/api/users` or `http://localhost:3000/api/projects`.

## API Overview

| Method | Route | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Server and SQLite status |
| `POST` | `/api/auth/register` | Public | Create a creator account and return a session token |
| `POST` | `/api/auth/login` | Public | Sign in and return a session token |
| `POST` | `/api/auth/logout` | Auth | Revoke the current session token |
| `GET` | `/api/auth/me` | Auth | Current user profile and their own projects |
| `GET` | `/api/users` | Public | List public creator profiles (no email or password hashes) |
| `GET` | `/api/users/:id/projects` | Public | Published projects for a specific user |
| `PUT` | `/api/users/me` | Auth | Update the signed-in user's profile |
| `GET` | `/api/projects` | Public | Published projects (supports `?userId=...`) |
| `POST` | `/api/projects` | Auth | Create a project linked to the signed-in user |
| `PUT` | `/api/projects/:id` | Owner | Update a project you own |
| `DELETE` | `/api/projects/:id` | Owner | Delete a project you own |
| `POST` | `/api/images` | Auth | Upload a raw JPEG/PNG/WebP/GIF image (max 5 MB) into SQLite |
| `GET` | `/api/images/:id` | Public | Serve a stored image with verified MIME type and `nosniff` |
| `DELETE` | `/api/images/:id` | Owner | Delete an image you uploaded |

## Security Notes

- Passwords are hashed with Node.js `crypto.scryptSync` and verified with `crypto.timingSafeEqual`.
- Session tokens are SHA-256 hashed in SQLite and kept in React memory only (never written to `localStorage` or `sessionStorage`).
- Public endpoints never return `email` or `password_hash`.
- All SQL queries are parameterized, and every update/delete verifies record ownership server-side.
- Image uploads are validated by actual binary file signatures (SVG/HTML payloads are rejected) and served with `X-Content-Type-Options: nosniff`.

## Project Structure

```text
server.ts                     Express REST API + Vite dev middleware / static serving
server/db.ts                  SQLite initialization, schema, helpers, and seeding
src/App.tsx                   Main map-first explorer, creator selector, and views
src/types.ts                  Shared TypeScript types and validation limits
src/lib/apiClient.ts          Typed REST client and image upload helper
src/data/showcaseData.ts      Initial seed creators and example projects
src/components/
  Header.tsx                  Sticky 3-zone navigation bar
  WorldAtlasMap.tsx           Leaflet dark world map with creator focus & preview card
  PlaceSearchInput.tsx        OpenStreetMap Nominatim autocomplete input
  FilterBar.tsx               Typology tabs, region selector, and search input
  MonographLightbox.tsx       Fullscreen multi-image project viewer
  CreatorWorkspace.tsx        Sign in/up, profile editor, and project CRUD drawer
  ImageUploadField.tsx        Single and multi-image drag-and-drop SQLite uploader
  ArchImage.tsx               Image component with graceful fallback
  ErrorBoundary.tsx           React error boundary
```
