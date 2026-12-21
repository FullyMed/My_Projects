/**
 * Regenerates JourneySet's raster icons from vector sources.
 *
 *   npm run icons            # favicons + Open Graph image
 *   npm run icons -- og      # only public/og-image.png
 *   npm run icons -- favicons
 *
 * Favicons: rasterised from public/favicon.svg (the source of truth) into
 *   favicon.ico (16/32/48), apple-touch-icon.png (180), icon-192.png, icon-512.png.
 * OG image: public/og-image.png (1200×630), drawn from the SVG below. It's the
 *   card shown when a JourneySet link is shared (Slack, iMessage, X, Discord…),
 *   referenced by the og:image / twitter:image tags in index.html.
 *
 * Text uses system sans-serif fonts (librsvg can't load Google Fonts), so the
 * OG image renders slightly differently per OS. Re-check it visually after
 * regenerating.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = (f) => path.join(root, 'public', f);

async function favicons() {
  const svg = await readFile(pub('favicon.svg'));
  const png = (size) => sharp(svg, { density: 72 * (size / 32) * 2 }).resize(size, size).png().toBuffer();

  await writeFile(pub('apple-touch-icon.png'), await png(180));
  await writeFile(pub('icon-192.png'), await png(192));
  await writeFile(pub('icon-512.png'), await png(512));
  await writeFile(pub('favicon.ico'), await pngToIco(await Promise.all([png(16), png(32), png(48)])));
  console.log('✓ favicons: favicon.ico, apple-touch-icon.png, icon-192.png, icon-512.png');
}

// The landing page's hero in Gold (the `--land-*` values in src/index.css), as a
// flat drawing. The numbers of beads are the ones in src/three/weekScene.ts.
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const BEADS = [30, 25, 12, 31, 21, 9, 14];
const FONT = 'font-family="Segoe UI Black, Segoe UI, Helvetica Neue, Arial, sans-serif" font-weight="900"';

const pane = (day, i) => {
  const [w, h, r] = [84, 316, 9.2];
  const [x, y] = [540 + i * 91, 262];
  const today = i === 0;
  const beads = Array.from({ length: BEADS[i] }, (_, n) => {
    // Rows of four and three, like beads settling in a narrow glass.
    const row = Math.floor(n / 7) * 2 + (n % 7 > 3 ? 1 : 0);
    const place = n % 7 > 3 ? n % 7 - 3.5 : n % 7;
    const [cx, cy] = [x + 6 + r + place * 2 * (r - 0.2), y + h - 6 - r - row * r * 1.76];
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${today ? 'goal' : 'task'})"/>`;
  }).join('');
  return `
  <path d="M${x} ${y + h}h${w}l-64 52h-${w + 18}z" fill="#fffadc" fill-opacity="${today ? 0.75 : 0.3}"/>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#fffadc" fill-opacity="${today ? 0.92 : 0.34}" stroke="#fffadc" stroke-opacity="0.8" stroke-width="2"/>
  <text x="${x + w / 2}" y="${y + 40}" text-anchor="middle" ${FONT} font-size="23" fill="#291a05">${day}</text>
  ${beads}`;
};

const ogSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="goal" cx="0.36" cy="0.3" r="0.75">
      <stop offset="0" stop-color="#8a5a32"/>
      <stop offset="1" stop-color="#3a1c05"/>
    </radialGradient>
    <radialGradient id="task" cx="0.36" cy="0.3" r="0.75">
      <stop offset="0" stop-color="#eebb4a"/>
      <stop offset="1" stop-color="#bd7f04"/>
    </radialGradient>
  </defs>

  <rect width="1200" height="630" fill="#ffcd29"/>
  <circle cx="905" cy="372" r="196" fill="#fff4be"/>

  <!-- Logo: the lucide compass from the page's nav -->
  <g transform="translate(64,54) scale(1.9)" fill="none" stroke="#291a05" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="10"/>
    <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>
  </g>
  <text x="124" y="88" ${FONT} font-size="34" fill="#291a05" letter-spacing="-1">JourneySet</text>

  <text x="58" y="212" ${FONT} font-size="118" fill="#291a05" letter-spacing="-6">See your whole week</text>

  <g font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="32" font-weight="600" fill="#291a05">
    <text x="64" y="322">Plan your tasks, count</text>
    <text x="64" y="366">towards your goals and</text>
    <text x="64" y="410">keep your events in one</text>
    <text x="64" y="454">free planner.</text>
    <text x="64" y="566" font-size="25">journeyset.vercel.app</text>
  </g>
  ${DAYS.map(pane).join('')}
</svg>`;

async function ogImage() {
  await sharp(Buffer.from(ogSvg)).png({ compressionLevel: 9 }).toFile(pub('og-image.png'));
  console.log('✓ og-image.png (1200×630)');
}

const which = process.argv[2] ?? 'all';
if (which === 'all' || which === 'favicons') await favicons();
if (which === 'all' || which === 'og') await ogImage();
