import satori from "satori";
import sharp from "sharp";
import fs from "fs";
import path from "path";
import type { TemplateLayout, PageMetadata, LayoutElement } from "../types";

let fontData: ArrayBuffer | null = null;

async function getFont(): Promise<ArrayBuffer> {
  if (fontData) return fontData;

  const fontPaths = [
    path.join(__dirname, "..", "..", "fonts", "Inter-Regular.ttf"),
    "C:\\Windows\\Fonts\\arial.ttf",
    "C:\\Windows\\Fonts\\segoeui.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/System/Library/Fonts/Helvetica.ttc",
  ];

  for (const fontPath of fontPaths) {
    try {
      if (fs.existsSync(fontPath)) {
        const buf = fs.readFileSync(fontPath);
        const arr = new Uint8Array(buf);
        fontData = arr.buffer.slice(arr.byteOffset, arr.byteOffset + arr.byteLength);
        return fontData;
      }
    } catch {
      continue;
    }
  }

  throw new Error("No suitable font found. Place Inter-Regular.ttf in fonts/ directory.");
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars - 3) + "...";
}

function resolveField(metadata: PageMetadata, element: LayoutElement): string {
  if (element.value) return element.value;
  if (!element.field) return "";

  const value = metadata[element.field];
  if (value) return value;

  if (element.field === "og:title") return metadata.title || metadata["og:title"] || "Untitled";
  if (element.field === "og:description") return metadata.description || "";
  return "";
}

function imagePlaceholderLabel(src: string): string {
  try {
    const url = new URL(src);
    return url.pathname.split("/").pop() || "image";
  } catch {
    return "image";
  }
}

export async function renderOgImage(
  layout: TemplateLayout,
  metadata: PageMetadata
): Promise<Buffer> {
  const font = await getFont();

  const children: any[] = [];

  for (const element of layout.elements) {
    if (element.type === "text") {
      const rawText = resolveField(metadata, element);
      if (!rawText) continue;

      const maxChars = element.maxWidth
        ? Math.floor(element.maxWidth / ((element.fontSize || 24) * 0.5))
        : 200;
      const text = truncateText(rawText, maxChars * (element.maxLines || 1));

      const style: Record<string, any> = {
        position: "absolute",
        left: element.x,
        top: element.y,
        fontSize: element.fontSize || 24,
        color: element.color || "#ffffff",
        overflow: "hidden",
        fontFamily: "SystemFont",
        display: "flex",
      };
      if (element.maxWidth) style.maxWidth = element.maxWidth;

      children.push({
        type: "div",
        props: { children: String(text), style },
      });
    } else if (element.type === "image") {
      const src = resolveField(metadata, element);
      if (!src) continue;

      const w = element.width || 48;
      const h = element.height || 48;
      const label = truncateText(imagePlaceholderLabel(src), 20);

      children.push({
        type: "div",
        props: {
          children: String(label),
          style: {
            position: "absolute" as const,
            left: element.x,
            top: element.y,
            width: w,
            height: h,
            background: "#2a2a3e",
            display: "flex" as const,
            color: "#666688",
            fontSize: 16,
            fontFamily: "SystemFont",
          },
        },
      });
    }
  }

  if (children.length === 0) {
    children.push({
      type: "div",
      props: {
        children: "No metadata available",
        style: {
          color: "#666666",
          fontSize: 24,
          fontFamily: "SystemFont",
          display: "flex" as const,
        },
      },
    });
  }

  const root = {
    type: "div",
    props: {
      children: children,
      style: {
        width: layout.width,
        height: layout.height,
        background: layout.background,
        display: "flex" as const,
        position: "relative" as const,
        fontFamily: "SystemFont",
      },
    },
  };

  const svg = await satori(root as any, {
    width: layout.width,
    height: layout.height,
    fonts: [
      {
        name: "SystemFont",
        data: font,
        weight: 400,
        style: "normal" as const,
      },
    ],
  });

  const png = await sharp(Buffer.from(svg))
    .resize(layout.width, layout.height)
    .png()
    .toBuffer();

  return png;
}
