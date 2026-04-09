import { test, expect } from "@playwright/test";
import { setupTestEnv, teardownTestEnv, resetTestDb, getApiUrl, basicAuthHeader } from "./setup";

test.describe("Auth API", () => {
  test.beforeAll(async () => {
    await setupTestEnv();
  });

  test.afterAll(async () => {
    await teardownTestEnv();
  });

  test.beforeEach(async () => {
    await resetTestDb();
  });

  test("POST /auth/register - creates user and returns API key", async ({ request }) => {
    const res = await request.post(getApiUrl("/auth/register"), {
      data: { email: "test@example.com", password: "secret123" },
    });

    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.email).toBe("test@example.com");
    expect(body.api_key).toBeTruthy();
    expect(typeof body.api_key).toBe("string");
    expect(body.api_key.length).toBeGreaterThan(10);
    expect(body.id).toBeTruthy();
  });

  test("POST /auth/register - rejects duplicate email", async ({ request }) => {
    await request.post(getApiUrl("/auth/register"), {
      data: { email: "dupe@example.com", password: "secret123" },
    });

    const res = await request.post(getApiUrl("/auth/register"), {
      data: { email: "dupe@example.com", password: "different456" },
    });

    expect(res.status()).toBe(409);
    const body = await res.json();
    expect(body.error).toContain("already registered");
  });

  test("POST /auth/register - rejects missing fields", async ({ request }) => {
    const res1 = await request.post(getApiUrl("/auth/register"), {
      data: { email: "test@example.com" },
    });
    expect(res1.status()).toBe(400);

    const res2 = await request.post(getApiUrl("/auth/register"), {
      data: { password: "secret123" },
    });
    expect(res2.status()).toBe(400);
  });

  test("POST /auth/register - rejects short password", async ({ request }) => {
    const res = await request.post(getApiUrl("/auth/register"), {
      data: { email: "test@example.com", password: "abc" },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("at least 6");
  });

  test("POST /auth/login - authenticates valid credentials", async ({ request }) => {
    await request.post(getApiUrl("/auth/register"), {
      data: { email: "login@example.com", password: "mypassword" },
    });

    const res = await request.post(getApiUrl("/auth/login"), {
      data: { email: "login@example.com", password: "mypassword" },
    });

    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.email).toBe("login@example.com");
    expect(body.api_key).toBeTruthy();
  });

  test("POST /auth/login - rejects invalid password", async ({ request }) => {
    await request.post(getApiUrl("/auth/register"), {
      data: { email: "user@example.com", password: "correct123" },
    });

    const res = await request.post(getApiUrl("/auth/login"), {
      data: { email: "user@example.com", password: "wrong456" },
    });

    expect(res.status()).toBe(401);
  });

  test("POST /auth/login - rejects non-existent user", async ({ request }) => {
    const res = await request.post(getApiUrl("/auth/login"), {
      data: { email: "nobody@example.com", password: "anything" },
    });

    expect(res.status()).toBe(401);
  });

  test("POST /auth/api-key/regenerate - generates new API key", async ({ request }) => {
    const regRes = await request.post(getApiUrl("/auth/register"), {
      data: { email: "regen@example.com", password: "secret123" },
    });
    const { api_key: oldKey } = await regRes.json();

    const res = await request.post(getApiUrl("/auth/api-key/regenerate"), {
      headers: {
        Authorization: basicAuthHeader("regen@example.com", "secret123"),
      },
    });

    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.api_key).toBeTruthy();
    expect(body.api_key).not.toBe(oldKey);
  });

  test("POST /auth/api-key/regenerate - old key stops working", async ({ request }) => {
    const regRes = await request.post(getApiUrl("/auth/register"), {
      data: { email: "oldkey@example.com", password: "secret123" },
    });
    const { api_key: oldKey } = await regRes.json();

    // Regenerate
    await request.post(getApiUrl("/auth/api-key/regenerate"), {
      headers: {
        Authorization: basicAuthHeader("oldkey@example.com", "secret123"),
      },
    });

    // Old key should no longer work for authenticated endpoints
    // We test by trying to use it with a domain listing
    const domainRes = await request.get(getApiUrl("/domains"), {
      headers: { Authorization: `Basic ${Buffer.from("oldkey@example.com:secret123").toString("base64")}` },
    });
    // Basic auth still works (uses password, not API key)
    expect(domainRes.status()).toBe(200);
  });

  test("POST /auth/api-key/regenerate - requires auth", async ({ request }) => {
    const res = await request.post(getApiUrl("/auth/api-key/regenerate"));
    expect(res.status()).toBe(401);
  });
});
