// Makes the small cover pictures the site shows (Assets/Images/Covers/*.webp)
// from the originals in Assets/Images. Run it after adding a game:
//
//   node tools/make-covers.mjs          only covers that are missing or out of date
//   node tools/make-covers.mjs --all    every cover again
//
// Needs ffmpeg. A game's cover in Games.js is "Assets/Images/Covers/<Name>.webp",
// and its original is Assets/Images/<Name>.jpg (or .png, .webp, .avif, .jpeg).
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const images = path.join(import.meta.dirname, "../Assets/Images");
const covers = path.join(images, "Covers");
const list = fs.readFileSync(path.join(import.meta.dirname, "../Assets/JS/Games.js"), "utf8");
const names = [...new Set([...list.matchAll(/image: "Assets\/Images\/Covers\/(.+)\.webp"/g)].map(m => m[1]))];
const originals = new Map(fs.readdirSync(images).map(file => [path.parse(file).name, path.join(images, file)]));
const all = process.argv.includes("--all");
const run = promisify(execFile);

fs.mkdirSync(covers, { recursive: true });
const missing = names.filter(name => !originals.has(name));
const todo = names.filter(name => {
  const cover = path.join(covers, `${name}.webp`);
  if (missing.includes(name)) return false;
  return all || !fs.existsSync(cover) || fs.statSync(cover).mtimeMs < fs.statSync(originals.get(name)).mtimeMs;
});

// 640px on the longest side: sharp at twice the size a card shows it
const fit = "scale='min(640,iw)':'min(640,ih)':force_original_aspect_ratio=decrease:flags=lanczos";
let next = 0;
await Promise.all(Array.from({ length: Math.max(1, Math.floor(os.availableParallelism() / 2)) }, async () => {
  while (next < todo.length) {
    const name = todo[next++];
    await run("ffmpeg", ["-y", "-v", "error", "-i", originals.get(name), "-frames:v", "1", "-vf", fit,
      "-c:v", "libwebp", "-quality", "80", "-compression_level", "6", path.join(covers, `${name}.webp`)]);
  }
}));

const size = files => (files.reduce((sum, file) => sum + fs.statSync(file).size, 0) / 1e6).toFixed(1);
const made = names.filter(name => !missing.includes(name));
console.log(`${todo.length} covers made. ${made.length} covers: ${size(made.map(n => path.join(covers, `${n}.webp`)))} MB (originals ${size(made.map(n => originals.get(n)))} MB)`);
if (missing.length) {
  console.error(`No original in Assets/Images for: ${missing.join(", ")}`);
  process.exit(1);
}
