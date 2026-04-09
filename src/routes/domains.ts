import { Router, Request, Response } from "express";
import { getDb } from "../db/index";
import { basicAuth } from "../middleware/basicAuth";
import type { Domain } from "../types";

const router = Router();

router.use(basicAuth);

router.get("/", (req: Request, res: Response): void => {
  const db = getDb();
  const domains = db
    .prepare("SELECT * FROM domains WHERE user_id = ? ORDER BY created_at DESC")
    .all(req.user!.id) as Domain[];

  res.json(domains);
});

router.post("/", (req: Request, res: Response): void => {
  const { domain } = req.body;

  if (!domain || typeof domain !== "string") {
    res.status(400).json({ error: "Domain is required and must be a string" });
    return;
  }

  const cleaned = domain.toLowerCase().trim();
  if (!cleaned) {
    res.status(400).json({ error: "Domain cannot be empty" });
    return;
  }

  const db = getDb();

  const existing = db
    .prepare("SELECT id FROM domains WHERE user_id = ? AND domain = ?")
    .get(req.user!.id, cleaned);

  if (existing) {
    res.status(409).json({ error: "Domain already registered" });
    return;
  }

  const result = db
    .prepare("INSERT INTO domains (user_id, domain) VALUES (?, ?)")
    .run(req.user!.id, cleaned);

  res.status(201).json({
    id: result.lastInsertRowid,
    user_id: req.user!.id,
    domain: cleaned,
  });
});

router.delete("/:id", (req: Request, res: Response): void => {
  const db = getDb();
  const domainId = parseInt(String(req.params.id), 10);

  const domain = db
    .prepare("SELECT * FROM domains WHERE id = ? AND user_id = ?")
    .get(domainId, req.user!.id) as Domain | undefined;

  if (!domain) {
    res.status(404).json({ error: "Domain not found" });
    return;
  }

  db.prepare("DELETE FROM domains WHERE id = ?").run(domainId);
  res.json({ message: "Domain deleted" });
});

export default router;
