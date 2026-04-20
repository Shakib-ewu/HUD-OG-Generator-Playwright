# Suggested Test Case Additions

This document lists additional E2E test cases that could enhance coverage based on the PRD. Each suggestion includes the rationale, test file location, and sample implementation.

## 1. Template Layout: Static Text Elements

**Rationale:** PRD layout schema includes static `value` text (e.g., watermarks), but tests don't verify rendering of hardcoded text.

**File:** `tests/e2e/image-integrity.spec.ts`

**Test Case:**
```typescript
test("template with static text value renders watermark correctly", async ({ request }) => {
  const EMAIL = "static@example.com";
  const PASSWORD = "secret123";

  // Setup user, domain, template with static text
  await request.post(getApiUrl("/auth/register"), {
    data: { email: EMAIL, password: PASSWORD },
  });
  const domRes = await request.post(getApiUrl("/domains"), {
    headers: { Authorization: basicAuthHeader(EMAIL, PASSWORD) },
    data: { domain: "localhost" },
  });
  const domainId = (await domRes.json()).id;

  await request.post(getApiUrl(`/templates/domain/${domainId}`), {
    headers: { Authorization: basicAuthHeader(EMAIL, PASSWORD) },
    data: {
      name: "Watermark Template",
      url_pattern: "/watermark",
      layout: {
        width: 1200,
        height: 630,
        background: "#000000",
        elements: [
          { type: "text", value: "© 2023 Company", x: 60, y: 580, fontSize: 14, color: "#ffffff" }
        ]
      }
    }
  });

  const res = await request.get(getApiUrl(`/og/${MOCK_HOST}/watermark?api-key=${apiKey}`));
  expect(res.status()).toBe(200);
  const buffer = await res.body();
  const metadata = await sharp(buffer).metadata();
  expect(metadata.format).toBe("png");
  // Could add OCR check if needed to verify text content
});
```

## 2. Template Layout: Favicon Field Rendering

**Rationale:** PRD example includes `favicon` field, but tests don't specifically verify favicon rendering.

**File:** `tests/e2e/image-integrity.spec.ts`

**Test Case:**
```typescript
test("template with favicon field renders correctly", async ({ request }) => {
  // Similar setup as above, but use a template with:
  // { type: "image", field: "favicon", x: 60, y: 500, width: 48, height: 48 }

  // Use mock page that has favicon meta tag
  const res = await request.get(getApiUrl(`/og/${MOCK_HOST}/favicon-test?api-key=${apiKey}`));
  expect(res.status()).toBe(200);
  const buffer = await res.body();
  expect(buffer.length).toBeGreaterThan(1024);
});
```

## 3. Domain Validation: Invalid Formats

**Rationale:** Tests should reject malformed domain strings.

**File:** `tests/e2e/domains.spec.ts`

**Test Cases:**
```typescript
test("POST /domains - rejects invalid domain formats", async ({ request }) => {
  const invalidDomains = [
    "not-a-domain",
    "http://example.com",
    "ftp://example.com",
    "example..com",
    "",
    "a".repeat(300) // too long
  ];

  for (const domain of invalidDomains) {
    const res = await request.post(getApiUrl("/domains"), {
      headers: authHeaders(),
      data: { domain }
    });
    expect(res.status()).toBe(400);
  }
});
```

## 4. Metadata Scraping: Redirect Handling

**Rationale:** Ensure metadata is fetched from final URL after redirects.

**File:** `tests/e2e/og-generation.spec.ts`

**Test Case:**
```typescript
test("handles URL redirects correctly", async ({ request }) => {
  // Mock server needs a redirect endpoint
  const res = await request.get(getApiUrl(`/og/${MOCK_HOST}/redirect?api-key=${apiKey}`));
  expect(res.status()).toBe(200);
  // Verify metadata from redirected page is used
});
```

## 5. Caching Headers: Specific Validation

**Rationale:** Verify exact caching header values.

**File:** `tests/e2e/og-generation.spec.ts`

**Test Case:**
```typescript
test("caching headers have correct values", async ({ request }) => {
  const res = await request.get(getApiUrl(`/og/${MOCK_HOST}/product/123?api-key=${apiKey}`));
  const cacheControl = res.headers()["cache-control"];
  expect(cacheControl).toContain("max-age=");
  expect(cacheControl).toContain("public");
});
```

## 6. Integration: Database Failure Handling

**Rationale:** Test behavior when database is unavailable.

**File:** `tests/e2e/integration.spec.ts` (new file)

**Test Case:**
```typescript
test("handles database connection failure gracefully", async ({ request }) => {
  // Temporarily close DB connection
  // Make request
  // Expect 500 or appropriate error
});
```

## 7. Security: SQL Injection Attempts

**Rationale:** Verify input sanitization.

**File:** `tests/e2e/auth.spec.ts`

**Test Case:**
```typescript
test("rejects SQL injection in email field", async ({ request }) => {
  const maliciousEmails = [
    "'; DROP TABLE users; --",
    "admin' OR '1'='1",
    "<script>alert('xss')</script>"
  ];

  for (const email of maliciousEmails) {
    const res = await request.post(getApiUrl("/auth/register"), {
      data: { email, password: "secret123" }
    });
    expect(res.status()).toBe(400);
  }
});
```

## Implementation Notes

- Add these tests incrementally
- Update mock server for new endpoints if needed
- Consider using test.skip() for complex integration tests initially
- Run tests after each addition to ensure no regressions