// Rasterise B-roll SVGs with the project's bundled fonts (content/fonts), so renders look the same everywhere.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { run } from "./ffmpeg";

async function fontEnv(fontsDir: string, cacheDir: string) {
  await fsp.mkdir(cacheDir, { recursive: true });
  const conf = path.join(cacheDir, "fonts.conf");
  await fsp.writeFile(
    conf,
    `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><include ignore_missing="yes">/etc/fonts/fonts.conf</include><dir>${fontsDir}</dir><cachedir>${path.join(cacheDir, "fc")}</cachedir></fontconfig>`,
  );
  return { FONTCONFIG_FILE: conf };
}

/** SVG -> 1080x1920 PNG, skipped when the PNG is newer than the SVG. */
export async function svgToPng(svg: string, png: string, fontsDir: string, cacheDir: string) {
  if (fs.existsSync(png) && fs.statSync(png).mtimeMs > fs.statSync(svg).mtimeMs) return png;
  await fsp.mkdir(path.dirname(png), { recursive: true });
  await run("rsvg-convert", ["-w", "1080", "-h", "1920", svg, "-o", png], await fontEnv(fontsDir, cacheDir));
  return png;
}
