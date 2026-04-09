import { test, expect } from "@playwright/test";
import { setupTestEnv, teardownTestEnv, resetTestDb, getApiUrl, basicAuthHeader } from "./setup";
import { MOCK_DOMAIN, MOCK_HOST } from "../fixtures/mock-server";

test.describe("OG Image Generation", () => {
  const EMAIL = "og@example.com";
  const PASSWORD = "secret123";
  let apiKey: string;
  let domainId: number;

  const TEMPLATE_LAYOUT = {
    width: 1200,
    height: 630,
    background: "#1a1a2e",
    elements: [
      { type: "text" as const, field: "og:title", x: 60, y: 80, fontSize: 48, color: "#ffffff", maxWidth: 1080 },
      { type: "text" as const, field: "og:description", x: 60, y: 200, fontSize: 24, color: "#cccccc", maxWidth: 1080, maxLines: 3 },
      { type: "text" as const, field: "og:site_name", x: 60, y: 520, fontSize: 20, color: "#888888" },
    ],
  };

  test.beforeAll(async () => {
    await setupTestEnv();
  });

  test.afterAll(async () => {
    await teardownTestEnv();
  });

  test.beforeEach(async ({ request }) => {
    await resetTestDb();

    // Register user
    const regRes = await request.post(getApiUrl("/auth/register"), {
      data: { email: EMAIL, password: PASSWORD },
    });
    const regBody = await regRes.json();
    apiKey = regBody.api_key;

    // Add mock server domain
    const domRes = await request.post(getApiUrl("/domains"), {
      headers: { Authorization: basicAuthHeader(EMAIL, PASSWORD) },
      data: { domain: "localhost" },
    });
    const domBody = await domRes.json();
    domainId = domBody.id;

    // Create a product template
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: { Authorization: basicAuthHeader(EMAIL, PASSWORD) },
      data: {
        name: "Product Template",
        url_pattern: "/product/.*",
        layout: TEMPLATE_LAYOUT,
        priority: 10,
      },
    });

    // Create a catch-all template
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: { Authorization: basicAuthHeader(EMAIL, PASSWORD) },
      data: {
        name: "Catch All",
        url_pattern: "/.*",
        layout: { ...TEMPLATE_LAYOUT, background: "#2e1a1a" },
        priority: 1,
      },
    });
  });

  test("generates PNG for product page with full OG tags", async ({ request }) => {
    const res = await request.get(
      getApiUrl(`/og/${MOCK_HOST}/product/123?api-key=${apiKey}`)
    );

    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
    expect(res.headers()["x-template-used"]).toBe("Product Template");

    const buffer = await res.body();
    expect(buffer.length).toBeGreaterThan(1000);
  });

  test("uses catch-all template for unmatched paths", async ({ request }) => {
    const res = await request.get(
      getApiUrl(`/og/${MOCK_HOST}/landing?api-key=${apiKey}`)
    );

    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
    expect(res.headers()["x-template-used"]).toBe("Catch All");
  });

  test("falls back to default template when no templates match", async ({ request }) => {
    // Reset to have no templates
    await resetTestDb();
    const regRes = await request.post(getApiUrl("/auth/register"), {
      data: { email: EMAIL, password: PASSWORD },
    });
    apiKey = (await regRes.json()).api_key;

    const domRes = await request.post(getApiUrl("/domains"), {
      headers: { Authorization: basicAuthHeader(EMAIL, PASSWORD) },
      data: { domain: "localhost" },
    });
    domainId = (await domRes.json()).id;

    // No templates created - should use default
    const res = await request.get(
      getApiUrl(`/og/${MOCK_HOST}/product/123?api-key=${apiKey}`)
    );

    expect(res.status()).toBe(200);
    expect(res.headers()["x-template-used"]).toBe("default");
  });

  test("returns 401 for invalid API key", async ({ request }) => {
    const res = await request.get(
      getApiUrl(`/og/${MOCK_HOST}/product/123?api-key=invalid-key-123`)
    );
    expect(res.status()).toBe(401);
  });

  test("returns 401 when no API key provided", async ({ request }) => {
    const res = await request.get(getApiUrl(`/og/${MOCK_HOST}/product/123`));
    expect(res.status()).toBe(401);
  });

  test("returns 403 for unregistered domain", async ({ request }) => {
    const res = await request.get(
      getApiUrl(`/og/http://unknown-domain.com/page?api-key=${apiKey}`)
    );
    expect(res.status()).toBe(403);
  });

  test("handles page with minimal metadata", async ({ request }) => {
    const res = await request.get(
      getApiUrl(`/og/${MOCK_HOST}/minimal?api-key=${apiKey}`)
    );

    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
    const buffer = await res.body();
    expect(buffer.length).toBeGreaterThan(500);
  });

  test("handles empty page without crashing", async ({ request }) => {
    const res = await request.get(
      getApiUrl(`/og/${MOCK_HOST}/empty?api-key=${apiKey}`)
    );

    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
  });

  test("generates different images for different URLs", async ({ request }) => {
    const res1 = await request.get(
      getApiUrl(`/og/${MOCK_HOST}/product/123?api-key=${apiKey}`)
    );
    const res2 = await request.get(
      getApiUrl(`/og/${MOCK_HOST}/product/456?api-key=${apiKey}`)
    );

    const buf1 = await res1.body();
    const buf2 = await res2.body();

    // Different content should produce different images
    expect(buf1.equals(buf2)).toBe(false);
  });

  test("includes caching headers in response", async ({ request }) => {
    const res = await request.get(
      getApiUrl(`/og/${MOCK_HOST}/product/123?api-key=${apiKey}`)
    );

    expect(res.headers()["cache-control"]).toBeTruthy();
    expect(res.headers()["cache-control"]).toContain("max-age");
  });
});
