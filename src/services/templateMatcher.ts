import { getDb } from "../db/index";
import type { Template, TemplateLayout } from "../types";

export interface MatchedTemplate {
  id: number;
  name: string;
  url_pattern: string;
  layout: TemplateLayout;
  priority: number;
}

const DEFAULT_TEMPLATE: TemplateLayout = {
  width: 1200,
  height: 630,
  background: "#1a1a2e",
  elements: [
    {
      type: "text",
      field: "og:title",
      x: 60,
      y: 80,
      fontSize: 48,
      color: "#ffffff",
      maxWidth: 1080,
    },
    {
      type: "text",
      field: "og:description",
      x: 60,
      y: 200,
      fontSize: 24,
      color: "#cccccc",
      maxWidth: 1080,
      maxLines: 3,
    },
    {
      type: "text",
      field: "og:site_name",
      x: 60,
      y: 520,
      fontSize: 20,
      color: "#888888",
    },
  ],
};

export function matchTemplate(
  domainId: number,
  urlPath: string
): MatchedTemplate | null {
  const db = getDb();
  const templates = db
    .prepare(
      "SELECT * FROM templates WHERE domain_id = ? ORDER BY priority DESC, id ASC"
    )
    .all(domainId) as Template[];

  for (const template of templates) {
    try {
      const regex = new RegExp(template.url_pattern);
      if (regex.test(urlPath)) {
        return {
          id: template.id,
          name: template.name,
          url_pattern: template.url_pattern,
          layout: JSON.parse(template.layout),
          priority: template.priority,
        };
      }
    } catch {
      // Skip templates with broken regex
      continue;
    }
  }

  return null;
}

export function getDefaultTemplate(): TemplateLayout {
  return { ...DEFAULT_TEMPLATE };
}
