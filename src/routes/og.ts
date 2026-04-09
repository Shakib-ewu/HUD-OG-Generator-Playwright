import { Router, Request, Response } from "express";
import { getDb } from "../db/index";
import { apiKeyAuth } from "../middleware/apiKeyAuth";
import { fetchMetadata } from "../services/metadata";
import { matchTemplate, getDefaultTemplate } from "../services/templateMatcher";
import { renderOgImage } from "../services/renderer";
import type { Domain } from "../types";

const router = Router();

router.get("/*targetUrl", apiKeyAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    // Express 5 wildcard params are arrays of path segments; rejoin them
    const rawParam = req.params.targetUrl;
    const targetUrl = Array.isArray(rawParam) ? rawParam.join("/") : rawParam;

    if (!targetUrl) {
      res.status(400).json({ error: "Target URL is required. Use /og/<url>" });
      return;
    }

    // Parse domain from the target URL
    let domain: string;
    try {
      const parsed = targetUrl.startsWith("http")
        ? new URL(targetUrl)
        : new URL(`http://${targetUrl}`);
      domain = parsed.hostname;
    } catch {
      res.status(400).json({ error: "Invalid target URL" });
      return;
    }

    // Check the domain is registered to this user
    const db = getDb();
    const domainRecord = db
      .prepare("SELECT * FROM domains WHERE user_id = ? AND domain = ?")
      .get(req.user!.id, domain) as Domain | undefined;

    if (!domainRecord) {
      res.status(403).json({
        error: `Domain "${domain}" is not registered to your account`,
      });
      return;
    }

    // Fetch metadata from target URL
    const metadata = await fetchMetadata(targetUrl);

    // Match template
    const urlPath = targetUrl.startsWith("http")
      ? new URL(targetUrl).pathname
      : new URL(`http://${targetUrl}`).pathname;

    const matched = matchTemplate(domainRecord.id, urlPath);
    const layout = matched ? matched.layout : getDefaultTemplate();

    // Render image
    const png = await renderOgImage(layout, metadata);

    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400");
    res.setHeader("X-Template-Used", matched ? matched.name : "default");
    res.send(png);
  } catch (error) {
    console.error("OG image generation error:", error);
    res.status(500).json({ error: "Failed to generate OG image" });
  }
});

export default router;
