import { test, expect } from "@playwright/test";
import { setupTestEnv, teardownTestEnv, resetTestDb, getApiUrl, basicAuthHeader } from "./setup";

test.describe("Templates API", () => {
  const EMAIL = "templates@example.com";
  const PASSWORD = "secret123";
  let domainId: number;

  const VALID_LAYOUT = {
    width: 1200,
    height: 630,
    background: "#1a1a2e",
    elements: [
      { type: "text", field: "og:title", x: 60, y: 80, fontSize: 48, color: "#ffffff" },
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
    await request.post(getApiUrl("/auth/register"), {
      data: { email: EMAIL, password: PASSWORD },
    });
    const domRes = await request.post(getApiUrl("/domains"), {
      headers: { Authorization: basicAuthHeader(EMAIL, PASSWORD) },
      data: { domain: "templates-test.com" },
    });
    const domBody = await domRes.json();
    domainId = domBody.id;
  });

  function authHeaders() {
    return { Authorization: basicAuthHeader(EMAIL, PASSWORD) };
  }

  test("POST /templates/domain/:id - creates template with valid regex", async ({ request }) => {
    const res = await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: {
        name: "Product Pages",
        url_pattern: "/product/\\d+",
        layout: VALID_LAYOUT,
        priority: 10,
      },
    });

    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.name).toBe("Product Pages");
    expect(body.url_pattern).toBe("/product/\\d+");
    expect(body.priority).toBe(10);
    expect(body.layout).toEqual(VALID_LAYOUT);
  });

  test("POST /templates/domain/:id - rejects invalid regex", async ({ request }) => {
    const res = await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: {
        name: "Bad Regex",
        url_pattern: "[invalid(",
        layout: VALID_LAYOUT,
      },
    });

    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("Invalid regex");
  });

  test("POST /templates/domain/:id - rejects invalid layout", async ({ request }) => {
    const res = await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: {
        name: "Bad Layout",
        url_pattern: "/.*",
        layout: { broken: true },
      },
    });

    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("Invalid layout");
  });

  test("POST /templates/domain/:id - rejects missing name", async ({ request }) => {
    const res = await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: {
        url_pattern: "/.*",
        layout: VALID_LAYOUT,
      },
    });

    expect(res.status()).toBe(400);
  });

  test("GET /templates/domain/:id - lists templates", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "T1", url_pattern: "/a.*", layout: VALID_LAYOUT, priority: 5 },
    });
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "T2", url_pattern: "/b.*", layout: VALID_LAYOUT, priority: 10 },
    });

    const res = await request.get(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
    });

    expect(res.status()).toBe(200);
    const templates = await res.json();
    expect(templates).toHaveLength(2);
    // Higher priority first
    expect(templates[0].name).toBe("T2");
    expect(templates[1].name).toBe("T1");
  });

  test("PUT /templates/:id - updates template", async ({ request }) => {
    const createRes = await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "Original", url_pattern: "/old/.*", layout: VALID_LAYOUT },
    });
    const { id } = await createRes.json();

    const newLayout = { ...VALID_LAYOUT, background: "#ff0000" };
    const updateRes = await request.put(getApiUrl(`/templates/${id}`), {
      headers: authHeaders(),
      data: { name: "Updated", url_pattern: "/new/.*", layout: newLayout, priority: 99 },
    });

    expect(updateRes.status()).toBe(200);
    const body = await updateRes.json();
    expect(body.name).toBe("Updated");
    expect(body.url_pattern).toBe("/new/.*");
    expect(body.layout.background).toBe("#ff0000");
    expect(body.priority).toBe(99);
  });

  test("PUT /templates/:id - rejects invalid regex on update", async ({ request }) => {
    const createRes = await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "T", url_pattern: "/ok/.*", layout: VALID_LAYOUT },
    });
    const { id } = await createRes.json();

    const res = await request.put(getApiUrl(`/templates/${id}`), {
      headers: authHeaders(),
      data: { url_pattern: "[broken(" },
    });
    expect(res.status()).toBe(400);
  });

  test("DELETE /templates/:id - deletes template", async ({ request }) => {
    const createRes = await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "Delete Me", url_pattern: "/del/.*", layout: VALID_LAYOUT },
    });
    const { id } = await createRes.json();

    const delRes = await request.delete(getApiUrl(`/templates/${id}`), {
      headers: authHeaders(),
    });
    expect(delRes.status()).toBe(200);

    const listRes = await request.get(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
    });
    const templates = await listRes.json();
    expect(templates).toHaveLength(0);
  });

  test("Cannot access another user's templates", async ({ request }) => {
    // Create template as user 1
    const createRes = await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "Private", url_pattern: "/priv/.*", layout: VALID_LAYOUT },
    });
    const { id } = await createRes.json();

    // Register user 2
    const email2 = "other@example.com";
    const password2 = "other123";
    await request.post(getApiUrl("/auth/register"), {
      data: { email: email2, password: password2 },
    });

    // User 2 cannot update or delete user 1's template
    const updateRes = await request.put(getApiUrl(`/templates/${id}`), {
      headers: { Authorization: basicAuthHeader(email2, password2) },
      data: { name: "Hacked" },
    });
    expect(updateRes.status()).toBe(404);

    const delRes = await request.delete(getApiUrl(`/templates/${id}`), {
      headers: { Authorization: basicAuthHeader(email2, password2) },
    });
    expect(delRes.status()).toBe(404);
  });

  test("Template priority ordering is respected", async ({ request }) => {
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "Low", url_pattern: "/.*", layout: VALID_LAYOUT, priority: 1 },
    });
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "High", url_pattern: "/.*", layout: VALID_LAYOUT, priority: 100 },
    });
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: { name: "Medium", url_pattern: "/.*", layout: VALID_LAYOUT, priority: 50 },
    });

    const res = await request.get(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
    });
    const templates = await res.json();
    expect(templates[0].name).toBe("High");
    expect(templates[1].name).toBe("Medium");
    expect(templates[2].name).toBe("Low");
  });
});
