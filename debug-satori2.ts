import satori from "satori";
import sharp from "sharp";
import fs from "fs";

async function main() {
  const buf = fs.readFileSync("C:\\Windows\\Fonts\\arial.ttf");
  const fontData = new Uint8Array(buf).buffer;

  const root = {
    type: "div",
    props: {
      children: [
        { type: "div", props: { children: "Wireless Headphones", style: { position: "absolute", left: 60, top: 80, fontSize: 48, color: "#ffffff", maxWidth: 1080, overflow: "hidden", fontFamily: "SystemFont", display: "flex" } } },
        { type: "div", props: { children: "Description text here.", style: { position: "absolute", left: 60, top: 200, fontSize: 24, color: "#cccccc", maxWidth: 1080, overflow: "hidden", fontFamily: "SystemFont", display: "flex" } } },
        { type: "div", props: { children: "product-hero.png", style: { position: "absolute", left: 800, top: 80, width: 340, height: 200, background: "#2a2a3e", display: "flex", color: "#666688", fontSize: 16, fontFamily: "SystemFont" } } },
        { type: "div", props: { children: "ShopXYZ", style: { position: "absolute", left: 60, top: 520, fontSize: 20, color: "#888888", overflow: "hidden", fontFamily: "SystemFont", display: "flex" } } },
      ],
      style: { width: 1200, height: 630, background: "#1a1a2e", display: "flex", position: "relative", fontFamily: "SystemFont" },
    },
  };

  console.log("Calling satori...");
  const svg = await satori(root as any, {
    width: 1200,
    height: 630,
    fonts: [{ name: "SystemFont", data: fontData, weight: 400, style: "normal" as const }],
  });
  console.log("SVG length:", svg.length);
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  console.log("PNG size:", png.length);
}

main().catch(console.error);
