import { Router, Request, Response } from "express";
import { getDb } from "../db/index";
import { basicAuth } from "../middleware/basicAuth";
import type { Domain, Template, TemplateLayout } from "../types";

const router = Router();

router.use(basicAuth);

function isValidRegex(pattern: string): boolean {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

function isValidLayout(layout: unknown): layout is TemplateLayout {
  if (!layout || typeof layout !== "object") return false;
  const l = layout as Record<string, unknown>;
  return (
    typeof l.width === "number" &&
    typeof l.height === "number" &&
    typeof l.background === "string" &&
    Array.isArray(l.elements)
  );
}

router.get("/domain/:domainId", (req: Request, res: Response): void => {
  const db = getDb();
  const domainId = parseInt(String(req.params.domainId), 10);

  const domain = db
    .prepare("SELECT * FROM domains WHERE id = ? AND user_id = ?")
    .get(domainId, req.user!.id) as Domain | undefined;

  if (!domain) {
    res.status(404).json({ error: "Domain not found" });
    return;
  }

  const templates = db
    .prepare("SELECT * FROM templates WHERE domain_id = ? ORDER BY priority DESC, created_at DESC")
    .all(domainId) as Template[];

  const parsed = templates.map((t) => ({ ...t, layout: JSON.parse(t.layout) }));
  res.json(parsed);
});

router.post("/domain/:domainId", (req: Request, res: Response): void => {
  const db = getDb();
  const domainId = parseInt(String(req.params.domainId), 10);

  const domain = db
    .prepare("SELECT * FROM domains WHERE id = ? AND user_id = ?")
    .get(domainId, req.user!.id) as Domain | undefined;

  if (!domain) {
    res.status(404).json({ error: "Domain not found" });
    return;
  }

  const { name, url_pattern, layout, priority } = req.body;

  if (!name || typeof name !== "string") {
    res.status(400).json({ error: "Template name is required" });
    return;
  }

  if (!url_pattern || typeof url_pattern !== "string") {
    res.status(400).json({ error: "URL pattern is required" });
    return;
  }

  if (!isValidRegex(url_pattern)) {
    res.status(400).json({ error: "Invalid regex pattern" });
    return;
  }

  if (!isValidLayout(layout)) {
    res.status(400).json({
      error: "Invalid layout. Must include width, height, background, and elements array",
    });
    return;
  }

  const result = db
    .prepare(
      "INSERT INTO templates (domain_id, name, url_pattern, layout, priority) VALUES (?, ?, ?, ?, ?)"
    )
    .run(domainId, name, url_pattern, JSON.stringify(layout), priority ?? 0);

  res.status(201).json({
    id: result.lastInsertRowid,
    domain_id: domainId,
    name,
    url_pattern,
    layout,
    priority: priority ?? 0,
  });
});

router.put("/:id", (req: Request, res: Response): void => {
  const db = getDb();
  const templateId = parseInt(String(req.params.id), 10);

  const template = db.prepare("SELECT t.*, d.user_id FROM templates t JOIN domains d ON t.domain_id = d.id WHERE t.id = ?").get(templateId) as
    | (Template & { user_id: number })
    | undefined;

  if (!template || template.user_id !== req.user!.id) {
    res.status(404).json({ error: "Template not found" });
    return;
  }

  const { name, url_pattern, layout, priority } = req.body;

  if (url_pattern !== undefined && !isValidRegex(url_pattern)) {
    res.status(400).json({ error: "Invalid regex pattern" });
    return;
  }

  if (layout !== undefined && !isValidLayout(layout)) {
    res.status(400).json({
      error: "Invalid layout. Must include width, height, background, and elements array",
    });
    return;
  }

  const updates: string[] = [];
  const values: unknown[] = [];

  if (name !== undefined) {
    updates.push("name = ?");
    values.push(name);
  }
  if (url_pattern !== undefined) {
    updates.push("url_pattern = ?");
    values.push(url_pattern);
  }
  if (layout !== undefined) {
    updates.push("layout = ?");
    values.push(JSON.stringify(layout));
  }
  if (priority !== undefined) {
    updates.push("priority = ?");
    values.push(priority);
  }

  if (updates.length === 0) {
    res.status(400).json({ error: "No fields to update" });
    return;
  }

  values.push(templateId);
  db.prepare(`UPDATE templates SET ${updates.join(", ")} WHERE id = ?`).run(...values);

  const updated = db.prepare("SELECT * FROM templates WHERE id = ?").get(templateId) as Template;
  res.json({ ...updated, layout: JSON.parse(updated.layout) });
});

router.delete("/:id", (req: Request, res: Response): void => {
  const db = getDb();
  const templateId = parseInt(String(req.params.id), 10);

  const template = db.prepare("SELECT t.*, d.user_id FROM templates t JOIN domains d ON t.domain_id = d.id WHERE t.id = ?").get(templateId) as
    | (Template & { user_id: number })
    | undefined;

  if (!template || template.user_id !== req.user!.id) {
    res.status(404).json({ error: "Template not found" });
    return;
  }

  db.prepare("DELETE FROM templates WHERE id = ?").run(templateId);
  res.json({ message: "Template deleted" });
});

export default router;
