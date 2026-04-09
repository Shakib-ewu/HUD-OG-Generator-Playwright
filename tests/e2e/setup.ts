import type { Server } from "http";
import { createApp } from "../../src/index";
import { closeDb, resetDb } from "../../src/db/index";
import { startMockServer, stopMockServer } from "../fixtures/mock-server";
import { generateDemoImages } from "../fixtures/generate-demo-images";
import path from "path";
import fs from "fs";

const API_PORT = 3001;
const TEST_DB_PATH = path.join(__dirname, "..", "..", "data", "test.db");

let apiServer: Server | null = null;
let setupCount = 0;

export async function setupTestEnv(): Promise<void> {
  setupCount++;
  if (setupCount > 1) return; // Already set up by a previous describe block

  await generateDemoImages();
  await startMockServer();

  const dir = path.dirname(TEST_DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  if (fs.existsSync(TEST_DB_PATH)) {
    closeDb();
    try { fs.unlinkSync(TEST_DB_PATH); } catch { /* ignore */ }
  }

  const app = createApp(TEST_DB_PATH);
  await new Promise<void>((resolve) => {
    apiServer = app.listen(API_PORT, () => resolve());
  });
}

export async function teardownTestEnv(): Promise<void> {
  setupCount--;
  if (setupCount > 0) return; // Other describe blocks still need it

  if (apiServer) {
    await new Promise<void>((resolve) => {
      apiServer!.close(() => {
        apiServer = null;
        resolve();
      });
    });
  }
  await stopMockServer();
  closeDb();
}

export async function resetTestDb(): Promise<void> {
  resetDb();
}

export function getApiUrl(urlPath: string): string {
  return `http://localhost:${API_PORT}${urlPath}`;
}

export function basicAuthHeader(email: string, password: string): string {
  return "Basic " + Buffer.from(`${email}:${password}`).toString("base64");
}
