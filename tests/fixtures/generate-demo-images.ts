import sharp from "sharp";
import fs from "fs";
import path from "path";

const IMAGES_DIR = path.join(__dirname, "images");

interface DemoImage {
  name: string;
  width: number;
  height: number;
  background: { r: number; g: number; b: number; alpha: number };
  label: string;
}

const DEMO_IMAGES: DemoImage[] = [
  { name: "product-hero.png", width: 800, height: 600, background: { r: 30, g: 100, b: 200, alpha: 1 }, label: "Product Hero" },
  { name: "blog-cover.png", width: 1200, height: 630, background: { r: 80, g: 40, b: 120, alpha: 1 }, label: "Blog Cover" },
  { name: "avatar-small.png", width: 100, height: 100, background: { r: 40, g: 160, b: 80, alpha: 1 }, label: "AV" },
  { name: "banner-wide.png", width: 1920, height: 400, background: { r: 220, g: 120, b: 30, alpha: 1 }, label: "Wide Banner" },
  { name: "thumbnail-square.png", width: 300, height: 300, background: { r: 200, g: 40, b: 40, alpha: 1 }, label: "Thumb" },
  { name: "logo-transparent.png", width: 200, height: 200, background: { r: 0, g: 0, b: 0, alpha: 0 }, label: "LOGO" },
  { name: "photo-large.png", width: 2400, height: 1600, background: { r: 60, g: 80, b: 100, alpha: 1 }, label: "Photo Large" },
  { name: "icon-tiny.png", width: 32, height: 32, background: { r: 240, g: 220, b: 40, alpha: 1 }, label: "IC" },
  { name: "corrupted-dimensions.png", width: 1, height: 1, background: { r: 128, g: 128, b: 128, alpha: 1 }, label: "" },
  { name: "og-standard.png", width: 1200, height: 630, background: { r: 20, g: 60, b: 100, alpha: 1 }, label: "OG Standard" },
];

function createSvgLabel(width: number, height: number, label: string): string {
  const fontSize = Math.min(Math.floor(width / (label.length || 1) * 1.2), Math.floor(height * 0.4), 72);
  return `<svg width="${width}" height="${height}">
    <text x="50%" y="55%" text-anchor="middle" dominant-baseline="middle"
      font-family="Arial, sans-serif" font-size="${fontSize}" fill="white" opacity="0.8">
      ${label}
    </text>
  </svg>`;
}

export async function generateDemoImages(): Promise<void> {
  if (!fs.existsSync(IMAGES_DIR)) {
    fs.mkdirSync(IMAGES_DIR, { recursive: true });
  }

  for (const img of DEMO_IMAGES) {
    const filePath = path.join(IMAGES_DIR, img.name);

    let image = sharp({
      create: {
        width: img.width,
        height: img.height,
        channels: 4,
        background: img.background,
      },
    });

    if (img.label) {
      const svgOverlay = Buffer.from(createSvgLabel(img.width, img.height, img.label));
      image = image.composite([{ input: svgOverlay, top: 0, left: 0 }]);
    }

    await image.png().toFile(filePath);
  }
}

export function getDemoImageNames(): string[] {
  return DEMO_IMAGES.map((img) => img.name);
}
