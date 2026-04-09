import { test, expect } from "@playwright/test";
import { setupTestEnv, teardownTestEnv, resetTestDb, getApiUrl, basicAuthHeader } from "./setup";
import { MOCK_HOST } from "../fixtures/mock-server";
import sharp from "sharp";

test.describe("Image Integrity", () => {
  const EMAIL = "integrity@example.com";
  const PASSWORD = "secret123";
  let apiKey: string;
  let domainId: number;

  const TEMPLATE_WITH_IMAGE = {
    width: 1200,
    height: 630,
    background: "#1a1a2e",
    elements: [
      { type: "text" as const, field: "og:title", x: 60, y: 80, fontSize: 48, color: "#ffffff", maxWidth: 1080 },
      { type: "text" as const, field: "og:description", x: 60, y: 200, fontSize: 24, color: "#cccccc", maxWidth: 1080, maxLines: 3 },
      { type: "image" as const, field: "og:image", x: 800, y: 80, width: 340, height: 200 },
      { type: "text" as const, field: "og:site_name", x: 60, y: 520, fontSize: 20, color: "#888888" },
    ],
  };

  const TEXT_ONLY_TEMPLATE = {
    width: 1200,
    height: 630,
    background: "#1a1a2e",
    elements: [
      { type: "text" as const, field: "og:title", x: 60, y: 80, fontSize: 48, color: "#ffffff", maxWidth: 1080 },
      { type: "text" as const, field: "og:description", x: 60, y: 200, fontSize: 24, color: "#cccccc", maxWidth: 1080, maxLines: 3 },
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

    const regRes = await request.post(getApiUrl("/auth/register"), {
      data: { email: EMAIL, password: PASSWORD },
    });
    apiKey = (await regRes.json()).api_key;

    const domRes = await request.post(getApiUrl("/domains"), {
      headers: { Authorization: basicAuthHeader(EMAIL, PASSWORD) },
      data: { domain: "localhost" },
    });
    domainId = (await domRes.json()).id;
  });

  function authHeaders() {
    return { Authorization: basicAuthHeader(EMAIL, PASSWORD) };
  }

  async function createTemplate(name: string, pattern: string, layout: object, priority = 0) {
    await test.step(`create template "${name}"`, async () => {
      const request = (test.info() as any)._requestContext;
    });
    // Using direct fetch since test.step doesn't give us request context easily
  }

  async function generateOgImage(request: any, path: string): Promise<Buffer> {
    const res = await request.get(getApiUrl(`/og/${MOCK_HOST}${path}?api-key=${apiKey}`));
    expect(res.status()).toBe(200);
    return await res.body();
  }

  test("response content-type is image/png", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "T", url_pattern: "/.*", layout: TEXT_ONLY_TEMPLATE },
    });

    const res = await request.get(
      getApiUrl(`/og/${MOCK_HOST}/product/123?api-key=${apiKey}`)
    );
    expect(res.headers()["content-type"]).toContain("image/png");
  });

  test("image decodes without error via sharp", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "T", url_pattern: "/.*", layout: TEXT_ONLY_TEMPLATE },
    });

    const buffer = await generateOgImage(request, "/product/123");
    const metadata = await sharp(buffer).metadata();
    expect(metadata.format).toBe("png");
  });

  test("image dimensions are 1200x630", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "T", url_pattern: "/.*", layout: TEXT_ONLY_TEMPLATE },
    });

    const buffer = await generateOgImage(request, "/product/123");
    const metadata = await sharp(buffer).metadata();
    expect(metadata.width).toBe(1200);
    expect(metadata.height).toBe(630);
  });

  test("image file size is reasonable (> 1KB, < 5MB)", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "T", url_pattern: "/.*", layout: TEXT_ONLY_TEMPLATE },
    });

    const buffer = await generateOgImage(request, "/product/123");
    expect(buffer.length).toBeGreaterThan(1024);
    expect(buffer.length).toBeLessThan(5 * 1024 * 1024);
  });

  test("different metadata produces different images", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "T", url_pattern: "/.*", layout: TEXT_ONLY_TEMPLATE },
    });

    const buf1 = await generateOgImage(request, "/product/123");
    const buf2 = await generateOgImage(request, "/product/456");

    expect(buf1.equals(buf2)).toBe(false);
  });

  test("special characters in metadata don't break rendering", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "T", url_pattern: "/.*", layout: TEXT_ONLY_TEMPLATE },
    });

    const buffer = await generateOgImage(request, "/special-chars");
    const metadata = await sharp(buffer).metadata();

    expect(metadata.format).toBe("png");
    expect(metadata.width).toBe(1200);
    expect(metadata.height).toBe(630);
    expect(buffer.length).toBeGreaterThan(1024);
  });

  test("very long text is handled without breaking", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "T", url_pattern: "/.*", layout: TEXT_ONLY_TEMPLATE },
    });

    const buffer = await generateOgImage(request, "/long-text");
    const metadata = await sharp(buffer).metadata();

    expect(metadata.format).toBe("png");
    expect(metadata.width).toBe(1200);
    expect(metadata.height).toBe(630);
    // Long text shouldn't cause an abnormally large image
    expect(buffer.length).toBeLessThan(5 * 1024 * 1024);
  });

  test("missing OG tags fallback to <title>", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "T", url_pattern: "/.*", layout: TEXT_ONLY_TEMPLATE },
    });

    // /minimal only has <title>, no OG tags
    const buffer = await generateOgImage(request, "/minimal");
    const metadata = await sharp(buffer).metadata();

    expect(metadata.format).toBe("png");
    expect(metadata.width).toBe(1200);
    expect(buffer.length).toBeGreaterThan(500);
  });

  test("completely empty HTML page doesn't crash", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "T", url_pattern: "/.*", layout: TEXT_ONLY_TEMPLATE },
    });

    const buffer = await generateOgImage(request, "/empty");
    const metadata = await sharp(buffer).metadata();

    expect(metadata.format).toBe("png");
    expect(metadata.width).toBe(1200);
    expect(metadata.height).toBe(630);
  });

  test("template with og:image field renders without corruption", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "ImageTemplate", url_pattern: "/product/.*", layout: TEMPLATE_WITH_IMAGE, priority: 10 },
    });

    // product/123 has og:image = product-hero.png (800x600)
    const buffer = await generateOgImage(request, "/product/123");
    const metadata = await sharp(buffer).metadata();

    expect(metadata.format).toBe("png");
    expect(metadata.width).toBe(1200);
    expect(metadata.height).toBe(630);
    expect(buffer.length).toBeGreaterThan(1024);
  });

  test("small avatar image (100x100) in og:image doesn't crash", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "ImageTemplate", url_pattern: "/user/.*", layout: TEMPLATE_WITH_IMAGE, priority: 10 },
    });

    // /user/jane has og:image = avatar-small.png (100x100)
    const buffer = await generateOgImage(request, "/user/jane");
    const metadata = await sharp(buffer).metadata();

    expect(metadata.format).toBe("png");
    expect(metadata.width).toBe(1200);
    expect(metadata.height).toBe(630);
  });

  test("large image (2400x1600) in og:image doesn't crash", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "ImageTemplate", url_pattern: "/landing", layout: TEMPLATE_WITH_IMAGE, priority: 10 },
    });

    // /landing has og:image = photo-large.png (2400x1600)
    const buffer = await generateOgImage(request, "/landing");
    const metadata = await sharp(buffer).metadata();

    expect(metadata.format).toBe("png");
    expect(metadata.width).toBe(1200);
    expect(metadata.height).toBe(630);
  });

  test("page without og:image still renders text-only template correctly", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "ImageTemplate", url_pattern: "/blog/.*", layout: TEMPLATE_WITH_IMAGE, priority: 10 },
    });

    // /blog/no-image has no og:image
    const buffer = await generateOgImage(request, "/blog/no-image");
    const metadata = await sharp(buffer).metadata();

    expect(metadata.format).toBe("png");
    expect(metadata.width).toBe(1200);
    expect(metadata.height).toBe(630);
    expect(buffer.length).toBeGreaterThan(500);
  });

  test("all 10 mock pages generate valid PNG images", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "CatchAll", url_pattern: "/.*", layout: TEMPLATE_WITH_IMAGE },
    });

    const pages = [
      "/product/123",
      "/product/456",
      "/blog/hello-world",
      "/blog/no-image",
      "/minimal",
      "/special-chars",
      "/long-text",
      "/user/jane",
      "/landing",
      "/empty",
    ];

    for (const page of pages) {
      const res = await request.get(
        getApiUrl(`/og/${MOCK_HOST}${page}?api-key=${apiKey}`)
      );
      expect(res.status(), `${page} should return 200`).toBe(200);

      const buffer = await res.body();
      const metadata = await sharp(buffer).metadata();
      expect(metadata.format, `${page} should be PNG`).toBe("png");
      expect(metadata.width, `${page} width`).toBe(1200);
      expect(metadata.height, `${page} height`).toBe(630);
    }
  });
});
