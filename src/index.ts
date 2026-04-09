import express from "express";
import { initDb } from "./db/index";
import authRoutes from "./routes/auth";
import domainRoutes from "./routes/domains";
import templateRoutes from "./routes/templates";
import ogRoutes from "./routes/og";

export function createApp(dbPath?: string) {
  initDb(dbPath);

  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/auth", authRoutes);
  app.use("/domains", domainRoutes);
  app.use("/templates", templateRoutes);
  app.use("/og", ogRoutes);

  return app;
}

const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;

if (process.env.NODE_ENV !== "test") {
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`OG Image Generator API running on http://localhost:${PORT}`);
  });
}
