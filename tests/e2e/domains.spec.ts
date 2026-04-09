import { test, expect } from "@playwright/test";
import { setupTestEnv, teardownTestEnv, resetTestDb, getApiUrl, basicAuthHeader } from "./setup";

test.describe("Domains API", () => {
  const EMAIL = "domains@example.com";
  const PASSWORD = "secret123";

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
  });

  function authHeaders() {
    return { Authorization: basicAuthHeader(EMAIL, PASSWORD) };
  }

  test("POST /domains - adds a domain", async ({ request }) => {
    const res = await request.post(getApiUrl("/domains"), {
      headers: authHeaders(),
      data: { domain: "www.example.com" },
    });

    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.domain).toBe("www.example.com");
    expect(body.id).toBeTruthy();
  });

  test("GET /domains - lists user's domains", async ({ request }) => {
    await request.post(getApiUrl("/domains"), {
      headers: authHeaders(),
      data: { domain: "site-a.com" },
    });
    await request.post(getApiUrl("/domains"), {
      headers: authHeaders(),
      data: { domain: "site-b.com" },
    });

    const res = await request.get(getApiUrl("/domains"), {
      headers: authHeaders(),
    });

    expect(res.status()).toBe(200);
    const domains = await res.json();
    expect(domains).toHaveLength(2);
    const names = domains.map((d: any) => d.domain);
    expect(names).toContain("site-a.com");
    expect(names).toContain("site-b.com");
  });

  test("POST /domains - prevents duplicate domain for same user", async ({ request }) => {
    await request.post(getApiUrl("/domains"), {
      headers: authHeaders(),
      data: { domain: "dup.com" },
    });

    const res = await request.post(getApiUrl("/domains"), {
      headers: authHeaders(),
      data: { domain: "dup.com" },
    });

    expect(res.status()).toBe(409);
    const body = await res.json();
    expect(body.error).toContain("already registered");
  });

  test("POST /domains - normalizes domain to lowercase", async ({ request }) => {
    const res = await request.post(getApiUrl("/domains"), {
      headers: authHeaders(),
      data: { domain: "WWW.EXAMPLE.COM" },
    });

    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.domain).toBe("www.example.com");
  });

  test("POST /domains - rejects empty domain", async ({ request }) => {
    const res = await request.post(getApiUrl("/domains"), {
      headers: authHeaders(),
      data: { domain: "" },
    });
    expect(res.status()).toBe(400);
  });

  test("DELETE /domains/:id - removes a domain", async ({ request }) => {
    const createRes = await request.post(getApiUrl("/domains"), {
      headers: authHeaders(),
      data: { domain: "delete-me.com" },
    });
    const { id } = await createRes.json();

    const delRes = await request.delete(getApiUrl(`/domains/${id}`), {
      headers: authHeaders(),
    });
    expect(delRes.status()).toBe(200);

    // Verify it's gone
    const listRes = await request.get(getApiUrl("/domains"), {
      headers: authHeaders(),
    });
    const domains = await listRes.json();
    expect(domains).toHaveLength(0);
  });

  test("DELETE /domains/:id - cascades deletes to templates", async ({ request }) => {
    // Create domain
    const domRes = await request.post(getApiUrl("/domains"), {
      headers: authHeaders(),
      data: { domain: "cascade.com" },
    });
    const { id: domainId } = await domRes.json();

    // Create template
    await request.post(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
      data: {
        name: "Product Template",
        url_pattern: "/product/.*",
        layout: { width: 1200, height: 630, background: "#000", elements: [] },
      },
    });

    // Delete domain - should cascade
    await request.delete(getApiUrl(`/domains/${domainId}`), {
      headers: authHeaders(),
    });

    // Templates for that domain should be gone
    const templatesRes = await request.get(getApiUrl(`/templates/domain/${domainId}`), {
      headers: authHeaders(),
    });
    expect(templatesRes.status()).toBe(404);
  });

  test("Domains are isolated between users", async ({ request }) => {
    // Create second user
    const email2 = "other@example.com";
    const password2 = "other123";
    await request.post(getApiUrl("/auth/register"), {
      data: { email: email2, password: password2 },
    });

    // User 1 adds domain
    await request.post(getApiUrl("/domains"), {
      headers: authHeaders(),
      data: { domain: "user1.com" },
    });

    // User 2 should see empty domains
    const res = await request.get(getApiUrl("/domains"), {
      headers: { Authorization: basicAuthHeader(email2, password2) },
    });
    const domains = await res.json();
    expect(domains).toHaveLength(0);
  });

  test("Requires authentication", async ({ request }) => {
    const res = await request.get(getApiUrl("/domains"));
    expect(res.status()).toBe(401);
  });
});
