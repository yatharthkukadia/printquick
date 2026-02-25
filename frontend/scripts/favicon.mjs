import fs from "fs";
import path from "path";
import sharp from "sharp";
import toIco from "to-ico";

const root = process.cwd();
const svgPath = path.join(root, "public", "favicon.svg");
const outPath = path.join(root, "public", "favicon.ico");

const svg = fs.readFileSync(svgPath);

// Generate PNG buffers at multiple sizes
const sizes = [16, 32, 48, 64];
const pngs = await Promise.all(
  sizes.map((s) =>
    sharp(svg, { density: 300 })
      .resize(s, s)
      .png()
      .toBuffer()
  )
);

const ico = await toIco(pngs);
fs.writeFileSync(outPath, ico);
console.log(`Wrote ${outPath} with sizes: ${sizes.join(", ")}`);