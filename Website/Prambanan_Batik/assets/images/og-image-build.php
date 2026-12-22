<?php
/**
 * Builds og-image-source.html (the 1200x630 social preview) from the site's own motif
 * shapes in motifs.php, so the card always shows the same, checked Parang as the site.
 *
 * Run from the project folder, then render the PNG with headless Edge:
 *   php assets/images/og-image-build.php
 *   cd assets/images
 *   msedge --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=1200,630 --virtual-time-budget=8000 --screenshot=og-image.png og-image-source.html
 *
 * The card makes no claim about who makes the batik or how; it uses the home page's headline.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/../../config.php';
require __DIR__ . '/../../functions.php';
require __DIR__ . '/../../motifs.php';

$motif = get_batik_motifs()['parang'];
$defs = render_motif_defs(1.15);

$html = <<<HTML
<!DOCTYPE html>
<!-- Source for assets/images/og-image.png (1200x630 social-preview image). Built by og-image-build.php
     from motifs.php; edit that file, not this one. Then render the PNG (from assets/images):
     msedge --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=1200,630 --virtual-time-budget=8000 --screenshot=og-image.png og-image-source.html -->
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
  @font-face {
    font-family: 'Bricolage Grotesque';
    font-weight: 200 800;
    font-display: block;
    src: url('../fonts/bricolage-grotesque-latin.woff2') format('woff2');
  }
  :root { --cotton: #efece4; --wax: #d9a441; --ink: #141414; --ink-soft: #4f4b44; --dye: {$motif['dye']}; }
  html, body { margin: 0; padding: 0; }
  body { width: 1200px; height: 630px; overflow: hidden; background: var(--cotton); font-family: 'Bricolage Grotesque', sans-serif; color: var(--ink); }
  .cloth { position: absolute; top: 0; right: 0; width: 470px; height: 630px; display: block; }
  .content { position: absolute; left: 80px; top: 0; bottom: 0; width: 600px; display: flex; flex-direction: column; justify-content: center; }
  .brand { display: flex; align-items: center; gap: 14px; margin-bottom: 44px; font-size: 30px; font-weight: 700; letter-spacing: -0.02em; }
  .brand svg { width: 44px; height: 44px; display: block; }
  h1 { font-size: 104px; font-weight: 700; line-height: 0.94; letter-spacing: -0.04em; margin: 0 0 34px; }
  h1 span { color: var(--dye); }
  p { font-size: 28px; line-height: 1.4; margin: 0; color: var(--ink-soft); max-width: 30ch; }
</style>
</head>
<body>
{$defs}
<svg class="cloth" viewBox="0 0 470 630" aria-hidden="true">
  <rect width="470" height="630" fill="var(--dye)"/>
  <rect width="470" height="630" fill="url(#mp-parang-cloth)"/>
</svg>
<div class="content">
  <div class="brand">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" fill="#141414"/>
      <g fill="#d9a441">
        <ellipse cx="50" cy="35.2" rx="15" ry="23"/>
        <ellipse cx="50" cy="35.2" rx="15" ry="23" transform="rotate(90 50 50)"/>
        <ellipse cx="50" cy="35.2" rx="15" ry="23" transform="rotate(180 50 50)"/>
        <ellipse cx="50" cy="35.2" rx="15" ry="23" transform="rotate(270 50 50)"/>
      </g>
      <circle cx="50" cy="50" r="11" fill="#ffd27a"/>
    </svg>
    Prambanan Batik
  </div>
  <h1>One line<br>of wax,<br><span>then dye.</span></h1>
  <p>Batik cloth, clothing and pieces for the home, with what each motif means.</p>
</div>
</body>
</html>

HTML;

file_put_contents(__DIR__ . '/og-image-source.html', $html);
echo "Wrote og-image-source.html\n";
