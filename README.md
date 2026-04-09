# Dynamic OG Image Generator API

A Node.js/Express API that dynamically generates Open Graph images from URL metadata. Websites can use this as a service to generate beautiful OG images for any page URL, using customizable templates with regex-based URL matching.

## How It Works

```
Request:  GET /og/http://www.xyz.com/product/123?api-key=YOUR_KEY
Response: 1200x630 PNG image generated from the page's metadata
```

The API:
1. Validates your API key
2. Fetches metadata (OG tags, title, description) from the target URL
3. Matches the URL against your configured templates using regex patterns
4. Renders a PNG image using Satori + sharp
5. Returns the image with caching headers

## Quick Start

```bash
# Install dependencies
npm install

# Start the server (development with hot reload)
npm run dev

# Start the server (production)
npm start
```

The server runs on `http://localhost:3000` by default. Set the `PORT` environment variable to change it.

## API Reference

### Authentication

Management endpoints use HTTP Basic Auth. The OG image endpoint uses API key authentication via query parameter.

### Endpoints

#### Register
```
POST /auth/register
Content-Type: application/json

{ "email": "user@example.com", "password": "secret123" }

Response: { "id": 1, "email": "user@example.com", "api_key": "uuid-key" }
```

#### Login
```
POST /auth/login
Content-Type: application/json

{ "email": "user@example.com", "password": "secret123" }

Response: { "id": 1, "email": "user@example.com", "api_key": "uuid-key" }
```

#### Regenerate API Key
```
POST /auth/api-key/regenerate
Authorization: Basic base64(email:password)

Response: { "api_key": "new-uuid-key" }
```

#### Domains
```
GET    /domains                          # List your domains
POST   /domains    { "domain": "example.com" }  # Add a domain
DELETE /domains/:id                      # Remove a domain
```

#### Templates
```
GET    /templates/domain/:domainId       # List templates for a domain
POST   /templates/domain/:domainId       # Create template
PUT    /templates/:id                    # Update template
DELETE /templates/:id                    # Delete template
```

Template creation body:
```json
{
  "name": "Product Pages",
  "url_pattern": "/product/\\d+",
  "priority": 10,
  "layout": {
    "width": 1200,
    "height": 630,
    "background": "#1a1a2e",
    "elements": [
      { "type": "text", "field": "og:title", "x": 60, "y": 80, "fontSize": 48, "color": "#ffffff", "maxWidth": 1080 },
      { "type": "text", "field": "og:description", "x": 60, "y": 200, "fontSize": 24, "color": "#cccccc", "maxWidth": 1080, "maxLines": 3 },
      { "type": "image", "field": "og:image", "x": 800, "y": 80, "width": 340, "height": 200 },
      { "type": "text", "field": "og:site_name", "x": 60, "y": 520, "fontSize": 20, "color": "#888888" }
    ]
  }
}
```

#### Generate OG Image
```
GET /og/http://example.com/page?api-key=YOUR_KEY

Response: PNG image (1200x630)
Headers:
  Content-Type: image/png
  Cache-Control: public, max-age=3600
  X-Template-Used: template-name or "default"
```

## Template Layout

Elements support two types:
- **text**: Renders text from metadata fields (`og:title`, `og:description`, `og:site_name`) or static `value`
- **image**: Embeds an image from metadata fields (`og:image`, `favicon`) into the rendered output

Available metadata fields: `og:title`, `og:description`, `og:image`, `og:site_name`, `og:url`, `favicon`, `title`, `description`

## Running Tests

```bash
# Install Playwright browsers (first time only)
npx playwright install

# Run all E2E tests
npm test

# Run a specific test file
npx playwright test tests/e2e/auth.spec.ts
```

## Tech Stack

- **Runtime**: Node.js + TypeScript
- **Framework**: Express.js
- **Image Rendering**: Satori (JSX to SVG) + sharp (SVG to PNG)
- **Database**: SQLite (better-sqlite3)
- **Testing**: Playwright (API-focused E2E tests)
