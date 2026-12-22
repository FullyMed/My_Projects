<?php
/**
 * Builds the favicon PNGs and favicon.ico from favicon.svg. Command line only; the site never runs it.
 *
 * The repo has no image library (no GD, no Imagick), so headless Edge draws the SVG at each size
 * on a canvas and this script turns the result into files. Run from the project folder:
 *
 *   1. php assets/favicon/favicon-build.php
 *      Writes a small page to your temp folder and prints the Edge command for step 2.
 *   2. Run the printed msedge command. It saves Edge's output to a second temp file.
 *   3. php assets/favicon/favicon-build.php <that output file>
 *      Writes favicon-16x16.png, favicon-32x32.png, apple-touch-icon.png (180),
 *      android-chrome-192x192.png, android-chrome-512x512.png and favicon.ico (16, 32, 48),
 *      and copies favicon.ico to the project root.
 *
 * Change favicon.svg (and safari-pinned-tab.svg, the same shapes in black) first, then run all three steps.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

$dir = __DIR__;
$root = dirname($dir, 2);
$sizes = [16, 32, 48, 180, 192, 512];

if ($argc < 2) {
    $svg = file_get_contents($dir . '/favicon.svg');
    if ($svg === false) {
        fwrite(STDERR, "Can't read favicon.svg.\n");
        exit(1);
    }
    $data_url = 'data:image/svg+xml;base64,' . base64_encode($svg);
    $sizes_js = json_encode($sizes);
    $page = <<<HTML
<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>favicon render</title></head>
<body>
<img id="src" alt="" src="{$data_url}">
<script>
  // Draw the vector at each size (not a downscale of one big picture), so small sizes stay sharp.
  const img = document.getElementById('src');
  img.onload = () => {
    for (const size of {$sizes_js}) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.getContext('2d').drawImage(img, 0, 0, size, size);
      const out = document.createElement('pre');
      out.id = 'png-' + size;
      out.textContent = canvas.toDataURL('image/png');
      document.body.appendChild(out);
    }
  };
</script>
</body></html>
HTML;
    $render = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'prambanan-favicon-render.html';
    $output = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'prambanan-favicon-output.html';
    file_put_contents($render, $page);
    echo "Wrote {$render}\n\nNow run:\n\n";
    echo "  msedge --headless=new --disable-gpu --virtual-time-budget=5000 --dump-dom \"{$render}\" > \"{$output}\"\n\n";
    echo "Then:\n\n  php assets/favicon/favicon-build.php \"{$output}\"\n";
    exit(0);
}

$html = file_get_contents($argv[1]);
if ($html === false) {
    fwrite(STDERR, "Can't read {$argv[1]}.\n");
    exit(1);
}

$png = [];
foreach ($sizes as $size) {
    if (!preg_match('/id="png-' . $size . '">data:image\/png;base64,([A-Za-z0-9+\/=]+)</', $html, $m)) {
        fwrite(STDERR, "No {$size}px picture in {$argv[1]}. Did Edge finish? Try a longer --virtual-time-budget.\n");
        exit(1);
    }
    $png[$size] = base64_decode($m[1]);
}

$files = [
    'favicon-16x16.png' => 16,
    'favicon-32x32.png' => 32,
    'apple-touch-icon.png' => 180,
    'android-chrome-192x192.png' => 192,
    'android-chrome-512x512.png' => 512,
];
foreach ($files as $name => $size) {
    file_put_contents($dir . '/' . $name, $png[$size]);
    echo "Wrote assets/favicon/{$name}\n";
}

// favicon.ico holding PNG images (every browser and Windows since Vista reads these).
$ico_sizes = [16, 32, 48];
$ico = pack('vvv', 0, 1, count($ico_sizes));
$offset = 6 + 16 * count($ico_sizes);
$body = '';
foreach ($ico_sizes as $size) {
    $data = $png[$size];
    $ico .= pack('CCCCvvVV', $size, $size, 0, 0, 1, 32, strlen($data), $offset);
    $offset += strlen($data);
    $body .= $data;
}
file_put_contents($dir . '/favicon.ico', $ico . $body);
copy($dir . '/favicon.ico', $root . '/favicon.ico');
echo "Wrote assets/favicon/favicon.ico and its copy in the project root\n";
