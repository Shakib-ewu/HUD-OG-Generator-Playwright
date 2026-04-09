import express from "express";
import path from "path";
import type { Server } from "http";

const IMAGES_DIR = path.join(__dirname, "images");

export const MOCK_PORT = 4444;
export const MOCK_DOMAIN = `localhost:${MOCK_PORT}`;
export const MOCK_HOST = `http://${MOCK_DOMAIN}`;

function ogPage(options: {
  title?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogSiteName?: string;
  empty?: boolean;
}): string {
  if (options.empty) return "<html><body></body></html>";

  const metaTags: string[] = [];
  if (options.ogTitle) metaTags.push(`<meta property="og:title" content="${escapeHtml(options.ogTitle)}" />`);
  if (options.ogDescription) metaTags.push(`<meta property="og:description" content="${escapeHtml(options.ogDescription)}" />`);
  if (options.ogImage) metaTags.push(`<meta property="og:image" content="${options.ogImage}" />`);
  if (options.ogSiteName) metaTags.push(`<meta property="og:site_name" content="${escapeHtml(options.ogSiteName)}" />`);

  const titleTag = options.title ? `<title>${escapeHtml(options.title)}</title>` : "";

  return `<!DOCTYPE html>
<html>
<head>
  ${titleTag}
  ${metaTags.join("\n  ")}
  <link rel="icon" href="${MOCK_HOST}/images/icon-tiny.png" />
</head>
<body><h1>${escapeHtml(options.ogTitle || options.title || "")}</h1></body>
</html>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function createMockServer(): express.Express {
  const app = express();

  // Serve demo images statically
  app.use("/images", express.static(IMAGES_DIR));

  // Page 1: Full product page
  app.get("/product/123", (_req, res) => {
    res.send(ogPage({
      title: "Wireless Headphones - ShopXYZ",
      ogTitle: "Wireless Headphones",
      ogDescription: "Premium noise-canceling wireless headphones with 40-hour battery life and crystal-clear audio quality.",
      ogImage: `${MOCK_HOST}/images/product-hero.png`,
      ogSiteName: "ShopXYZ",
    }));
  });

  // Page 2: Another product
  app.get("/product/456", (_req, res) => {
    res.send(ogPage({
      title: "Running Shoes - ShopXYZ",
      ogTitle: "Running Shoes",
      ogDescription: "Lightweight running shoes designed for marathon performance and all-day comfort.",
      ogImage: `${MOCK_HOST}/images/thumbnail-square.png`,
      ogSiteName: "ShopXYZ",
    }));
  });

  // Page 3: Blog post with image
  app.get("/blog/hello-world", (_req, res) => {
    res.send(ogPage({
      title: "Hello World - My Blog",
      ogTitle: "Hello World",
      ogDescription: "Welcome to my first blog post! In this article, we explore the fundamentals of web development, from HTML basics to modern JavaScript frameworks. Join us on this journey through the ever-evolving world of technology.",
      ogImage: `${MOCK_HOST}/images/blog-cover.png`,
      ogSiteName: "My Blog",
    }));
  });

  // Page 4: Blog post without og:image
  app.get("/blog/no-image", (_req, res) => {
    res.send(ogPage({
      title: "No Image Post - My Blog",
      ogTitle: "A Post Without Image",
      ogDescription: "This blog post intentionally has no OG image to test fallback behavior.",
      ogSiteName: "My Blog",
    }));
  });

  // Page 5: Minimal - only <title>, no OG tags
  app.get("/minimal", (_req, res) => {
    res.send(ogPage({
      title: "Just A Simple Page Title",
    }));
  });

  // Page 6: Special characters / Unicode / emoji
  app.get("/special-chars", (_req, res) => {
    res.send(ogPage({
      title: "Caf\u00e9 Latt\u00e9 \u2615 - Best Coffee",
      ogTitle: "Caf\u00e9 Latt\u00e9 \u2615 - Best Coffee",
      ogDescription: "\u2728 Special chars: <script>alert('xss')</script> & \"quotes\" & \u00e9\u00e8\u00ea\u00eb \u00fc\u00f6\u00e4 \ud83c\udf89\ud83d\ude80",
      ogImage: `${MOCK_HOST}/images/og-standard.png`,
      ogSiteName: "Caf\u00e9 World",
    }));
  });

  // Page 7: Extremely long text
  app.get("/long-text", (_req, res) => {
    const longTitle = "This Is An Extremely Long Page Title That Goes On And On And On " +
      "To Test How The OG Image Generator Handles Very Long Titles Without Breaking " +
      "The Layout Or Causing Any Rendering Issues In The Final PNG Output Image File";
    const longDescription = "Lorem ipsum dolor sit amet, ".repeat(50).trim();

    res.send(ogPage({
      title: longTitle,
      ogTitle: longTitle,
      ogDescription: longDescription,
      ogImage: `${MOCK_HOST}/images/banner-wide.png`,
      ogSiteName: "Verbose Platform",
    }));
  });

  // Page 8: User profile
  app.get("/user/jane", (_req, res) => {
    res.send(ogPage({
      title: "Jane Doe - Profile",
      ogTitle: "Jane Doe - Profile",
      ogDescription: "Software engineer, open source enthusiast, and coffee lover. Building tools that make developers' lives better.",
      ogImage: `${MOCK_HOST}/images/avatar-small.png`,
      ogSiteName: "SocialApp",
    }));
  });

  // Page 9: Landing page with large image
  app.get("/landing", (_req, res) => {
    res.send(ogPage({
      title: "Welcome to Our Platform",
      ogTitle: "Welcome to Our Platform",
      ogDescription: "The all-in-one solution for building, deploying, and scaling your applications in the cloud.",
      ogImage: `${MOCK_HOST}/images/photo-large.png`,
      ogSiteName: "CloudPlatform",
    }));
  });

  // Page 10: Completely empty HTML
  app.get("/empty", (_req, res) => {
    res.send(ogPage({ empty: true }));
  });

  return app;
}

let mockServer: Server | null = null;

export async function startMockServer(): Promise<Server> {
  if (mockServer) return mockServer;
  const app = createMockServer();
  return new Promise((resolve) => {
    mockServer = app.listen(MOCK_PORT, () => {
      resolve(mockServer!);
    });
  });
}

export async function stopMockServer(): Promise<void> {
  if (mockServer) {
    return new Promise((resolve) => {
      mockServer!.close(() => {
        mockServer = null;
        resolve();
      });
    });
  }
}
