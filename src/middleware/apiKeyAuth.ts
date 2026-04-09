import { Request, Response, NextFunction } from "express";
import { getDb } from "../db/index";
import type { User } from "../types";

export function apiKeyAuth(req: Request, res: Response, next: NextFunction): void {
  const apiKey = req.query["api-key"] as string | undefined;

  if (!apiKey) {
    res.status(401).json({ error: "API key required. Pass ?api-key=<key>" });
    return;
  }

  const db = getDb();
  const user = db.prepare("SELECT * FROM users WHERE api_key = ?").get(apiKey) as User | undefined;

  if (!user) {
    res.status(401).json({ error: "Invalid API key" });
    return;
  }

  req.user = user;
  next();
}
