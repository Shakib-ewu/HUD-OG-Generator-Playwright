# Product Requirements Document: Dynamic OG Image Generator API

## 1. Overview

The **Dynamic OG Image Generator API** is a self-hosted Node.js/Express service that generates Open Graph (OG) preview images on the fly for any publicly accessible URL. Consumers pass a target URL to the API, which scrapes the page's metadata (OG tags, `<title>`, Dublin Core fields, favicon), selects an appropriate visual template, and returns a rendered PNG image suitable for use as an `og:image` in social media link previews.

The service supports **multi-tenant domain registration** with **per-domain, regex-routed layout templates** so that each website owner can control how their pages' OG images look, while unregistered domains automatically receive an attractive default card design.

### 1.1 Problem Statement

Websites need Open Graph images to control how links appear when shared on social platforms (Twitter/X, Facebook, LinkedIn, Slack, Discord, etc.). Manually designing and hosting unique OG images for every page is time-consuming and expensive. Existing SaaS solutions lock users into external platforms.

### 1.2 Solution

A lightweight, self-hostable API that:

- Accepts any URL and instantly generates a branded OG image from that page's metadata.
- Lets domain owners register their domains and create regex-based templates with full layout control.
- Falls back to a polished default design when no custom template matches.
- Returns images with HTTP caching headers for CDN/edge integration.

### 1.3 Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js + TypeScript |
| Framework | Express.js v5 |
| Image Rendering | Satori (JSX-like tree to SVG) + sharp (SVG to PNG) |
| Database | SQLite via `better-sqlite3` (WAL mode) |
| Metadata Scraping | `open-graph-scraper` |
| Testing | Playwright (API-focused E2E tests) |
| Dev Tooling | `tsx` (TypeScript execution), hot-reload via `tsx watch` |

---

## 2. User Personas

### 2.1 Website Owner (Domain Administrator)

A developer or product owner who wants branded OG images for their website. They register their domain, create URL-pattern templates, and let the API handle image generation for every page.

### 2.2 Casual Consumer (Unregistered Domain)

Any user or service that passes an arbitrary URL to the `/og/` endpoint. They receive a well-designed default OG image based on the target page's metadata with no configuration required.

### 2.3 Platform Integrator

A developer who integrates the API into a CMS, static-site generator, or link-sharing platform so that every link automatically has an OG image by pointing `<meta property="og:image">` at this service.

---

## 3. Feature Specifications

### 3.1 Health Check

**Endpoint:** `GET /health`

**Description:** Returns a simple JSON response indicating the service is running.

#### User Story 3.1.1

> **As a** platform operator,
> **I want** a health-check endpoint,
> **so that** load balancers and monitoring systems can verify the API is responsive.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | `GET /health` returns HTTP 200. |
| 2 | Response body is `{ "status": "ok" }`. |
| 3 | Response `Content-Type` is `application/json`. |

---

### 3.2 Domain Management

**Endpoints:**

| Method | Path | Description |
|---|---|---|
| `GET` | `/domains` | List all registered domains |
| `POST` | `/domains` | Register a new domain |
| `DELETE` | `/domains/:id` | Remove a domain and cascade-delete its templates |

#### User Story 3.2.1 — Register a Domain

> **As a** website owner,
> **I want to** register my domain with the service,
> **so that** I can create custom OG image templates that match my brand.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | `POST /domains` with body `{ "domain": "example.com" }` returns HTTP 201. |
| 2 | Response body includes `id` (integer) and `domain` (string). |
| 3 | The domain value is normalized to lowercase and trimmed before storage (e.g., `"WWW.EXAMPLE.COM"` becomes `"www.example.com"`). |
| 4 | Submitting a domain that already exists returns HTTP 409 with `{ "error": "Domain already registered" }`. |
| 5 | Submitting an empty string or missing `domain` field returns HTTP 400. |
| 6 | Submitting a non-string value for `domain` returns HTTP 400. |

#### User Story 3.2.2 — List Domains

> **As a** website owner,
> **I want to** list all registered domains,
> **so that** I can see which domains are configured for custom templates.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | `GET /domains` returns HTTP 200. |
| 2 | Response body is a JSON array of domain objects. |
| 3 | Each object contains `id`, `domain`, and `created_at` fields. |
| 4 | Domains are ordered by `created_at` descending (most recent first). |
| 5 | When no domains exist, returns an empty array `[]`. |

#### User Story 3.2.3 — Delete a Domain

> **As a** website owner,
> **I want to** remove a domain I no longer manage,
> **so that** its custom templates are cleaned up.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | `DELETE /domains/:id` returns HTTP 200 with `{ "message": "Domain deleted" }`. |
| 2 | The domain row is removed from the database. |
| 3 | All templates associated with the domain are cascade-deleted (foreign key `ON DELETE CASCADE`). |
| 4 | After deletion, `GET /templates/domain/:id` for the deleted domain returns HTTP 404. |
| 5 | Deleting a non-existent domain ID returns HTTP 404 with `{ "error": "Domain not found" }`. |

---

### 3.3 Template Management

**Endpoints:**

| Method | Path | Description |
|---|---|---|
| `GET` | `/templates/domain/:domainId` | List templates for a domain |
| `POST` | `/templates/domain/:domainId` | Create a new template |
| `PUT` | `/templates/:id` | Update an existing template |
| `DELETE` | `/templates/:id` | Delete a template |

#### User Story 3.3.1 — Create a Template

> **As a** website owner,
> **I want to** create a URL-pattern template for my domain,
> **so that** pages matching the pattern get a custom OG image layout.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | `POST /templates/domain/:domainId` with a valid body returns HTTP 201. |
| 2 | Request body must include `name` (string), `url_pattern` (valid regex string), and `layout` (object with `width`, `height`, `background`, `elements[]`). |
| 3 | `priority` is optional and defaults to `0`. |
| 4 | The `url_pattern` is validated as a valid JavaScript `RegExp`; invalid regex returns HTTP 400 with `"Invalid regex pattern"`. |
| 5 | The `layout` is validated for required fields (`width`: number, `height`: number, `background`: string, `elements`: array); invalid layout returns HTTP 400 with `"Invalid layout"` error. |
| 6 | Missing `name` returns HTTP 400. |
| 7 | Missing `url_pattern` returns HTTP 400. |
| 8 | Creating a template under a non-existent `domainId` returns HTTP 404 with `"Domain not found"`. |
| 9 | Response body includes `id`, `domain_id`, `name`, `url_pattern`, `layout` (as parsed object), and `priority`. |

#### User Story 3.3.2 — List Templates for a Domain

> **As a** website owner,
> **I want to** see all templates configured for my domain,
> **so that** I can review and manage my URL patterns and layouts.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | `GET /templates/domain/:domainId` returns HTTP 200 with a JSON array. |
| 2 | Templates are ordered by `priority` descending, then `created_at` descending. |
| 3 | Each template's `layout` field is returned as a parsed JSON object (not a raw string). |
| 4 | Querying a non-existent `domainId` returns HTTP 404. |

#### User Story 3.3.3 — Update a Template

> **As a** website owner,
> **I want to** update an existing template's name, pattern, layout, or priority,
> **so that** I can iterate on my OG image designs.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | `PUT /templates/:id` with at least one updatable field returns HTTP 200. |
| 2 | Supports partial updates — only provided fields are changed. |
| 3 | Updated `url_pattern` is validated as valid regex; invalid regex returns HTTP 400. |
| 4 | Updated `layout` is validated for required fields; invalid layout returns HTTP 400. |
| 5 | Sending an empty body (no fields) returns HTTP 400 with `"No fields to update"`. |
| 6 | Updating a non-existent template ID returns HTTP 404. |
| 7 | Response body is the full updated template with `layout` as a parsed object. |

#### User Story 3.3.4 — Delete a Template

> **As a** website owner,
> **I want to** remove a template I no longer need,
> **so that** it stops matching URLs.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | `DELETE /templates/:id` returns HTTP 200 with `{ "message": "Template deleted" }`. |
| 2 | The template is removed from the database. |
| 3 | After deletion, listing templates for the parent domain no longer includes the removed template. |
| 4 | Deleting a non-existent template ID returns HTTP 404. |

---

### 3.4 Template Layout Schema

Templates define the visual layout of generated OG images through a JSON schema stored in the `layout` column.

#### Layout Object

| Field | Type | Required | Description |
|---|---|---|---|
| `width` | number | Yes | Image width in pixels |
| `height` | number | Yes | Image height in pixels |
| `background` | string | Yes | CSS background value (color, gradient) |
| `elements` | array | Yes | Array of `LayoutElement` objects |

#### LayoutElement Object

| Field | Type | Required | Description |
|---|---|---|---|
| `type` | `"text"` \| `"image"` | Yes | Element type |
| `field` | string | No | Metadata field to resolve (e.g., `"og:title"`, `"og:description"`, `"og:image"`, `"og:site_name"`, `"favicon"`) |
| `value` | string | No | Static text value (takes precedence over `field`) |
| `x` | number | Yes | Horizontal position (pixels from left) |
| `y` | number | Yes | Vertical position (pixels from top) |
| `fontSize` | number | No | Font size in pixels (default: 24). Text elements only. |
| `color` | string | No | CSS color string (default: `"#ffffff"`). Text elements only. |
| `maxWidth` | number | No | Maximum width constraint for text truncation. Text elements only. |
| `maxLines` | number | No | Maximum number of lines (affects character truncation). Text elements only. |
| `width` | number | No | Element width in pixels. Image elements only. |
| `height` | number | No | Element height in pixels. Image elements only. |

---

### 3.5 Template Matching (URL Routing)

#### User Story 3.5.1 — Regex-Based Template Selection

> **As a** website owner,
> **I want** my templates to match URL paths using regex patterns,
> **so that** different page types (product, blog, profile) get distinct OG image styles.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | When generating an OG image for a registered domain, the system loads all templates for that domain. |
| 2 | Templates are evaluated in order of `priority` descending, then `id` ascending. |
| 3 | The regex in `url_pattern` is tested against the URL **pathname only** (not query string or fragment). |
| 4 | The **first** template whose regex matches the path is selected. |
| 5 | Templates with broken/invalid regex are silently skipped during matching. |
| 6 | If no template matches (or the domain is not registered), the default built-in template is used. |
| 7 | The selected template name is reported via the `X-Template-Used` response header. |

#### User Story 3.5.2 — Priority Ordering

> **As a** website owner,
> **I want to** assign priorities to my templates,
> **so that** more specific patterns (higher priority) are checked before catch-all patterns.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | A template with priority `100` is evaluated before a template with priority `1`. |
| 2 | Templates with the same priority are evaluated in order of `id` ascending (insertion order). |
| 3 | A catch-all pattern (`/.*`) at priority `1` acts as a fallback for all paths that don't match higher-priority templates. |

---

### 3.6 OG Image Generation

**Endpoint:** `GET /og/<targetUrl>`

#### User Story 3.6.1 — Generate an OG Image from Any URL

> **As a** consumer,
> **I want to** request an OG image for any URL,
> **so that** I get a branded PNG preview image for use in link sharing.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | `GET /og/http://example.com/page` returns HTTP 200 with `Content-Type: image/png`. |
| 2 | The response body is a valid PNG image. |
| 3 | The `targetUrl` parameter captures the full URL including scheme, host, path, and query. |
| 4 | Missing target URL returns HTTP 400 with `"Target URL is required"`. |
| 5 | Malformed URL returns HTTP 400 with `"Invalid target URL"`. |
| 6 | URLs without a scheme are auto-prefixed with `http://`. |

#### User Story 3.6.2 — Default Template Rendering

> **As a** consumer with an unregistered domain,
> **I want** the API to generate a visually appealing image using scraped metadata,
> **so that** I don't need any configuration to get useful OG images.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | When no custom template matches, the built-in default template is used. |
| 2 | The default template renders a 1200x630 dark gradient card. |
| 3 | The card displays the page title (from `og:title` or `<title>` fallback), description (from `og:description`), site name badge, and domain. |
| 4 | Long titles are truncated at 90 characters with ellipsis. |
| 5 | Long descriptions are truncated at 180 characters with ellipsis. |
| 6 | Title font size adapts: 52px for short titles (<=50 chars), 40px for long titles. |
| 7 | The `X-Template-Used` header is set to `"default"`. |

#### User Story 3.6.3 — Custom Template Rendering

> **As a** website owner with registered templates,
> **I want** my OG images to follow my custom layout,
> **so that** they match my brand guidelines.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | When a custom template matches, elements are positioned absolutely per the layout's `x`/`y` coordinates. |
| 2 | Text elements resolve their content from the specified metadata `field` or use the static `value`. |
| 3 | Text is truncated based on `maxWidth`, `fontSize`, and `maxLines` constraints. |
| 4 | Image elements render as placeholder boxes with a label derived from the image URL filename. |
| 5 | If no metadata fields resolve for any elements, a "No metadata available" fallback is shown. |
| 6 | The image dimensions match the layout's `width` and `height`. |
| 7 | The `X-Template-Used` header is set to the matched template's `name`. |

#### User Story 3.6.4 — Caching Headers

> **As a** platform integrator,
> **I want** the API to return proper caching headers,
> **so that** CDNs and browsers can cache OG images and reduce load.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | Response includes `Cache-Control: public, max-age=3600, s-maxage=86400`. |
| 2 | Browser cache TTL is 1 hour (`max-age=3600`). |
| 3 | Shared/CDN cache TTL is 24 hours (`s-maxage=86400`). |

---

### 3.7 Metadata Scraping

#### User Story 3.7.1 — Extract Metadata from Target Pages

> **As the** system,
> **I want to** scrape OG metadata, Dublin Core fields, favicon, and HTML title from the target page,
> **so that** the renderer has content to display.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | The scraper extracts `og:title`, `og:description`, `og:image`, `og:site_name`, and `og:url` from the target page. |
| 2 | The scraper extracts the page's `favicon` link and resolves relative favicon URLs to absolute. |
| 3 | If `og:title` is not present, `dc.title` (Dublin Core) is used as fallback. |
| 4 | If `og:description` is not present, `dc.description` is used as fallback. |
| 5 | The scraper has a 10-second timeout. |
| 6 | If scraping fails entirely (network error, timeout, invalid HTML), the scraper returns an empty object `{}` rather than throwing. |
| 7 | URLs without a scheme are auto-prefixed with `http://`. |

---

### 3.8 Image Rendering Pipeline

#### User Story 3.8.1 — Font Loading

> **As the** system,
> **I want to** load Inter fonts (or fall back to system fonts),
> **so that** text renders correctly across environments.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | The renderer first looks for `Inter-Regular.ttf` and `Inter-Bold.ttf` in the project's `fonts/` directory. |
| 2 | If not found, it falls back to OS-specific fonts: Arial/Segoe UI (Windows), DejaVu Sans (Linux), Helvetica (macOS). |
| 3 | If bold font loading fails, the regular font is used as fallback for bold weight. |
| 4 | Fonts are loaded once and cached in memory for subsequent requests. |
| 5 | If no fonts are found at all, the renderer throws a clear error message. |

#### User Story 3.8.2 — SVG to PNG Conversion

> **As the** system,
> **I want to** convert the Satori SVG output to a PNG buffer,
> **so that** the API returns a universally compatible image format.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | Satori converts the JSX-like element tree to SVG. |
| 2 | `sharp` converts the SVG buffer to PNG at the specified `width` x `height`. |
| 3 | The output is a valid PNG that decodes without error in image processing libraries. |
| 4 | Default images are 1200x630 pixels. |
| 5 | Custom templates may specify arbitrary dimensions. |

---

### 3.9 Image Integrity and Edge Cases

#### User Story 3.9.1 — Robustness Under Adverse Inputs

> **As a** consumer,
> **I want** the API to never crash regardless of the input,
> **so that** I always get either a valid image or a clear error.

**Acceptance Criteria:**

| # | Criterion |
|---|---|
| 1 | Pages with **special characters** (Unicode, emoji, HTML entities, XSS payloads in metadata) render valid PNGs without corruption. |
| 2 | Pages with **very long text** (title >200 chars, description >1400 chars) render valid PNGs within 5 MB file size. |
| 3 | Pages with **no OG tags** (only `<title>`) still produce a valid image using fallback metadata. |
| 4 | **Completely empty HTML pages** produce a valid 1200x630 PNG without crashing. |
| 5 | Templates referencing `og:image` on pages **without an image** skip the image element gracefully and render remaining elements. |
| 6 | All generated PNGs have file size > 1 KB and < 5 MB. |
| 7 | **Different metadata** produces visually distinct images (binary non-equality). |
| 8 | Internal errors during generation return HTTP 500 with `{ "error": "Failed to generate OG image" }`. |

---

## 4. Data Model

### 4.1 Database Schema

```sql
CREATE TABLE IF NOT EXISTS domains (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    domain      TEXT UNIQUE NOT NULL,
    created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS templates (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    domain_id   INTEGER NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    url_pattern TEXT NOT NULL,
    layout      TEXT NOT NULL,   -- JSON-serialized TemplateLayout
    priority    INTEGER DEFAULT 0,
    created_at  TEXT DEFAULT (datetime('now'))
);
```

### 4.2 Entity Relationships

```
domains 1───────* templates
  (id)      (domain_id → domains.id, CASCADE delete)
```

### 4.3 Database Configuration

- **Engine:** SQLite via `better-sqlite3` (synchronous, embedded).
- **Journal mode:** WAL (Write-Ahead Logging) for concurrent read performance.
- **Foreign keys:** Enforced via `PRAGMA foreign_keys = ON`.
- **Default path:** `<project_root>/data/og-generator.db` (auto-created).
- **Test path:** `<project_root>/data/test.db` (isolated, deleted between runs).

---

## 5. API Reference Summary

| Method | Endpoint | Request Body | Success Code | Response |
|---|---|---|---|---|
| `GET` | `/health` | — | 200 | `{ "status": "ok" }` |
| `GET` | `/domains` | — | 200 | `Domain[]` |
| `POST` | `/domains` | `{ "domain": string }` | 201 | `{ id, domain }` |
| `DELETE` | `/domains/:id` | — | 200 | `{ "message": "Domain deleted" }` |
| `GET` | `/templates/domain/:domainId` | — | 200 | `Template[]` (layout parsed) |
| `POST` | `/templates/domain/:domainId` | `{ name, url_pattern, layout, priority? }` | 201 | `Template` (layout parsed) |
| `PUT` | `/templates/:id` | `{ name?, url_pattern?, layout?, priority? }` | 200 | `Template` (layout parsed) |
| `DELETE` | `/templates/:id` | — | 200 | `{ "message": "Template deleted" }` |
| `GET` | `/og/<targetUrl>` | — | 200 | PNG binary |

### Error Responses

| Code | Condition |
|---|---|
| 400 | Missing/invalid parameters, empty body, invalid regex, invalid layout |
| 404 | Domain or template not found |
| 409 | Duplicate domain registration |
| 500 | Internal rendering failure |

---

## 6. Non-Functional Requirements

### 6.1 Performance

- Metadata scraping has a 10-second timeout to prevent hanging on slow pages.
- Font data is loaded once and cached in-memory for the process lifetime.
- SQLite WAL mode enables concurrent read access without locking.
- Caching headers enable CDN/edge caching to offload repeat requests.

### 6.2 Reliability

- Metadata scraping failures return empty metadata (graceful degradation) rather than HTTP errors.
- Invalid regex patterns in stored templates are silently skipped during matching.
- The default template always produces a valid image even with zero metadata.

### 6.3 Portability

- Font loading cascades across project-local, Windows, Linux, and macOS system font paths.
- SQLite requires no external database server.
- The application auto-creates its `data/` directory on first run.

### 6.4 Testability

- The `createApp(dbPath?)` factory allows injecting a test database path.
- The server does not bind a port when `NODE_ENV=test`, enabling programmatic test setup.
- `resetDb()` clears all data between test cases for isolation.
- A mock HTTP server provides 10 deterministic fixture pages covering edge cases.

---

## 7. Test Plan

### 7.1 Test Infrastructure

| Component | Details |
|---|---|
| Framework | Playwright `@playwright/test` (API request context, no browser UI) |
| API Server | Runs on port `3001` with isolated `data/test.db` |
| Mock Site | Express server on port `4444` serving 10 HTML fixture pages |
| Demo Images | Programmatically generated PNGs in `tests/fixtures/images/` |
| Isolation | Database reset between each test case |
| Execution | Serial (`workers: 1`, `fullyParallel: false`) to avoid port/DB conflicts |

### 7.2 Test Suites

#### 7.2.1 Domains API (`domains.spec.ts` — 6 tests)

| Test | Validates |
|---|---|
| POST creates domain | 201 response, correct body |
| GET lists domains | Returns all registered domains |
| POST prevents duplicates | 409 on duplicate domain |
| POST normalizes to lowercase | Input case is lowered |
| POST rejects empty domain | 400 on empty string |
| DELETE removes domain + cascades templates | 200, templates gone |

#### 7.2.2 Templates API (`templates.spec.ts` — 8 tests)

| Test | Validates |
|---|---|
| POST creates with valid regex | 201, all fields returned |
| POST rejects invalid regex | 400, error message |
| POST rejects invalid layout | 400, error message |
| POST rejects missing name | 400 |
| GET lists templates ordered by priority | Correct order |
| PUT updates template fields | 200, updated values |
| PUT rejects invalid regex on update | 400 |
| DELETE removes template | 200, no longer in list |

#### 7.2.3 OG Generation (`og-generation.spec.ts` — 8 tests)

| Test | Validates |
|---|---|
| Product page with full OG tags | 200, PNG, correct template header |
| Catch-all for unmatched paths | Falls back to lower-priority template |
| Default template when no templates exist | `X-Template-Used: default` |
| Works without domain registration | 200, PNG for any URL |
| Minimal metadata page | Valid image from `<title>` only |
| Empty HTML page | Does not crash |
| Different URLs produce different images | Binary non-equality |
| Caching headers present | `Cache-Control` with `max-age` |

#### 7.2.4 Image Integrity (`image-integrity.spec.ts` — 13 tests)

| Test | Validates |
|---|---|
| Content-Type is `image/png` | Correct MIME type |
| sharp decodes without error | Valid PNG structure |
| Dimensions are 1200x630 | Correct pixel size |
| File size between 1 KB and 5 MB | Reasonable bounds |
| Different metadata → different images | Visual uniqueness |
| Special characters in metadata | No corruption |
| Very long text handled | No crash, size within bounds |
| Missing OG tags fallback to `<title>` | Graceful degradation |
| Empty HTML page doesn't crash | Default content rendered |
| Template with `og:image` field | No corruption |
| Small avatar image (100x100) | No crash |
| Large image (2400x1600) | No crash |
| Page without `og:image` on image template | Text-only fallback |
| All 10 mock pages produce valid PNGs | Comprehensive sweep |

---

## 8. Request/Response Flow

```
Client                          API                    Target Site
  │                              │                         │
  │  GET /og/http://example.com  │                         │
  │─────────────────────────────>│                         │
  │                              │  HTTP GET (scrape OG)   │
  │                              │────────────────────────>│
  │                              │  HTML with meta tags     │
  │                              │<────────────────────────│
  │                              │                         │
  │                              │ Parse metadata           │
  │                              │ Lookup domain in SQLite  │
  │                              │ Match template by regex  │
  │                              │ Build Satori tree        │
  │                              │ Satori → SVG             │
  │                              │ sharp → PNG              │
  │                              │                         │
  │  200 OK (image/png)          │                         │
  │  Cache-Control: public...    │                         │
  │  X-Template-Used: <name>     │                         │
  │<─────────────────────────────│                         │
```

---

## 9. Configuration & Environment

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP server listen port |
| `NODE_ENV` | (unset) | Set to `"test"` to suppress auto-listen (test mode) |

### 9.1 File System Paths

| Path | Purpose |
|---|---|
| `data/og-generator.db` | Production SQLite database (auto-created) |
| `data/test.db` | Test SQLite database (deleted between runs) |
| `fonts/Inter-Regular.ttf` | Optional preferred regular font |
| `fonts/Inter-Bold.ttf` | Optional preferred bold font |

---

## 10. Known Limitations & Future Considerations

| Area | Current State | Potential Enhancement |
|---|---|---|
| **Authentication** | No auth on any endpoint | Add API key auth for `/og`, Basic Auth or JWT for management endpoints |
| **Image embedding** | Image layout elements render placeholder boxes with filename labels | Fetch and composite actual remote images into the generated PNG |
| **Rate limiting** | None | Add per-IP or per-API-key rate limiting |
| **Async rendering** | Synchronous per-request | Add a job queue for high-throughput scenarios |
| **Image caching** | HTTP headers only (relies on CDN) | Server-side disk/memory cache keyed by URL + template hash |
| **Custom fonts** | Inter or system fallbacks only | Allow per-template font uploads |
| **Template preview** | None | Add a preview endpoint that renders with sample metadata |
| **Monitoring** | Health check only | Add Prometheus metrics, structured logging |
| **Containerization** | No Docker configuration | Add Dockerfile and docker-compose for deployment |
| **Unused dependencies** | `bcryptjs` and `uuid` are installed but not used | Remove or implement auth features that use them |
