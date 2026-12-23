<?php

/*
 * Batik motifs for the home page's motif picker and the collection's motif filter.
 *
 * Every name and meaning below was checked on 2026-12-22 against the source linked in its
 * entry. Rules for changing this file:
 *  - Don't add a motif without a good source (a palace, museum, ministry or UNESCO page).
 *  - Don't draw a motif under another motif's name.
 *  - Don't use sacred or palace-only elements as decoration: no garuda or its wings (sawat,
 *    lar), no meru mountain, temple or naga (all parts of the restricted semen motifs), no huk
 *    or cemukiran. Prambanan temple itself is an active Hindu worship site, so the site
 *    never draws it.
 *
 * Each motif is drawn once, as SVG shapes on one repeating tile. render_motif_defs() prints
 * them as <pattern>s for the still pictures and swatches, and assets/js/cloth.js reads the
 * same shapes to paint the 3D cloth, so all three always agree.
 */

// Only ever included by a page. Opened on its own it has nothing to show.
if (!defined('SITE_PATH')) {
    http_response_code(404);
    exit;
}

function get_batik_motifs() {
    static $motifs = null;
    if ($motifs !== null) {
        return $motifs;
    }

    $kraton = 'https://www.kratonjogja.id/kagungan-dalem/12-motif-batik-larangan-keraton-yogyakarta/';
    $travel = 'https://www.indonesia.travel/us-en/travel-ideas/culture/batik-jawa/';

    $motifs = [
        'parang' => [
            'name' => 'Parang',
            'terms' => ['parang'],
            'dye' => '#1d3263',
            'deep' => '#0e1a33',
            'summary' => 'Rows of slanting S-shapes that run from corner to corner.',
            'meaning' => 'The Yogyakarta palace gives two readings: a sword, or the waves of the Southern Sea breaking on rock. It was once a palace motif with strict rules about who could wear it. The palace says those rules now apply only inside the palace.',
            'source_name' => 'Kraton Yogyakarta',
            'source_url' => $kraton,
            'tile' => [100, 100],
            'shapes' => motif_parang_shapes(),
        ],
        'kawung' => [
            'name' => 'Kawung',
            'terms' => ['kawung'],
            'dye' => '#6b3b1b',
            'deep' => '#2b170b',
            'summary' => 'Four ovals around one centre point, repeated across the cloth.',
            'meaning' => 'The Yogyakarta palace reads it in three ways: the four directions around a centre, a lotus in bloom, or the fruit of the aren palm, a tree people use in many ways.',
            'source_name' => 'Kraton Yogyakarta',
            'source_url' => $kraton,
            'tile' => [100, 100],
            'shapes' => motif_kawung_shapes(),
        ],
        'truntum' => [
            'name' => 'Truntum',
            'terms' => ['truntum'],
            'dye' => '#7d2419',
            'deep' => '#2f0e09',
            'summary' => 'Small flowers scattered evenly over the cloth.',
            'meaning' => 'Indonesia\'s tourism ministry says the queen of Sunan Pakubuwana III created it in Solo. At Javanese weddings the parents of the bride and groom often wear it.',
            'source_name' => 'Indonesia Travel',
            'source_url' => $travel,
            'tile' => [100, 100],
            'shapes' => motif_truntum_shapes(),
        ],
        'mega-mendung' => [
            'name' => 'Mega Mendung',
            'terms' => ['mega mendung', 'megamendung'],
            'dye' => '#1f5592',
            'deep' => '#0b2240',
            'summary' => 'Clouds drawn in layered rings.',
            'meaning' => 'It comes from Cirebon, on the north coast of West Java, and shows Chinese influence, according to Indonesia\'s tourism ministry.',
            'source_name' => 'Indonesia Travel',
            'source_url' => $travel,
            'tile' => [220, 150],
            'shapes' => motif_mega_mendung_shapes(),
        ],
    ];

    return $motifs;
}

/** A tidy number for SVG path data. */
function motif_n($n) {
    $s = number_format((float)$n, 2, '.', '');
    $s = rtrim(rtrim($s, '0'), '.');
    return $s === '-0' ? '0' : $s;
}

/** A filled circle as path data. */
function motif_dot($cx, $cy, $r) {
    return 'M' . motif_n($cx - $r) . ' ' . motif_n($cy)
        . 'a' . motif_n($r) . ' ' . motif_n($r) . ' 0 1 0 ' . motif_n(2 * $r) . ' 0'
        . 'a' . motif_n($r) . ' ' . motif_n($r) . ' 0 1 0 ' . motif_n(-2 * $r) . ' 0Z';
}

/** An ellipse at (cx, cy) whose long axis points at $deg degrees, as path data. */
function motif_ellipse($cx, $cy, $rx, $ry, $deg) {
    $a = deg2rad($deg);
    $dx = cos($a) * $rx;
    $dy = sin($a) * $rx;
    $arc = ' A' . motif_n($rx) . ' ' . motif_n($ry) . ' ' . motif_n($deg) . ' 1 1 ';
    return 'M' . motif_n($cx - $dx) . ' ' . motif_n($cy - $dy)
        . $arc . motif_n($cx + $dx) . ' ' . motif_n($cy + $dy)
        . $arc . motif_n($cx - $dx) . ' ' . motif_n($cy - $dy) . 'Z';
}

/*
 * Parang: diagonal bands of slanting S-shapes, edged by lines, with a row of small diamonds
 * between the bands. Drawn in band coordinates: u runs along the band, v across it. One band
 * per tile; render_motif_defs() and cloth.js repeat the tile, which fills in the others.
 */
function motif_parang_shapes() {
    $r = sqrt(2) / 2;
    $ox = 50;
    $oy = 50;
    $pt = function ($u, $v) use ($r, $ox, $oy) {
        return motif_n($ox + ($u + $v) * $r) . ' ' . motif_n($oy + (-$u + $v) * $r);
    };
    $L = 100 * $r;          // one S per half of the tile's diagonal
    $h = 24;                // half the band's width
    $shapes = [];

    foreach ([-2, -1, 0, 1] as $k) {
        $u = $k * $L;
        $shapes[] = ['d' => 'M' . $pt($u + 0.15 * $L, -0.78 * $h)
            . 'C' . $pt($u + 0.78 * $L, -1.05 * $h) . ' ' . $pt($u + 0.88 * $L, -0.08 * $h) . ' ' . $pt($u + 0.5 * $L, 0)
            . 'C' . $pt($u + 0.12 * $L, 0.08 * $h) . ' ' . $pt($u + 0.22 * $L, 1.05 * $h) . ' ' . $pt($u + 0.85 * $L, 0.78 * $h),
            'w' => 8];
        list($dx, $dy) = explode(' ', $pt($u, 0));
        $shapes[] = ['d' => motif_dot((float)$dx, (float)$dy, 3.2)];
    }

    foreach ([-1, 1] as $side) {
        $v = $side * ($h + 4);
        $shapes[] = ['d' => 'M' . $pt(-2.2 * $L, $v) . 'L' . $pt(2.2 * $L, $v), 'w' => 2.4];
    }

    $mid = 50 * $r * 2 / 2;  // halfway to the next band
    $step = $L / 5;
    for ($j = -10; $j <= 10; $j++) {
        $u = $j * $step;
        $shapes[] = ['d' => 'M' . $pt($u - 4.6, $mid) . 'L' . $pt($u, $mid - 3.6) . 'L' . $pt($u + 4.6, $mid) . 'L' . $pt($u, $mid + 3.6) . 'Z'];
    }

    return $shapes;
}

/*
 * Kawung: four ovals around one centre point ("four ellipses around one centre", as the
 * palace describes it), on a diagonal lattice so every oval's tips meet two centres.
 * Each oval has a small seed shape left open in the middle.
 */
function motif_kawung_shapes() {
    $shapes = [];
    foreach ([[25, 25, 45], [75, 75, 45], [75, 25, -45], [25, 75, -45]] as $e) {
        $shapes[] = ['d' => motif_ellipse($e[0], $e[1], 31, 14.5, $e[2]) . motif_ellipse($e[0], $e[1], 11, 3, $e[2]), 'evenodd' => true];
    }
    $shapes[] = ['d' => motif_dot(50, 50, 4.5)];
    $shapes[] = ['d' => motif_dot(0, 0, 4.5)];
    return $shapes;
}

/*
 * Truntum: small star-like flowers scattered evenly, large and small ones alternating,
 * with fine dots between them.
 */
function motif_truntum_shapes() {
    $shapes = [];
    foreach ([[25, 25], [75, 75]] as $c) {
        $shapes[] = ['d' => motif_dot($c[0], $c[1], 3)];
        for ($i = 0; $i < 8; $i++) {
            $a = deg2rad($i * 45);
            $r2 = $i % 2 === 0 ? 13 : 10;
            $shapes[] = ['d' => 'M' . motif_n($c[0] + cos($a) * 6) . ' ' . motif_n($c[1] + sin($a) * 6)
                . 'L' . motif_n($c[0] + cos($a) * $r2) . ' ' . motif_n($c[1] + sin($a) * $r2), 'w' => 3.2];
            $b = deg2rad($i * 45 + 22.5);
            $shapes[] = ['d' => motif_dot($c[0] + cos($b) * 17, $c[1] + sin($b) * 17, 1.5)];
        }
    }
    foreach ([[75, 25], [25, 75]] as $c) {
        $shapes[] = ['d' => motif_dot($c[0], $c[1], 2.2)];
        for ($i = 0; $i < 4; $i++) {
            $a = deg2rad($i * 90 + 45);
            $shapes[] = ['d' => 'M' . motif_n($c[0] + cos($a) * 4.5) . ' ' . motif_n($c[1] + sin($a) * 4.5)
                . 'L' . motif_n($c[0] + cos($a) * 8.5) . ' ' . motif_n($c[1] + sin($a) * 8.5), 'w' => 2.6];
        }
    }
    foreach ([[50, 50], [0, 0], [50, 0], [0, 50]] as $c) {
        $shapes[] = ['d' => motif_dot($c[0], $c[1], 1.4)];
    }
    return $shapes;
}

/*
 * Mega Mendung: a cloud with curled ends, repeated in nested rings that shrink toward its
 * base, laid out in staggered rows.
 */
function motif_mega_mendung_shapes() {
    $cloud = [
        [-70, 20],
        [-96, 20], [-96, -12], [-72, -10],
        [-70, -36], [-40, -42], [-30, -22],
        [-24, -52], [16, -54], [20, -26],
        [32, -46], [68, -38], [64, -12],
        [94, -12], [94, 20], [70, 20],
        [50, 40], [22, 26], [0, 31],
        [-22, 36], [-56, 42], [-70, 20],
    ];
    $shapes = [];
    foreach ([[110, 50], [0, 125]] as $c) {
        foreach ([1, 0.8, 0.6, 0.4, 0.2] as $k) {
            $p = function ($i) use ($cloud, $c, $k) {
                // Shrink toward a point just above the cloud's base, so the rings settle low.
                return motif_n($c[0] + $cloud[$i][0] * $k) . ' ' . motif_n($c[1] + 12 + ($cloud[$i][1] - 12) * $k);
            };
            $d = 'M' . $p(0);
            for ($i = 1; $i + 2 < count($cloud); $i += 3) {
                $d .= 'C' . $p($i) . ' ' . $p($i + 1) . ' ' . $p($i + 2);
            }
            $shapes[] = ['d' => $d . 'Z', 'w' => $k > 0.3 ? 3.2 : 2.6];
        }
        // The curl at each end of the outer cloud.
        $shapes[] = ['d' => 'M' . motif_n($c[0] - 82) . ' ' . motif_n($c[1] + 4) . 'c-6 -8 4 -14 9 -8c4 5 -2 10 -6 7', 'w' => 2.6];
        $shapes[] = ['d' => 'M' . motif_n($c[0] + 80) . ' ' . motif_n($c[1] + 4) . 'c6 -8 -4 -14 -9 -8c-4 5 2 10 6 7', 'w' => 2.6];
    }
    return $shapes;
}

/**
 * Print the motifs as SVG <defs>: one shape group per motif (#mg-<slug>), plus three
 * repeating patterns: #mp-<slug>-wax (wax-coloured lines, for the still cloth),
 * #mp-<slug>-cloth (cotton-coloured lines, for swatches on a dye ground) and
 * #mp-<slug>-mask (black lines, so a mask can keep the dye out of the pattern).
 * $scale is CSS pixels per tile unit.
 */
function render_motif_defs($scale = 0.6) {
    $out = '<svg class="motif-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>';
    foreach (get_batik_motifs() as $slug => $m) {
        $out .= '<g id="mg-' . escape($slug) . '" data-tile="' . (int)$m['tile'][0] . ' ' . (int)$m['tile'][1] . '">';
        foreach ($m['shapes'] as $s) {
            if (isset($s['w'])) {
                $out .= '<path d="' . escape($s['d']) . '" fill="none" stroke="currentColor" stroke-width="' . motif_n($s['w']) . '" stroke-linecap="round" stroke-linejoin="round"/>';
            } else {
                $out .= '<path d="' . escape($s['d']) . '" fill="currentColor"' . (!empty($s['evenodd']) ? ' fill-rule="evenodd"' : '') . '/>';
            }
        }
        $out .= '</g>';
        list($w, $h) = $m['tile'];
        foreach (['wax' => 'var(--wax)', 'cloth' => 'var(--cotton)', 'mask' => '#000'] as $variant => $color) {
            $out .= '<pattern id="mp-' . escape($slug) . '-' . $variant . '" patternUnits="userSpaceOnUse" width="' . $w . '" height="' . $h . '" patternTransform="scale(' . motif_n($scale) . ')">'
                . '<g style="color: ' . $color . '">';
            foreach ([-1, 0, 1] as $ix) {
                foreach ([-1, 0, 1] as $iy) {
                    $out .= '<use href="#mg-' . escape($slug) . '" x="' . ($ix * $w) . '" y="' . ($iy * $h) . '"/>';
                }
            }
            $out .= '</g></pattern>';
        }
    }
    return $out . '</defs></svg>';
}

/**
 * How many products mention each motif in their name or description. With no database
 * (preview mode) it counts the sample products instead.
 */
function count_products_by_motif($db, $sample_products = []) {
    $counts = [];
    foreach (get_batik_motifs() as $slug => $m) {
        $counts[$slug] = 0;
        if ($db === null) {
            foreach ($sample_products as $p) {
                $text = mb_strtolower($p['name'] . ' ' . ($p['description'] ?? ''), 'UTF-8');
                foreach ($m['terms'] as $term) {
                    if (mb_strpos($text, $term) !== false) {
                        $counts[$slug]++;
                        break;
                    }
                }
            }
            continue;
        }
        list($sql, $params) = motif_where_clause($slug);
        $stmt = $db->prepare('SELECT COUNT(*) FROM products p WHERE ' . $sql);
        $stmt->execute($params);
        $counts[$slug] = (int)$stmt->fetchColumn();
    }
    return $counts;
}

/**
 * The first motif whose terms appear in a text (a product's name and description), or null.
 */
function motif_in_text($text) {
    $text = mb_strtolower($text, 'UTF-8');
    foreach (get_batik_motifs() as $slug => $m) {
        foreach ($m['terms'] as $term) {
            if (mb_strpos($text, $term) !== false) {
                return $slug;
            }
        }
    }
    return null;
}

/**
 * SQL condition (and its parameters) for products that mention a motif in their name or
 * description. Only known motif slugs get here; callers check with get_batik_motifs().
 */
function motif_where_clause($slug) {
    $motifs = get_batik_motifs();
    $parts = [];
    $params = [];
    foreach ($motifs[$slug]['terms'] as $term) {
        $parts[] = '(p.name LIKE ? OR p.description LIKE ?)';
        $params[] = '%' . $term . '%';
        $params[] = '%' . $term . '%';
    }
    return ['(' . implode(' OR ', $parts) . ')', $params];
}

/**
 * The motif shapes as JSON for assets/js/cloth.js, which paints them onto the 3D cloth.
 * Print it inside <script type="application/json">; JSON_HEX_TAG keeps "</script>" out.
 */
function motif_cloth_json() {
    $out = [];
    foreach (get_batik_motifs() as $slug => $m) {
        $out[$slug] = [
            'name' => $m['name'],
            'dye' => $m['dye'],
            'deep' => $m['deep'],
            'tile' => $m['tile'],
            'shapes' => $m['shapes'],
        ];
    }
    return json_encode($out, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_SLASHES);
}
