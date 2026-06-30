/**
 * Renders production PNG store assets from SVG masters.
 * Run: npm run generate:assets (from apps/mobile)
 */
import { existsSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const production = join(root, "assets", "production");

async function main() {
  let sharp;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    console.error("Install sharp first: npm install --save-dev sharp");
    process.exit(1);
  }

  const outputs = [
    {
      svg: join(production, "icon", "icon-master.svg"),
      png: join(production, "icon", "icon-1024.png"),
      width: 1024,
      height: 1024,
    },
    {
      svg: join(production, "icon", "adaptive-foreground-master.svg"),
      png: join(production, "icon", "adaptive-foreground-1024.png"),
      width: 1024,
      height: 1024,
    },
    {
      svg: join(production, "splash", "splash-master.svg"),
      png: join(production, "splash", "splash.png"),
      width: 1284,
      height: 2778,
    },
  ];

  for (const item of outputs) {
    if (!existsSync(item.svg)) {
      console.error(`Missing ${item.svg}`);
      process.exit(1);
    }
    mkdirSync(dirname(item.png), { recursive: true });
    await sharp(item.svg)
      .resize(item.width, item.height)
      .png()
      .toFile(item.png);
    console.log(`Wrote ${item.png}`);
  }

  console.log("Store assets ready for EAS production builds.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
