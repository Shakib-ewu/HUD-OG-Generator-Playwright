import { Router, Request, Response } from "express";
import { getDb } from "../db/index";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { basicAuth } from "../middleware/basicAuth";
import type { User } from "../types";

const router = Router();

router.post("/register", (req: Request, res: Response): void => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }

  if (typeof email !== "string" || typeof password !== "string") {
    res.status(400).json({ error: "Email and password must be strings" });
    return;
  }

  if (password.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters" });
    return;
  }

  const db = getDb();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    res.status(409).json({ error: "Email already registered" });
    return;
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const apiKey = uuidv4();

  const result = db
    .prepare("INSERT INTO users (email, password_hash, api_key) VALUES (?, ?, ?)")
    .run(email, passwordHash, apiKey);

  res.status(201).json({
    id: result.lastInsertRowid,
    email,
    api_key: apiKey,
  });
});

router.post("/login", (req: Request, res: Response): void => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }

  const db = getDb();
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as User | undefined;

  if (!user) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  const valid = bcrypt.compareSync(password, user.password_hash);
  if (!valid) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  res.json({
    id: user.id,
    email: user.email,
    api_key: user.api_key,
  });
});

router.post("/api-key/regenerate", basicAuth, (req: Request, res: Response): void => {
  const db = getDb();
  const newApiKey = uuidv4();

  db.prepare("UPDATE users SET api_key = ? WHERE id = ?").run(newApiKey, req.user!.id);

  res.json({ api_key: newApiKey });
});

export default router;
