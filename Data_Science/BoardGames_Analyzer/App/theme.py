import html
import json
import math
from pathlib import Path

import streamlit as st

FAVICON = str(Path(__file__).parent / "static" / "icon.png")

# ─────────────────────────────────────────────────────────────────────────────
# The app's look: "the score track", the numbered path around a game board.
#
# Colours live in _TOKENS, once per theme. _CSS uses only those variables, so both
# themes share every rule. Streamlit colours its own widgets from the visitor's OS
# setting, not from this app's switch, so _CSS also pins everything Streamlit would
# colour itself. Check a new widget in both themes with the OS in both modes.
#
# Layout breakpoints: phone up to 640 px, tablet up to 1024 px, desktop above.
# ─────────────────────────────────────────────────────────────────────────────

_TOKENS = {
    "Light": """
        --page: #eceef1;      --surface: #ffffff;   --sunken: #e2e5ea;
        --ink: #1f1720;       --ink-2: #554a57;     --line: #cfd3da;   --field-line: #857b88;
        --accent: #8a1c45;    --accent-hover: #6f1437;  --on-accent: #ffffff;
        --link: #8a1c45;      --tint: #f6e9ee;
        --warn-bg: #fdf0cc;   --warn-line: #d9a520; --warn-ink: #5f4300;
        --error-bg: #fbe3de;  --error-line: #d9786a; --error-ink: #7c1d10;
        --info-bg: #e3edf8;   --info-line: #8db3dc; --info-ink: #1b456f;
        --shadow: 0 1px 2px rgba(58,20,38,.06), 0 6px 18px rgba(58,20,38,.06);
        color-scheme: light;
    """,
    "Dark": """
        --page: #181318;      --surface: #241c23;   --sunken: #332831;
        --ink: #f6f0f4;       --ink-2: #c6b9c2;     --line: #43373f;   --field-line: #8d7d88;
        --accent: #f5b82e;    --accent-hover: #ffca52;  --on-accent: #2a1b00;
        --link: #f7c65a;      --tint: #3a2a24;
        --warn-bg: #3a2d10;   --warn-line: #8a6a1c; --warn-ink: #fbe0a0;
        --error-bg: #41201b;  --error-line: #a04a3c; --error-ink: #ffcfc6;
        --info-bg: #1d2d3e;   --info-line: #3e668f; --info-ink: #c9e0f8;
        --shadow: 0 1px 2px rgba(0,0,0,.3), 0 6px 18px rgba(0,0,0,.22);
        color-scheme: dark;
    """,
}

_CSS = """
<style>
:root {
    __TOKENS__
    /* The board and the sidebar keep the same burgundy in both themes */
    --board: #4a1029;  --board-square: #6e2645;  --board-mark: #8c3a5c;
    --on-board: #fcf4f7;  --on-board-2: #e6c9d4;  --marker: #f5b82e;
    /* The five pieces, in rank order. Each has its own number colour (all 4.5:1 or more) */
    --p1: #c8371f; --p1n: #ffffff;   --p2: #2b6cb0; --p2n: #ffffff;   --p3: #f5b82e; --p3n: #2a1b00;
    --p4: #27784c; --p4n: #ffffff;   --p5: #f4efe9; --p5n: #1f1720;
    --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
    --font: "Rubik", "Source Sans", system-ui, sans-serif;
}

/* ── Page ── */
html, body, [data-testid="stAppViewContainer"] { overflow-x: hidden !important; max-width: 100vw !important; }
.stApp { background: var(--page); color: var(--ink); }
.stApp, .stApp button, .stApp input, .stApp p, .stApp label { font-family: var(--font); }
.block-container { padding: 3.5rem 2rem 4rem !important; max-width: 1160px !important; margin: 0 auto !important; }
::selection { background: var(--marker); color: #2a1b00; }
input { caret-color: var(--accent); }
[data-testid="stDataFrame"], .num, .track-label { font-variant-numeric: tabular-nums; }
[data-testid="stDataFrame"] { max-width: 100% !important; }
[data-testid="stHeader"] { background: var(--page) !important; }
[data-testid="stHeader"] button, [data-testid="stHeader"] button span { color: var(--ink-2) !important; }
[data-testid="stHeader"] button svg { fill: var(--ink-2) !important; }
[data-testid="stDecoration"] { display: none; }

/* ── Type ── */
.main-title {
    font-size: clamp(2rem, 1.2rem + 2.6vw, 3.25rem); font-weight: 750; line-height: 1.05;
    letter-spacing: -0.03em; color: var(--ink); text-wrap: balance; margin-bottom: .75rem;
}
.subtitle { font-size: clamp(1rem, .95rem + .3vw, 1.2rem); line-height: 1.5; color: var(--ink-2); max-width: 60ch; text-wrap: pretty; }
.section-title {
    font-size: clamp(1.25rem, 1.1rem + .6vw, 1.6rem); font-weight: 650; line-height: 1.2;
    letter-spacing: -0.015em; color: var(--ink); text-wrap: balance; margin: 2.5rem 0 .5rem;
}
/* Streamlit pulls the next element 16px up over every text block */
[data-testid="stMain"] [data-testid="stMarkdownContainer"], .st-key-side_nav [data-testid="stMarkdownContainer"] { margin-bottom: 0 !important; }
.lead { color: var(--ink-2); line-height: 1.55; max-width: 68ch; text-wrap: pretty; }
[data-testid="stMainBlockContainer"] [data-testid="stMarkdownContainer"] :is(p, li) { color: var(--ink); }
[data-testid="stMarkdownContainer"] a { color: var(--link) !important; text-decoration: underline; text-underline-offset: .18em; text-decoration-thickness: 1px; }
[data-testid="stCaptionContainer"] { opacity: 1 !important; }  /* Streamlit draws captions at 60% opacity */
[data-testid="stCaptionContainer"] :is(p, span) { color: var(--ink-2) !important; }
[data-testid="stSpinner"] { background: transparent !important; }
[data-testid="stSpinner"] :is(p, div) { color: var(--ink) !important; }

/* ── Panels: the search box and the chart filters ── */
[class*="st-key-panel_"] {
    margin-top: 1rem;
    background: var(--surface); border: 1px solid var(--line); border-radius: 14px;
    padding: 1.5rem; box-shadow: var(--shadow);
}

/* ── Text boxes and dropdowns ──
   16px text stops iOS from zooming in. Streamlit fixes the box around a text input at
   40px and hides the rest, so the box has to grow with the 44px input. */
[data-testid="stTextInput"] input, [data-testid="stSelectbox"] input { font-size: 16px !important; min-height: 44px !important; }
[data-testid="stTextInputRootElement"], [data-testid="stSelectbox"] [role="group"] {
    height: auto !important; min-height: 44px !important; border-radius: 8px !important;
    background-color: var(--surface) !important; border: 1px solid var(--field-line) !important;
    transition: border-color 150ms ease;
}
[class*="st-key-panel_"] :is([data-testid="stTextInputRootElement"], [data-testid="stSelectbox"] [role="group"]) { background-color: var(--surface) !important; }
.stApp input { color: var(--ink) !important; }
.stApp input::placeholder { color: var(--ink-2) !important; opacity: 1 !important; }
[data-testid="InputInstructions"] { opacity: 1 !important; color: var(--ink-2) !important; }
[data-testid="stSelectbox"] [role="group"] button svg { color: var(--ink-2) !important; }
[data-testid="stTextInput"]:has(input:disabled) { opacity: .55; }
input:disabled { cursor: not-allowed; }
[data-testid="stWidgetLabel"] :is(p, span, label) { color: var(--ink) !important; font-weight: 500; }
[data-testid="stTooltipIcon"] svg { stroke: var(--ink-2) !important; }

/* The open dropdown list is drawn outside the page, in the OS colours */
[data-testid="stSelectboxVirtualDropdown"], [role="listbox"] { background: var(--surface) !important; color: var(--ink) !important; }
[role="listbox"] [role="option"] { color: var(--ink) !important; }
[role="listbox"] [role="option"]:is([data-focused="true"], [data-hovered="true"], [aria-selected="true"]) { background: var(--tint) !important; }

/* ── Radio buttons ── */
[data-testid="stRadioOption"] > div > div:first-child { background-color: var(--surface) !important; border: 1.5px solid var(--field-line) !important; }
[data-testid="stRadioOption"][data-selected="true"] > div > div:first-child { background-color: var(--accent) !important; border-color: var(--accent) !important; }
[data-testid="stRadioOption"][data-selected="true"] > div > div:first-child > div { background-color: var(--on-accent) !important; }

/* "Search by" is one row of tiles; the chosen one is filled */
.st-key-search_by [role="radiogroup"] { display: grid !important; grid-template-columns: repeat(3, 1fr); gap: 0; border: 1px solid var(--field-line); border-radius: 8px; overflow: hidden; width: 100%; }
.st-key-search_by :is([data-testid="stElementContainer"], [data-testid="stRadio"]) { width: 100% !important; }
.st-key-search_by [data-testid="stRadioOption"] {
    min-height: 44px; margin: 0 !important; padding: 0 .5rem !important; display: flex !important; align-items: center; justify-content: center;
    cursor: pointer; transition: background-color 150ms ease;
}
.st-key-search_by [role="radiogroup"] > div + div { border-left: 1px solid var(--field-line); }
.st-key-search_by [data-testid="stRadioOption"] > div > div:first-child { display: none; }
.st-key-search_by [data-testid="stRadioOption"] p { color: var(--ink) !important; font-weight: 500; white-space: nowrap; }
.st-key-search_by [data-testid="stRadioOption"][data-selected="true"] { background: var(--accent); }
.st-key-search_by [data-testid="stRadioOption"][data-selected="true"] p { color: var(--on-accent) !important; }

/* ── Sliders ── */
[data-testid="stSlider"] div:has(> div > input[type="range"]) { background-color: var(--accent) !important; }
[data-testid="stSliderTickBar"], [data-testid="stSliderTickBar"] *, [data-testid="stSliderThumbValue"] { color: var(--ink-2) !important; }

/* ── Buttons ── */
:is(.stButton, .stFormSubmitButton) > button {
    min-height: 44px !important; padding: 0 1.4rem !important; border-radius: 8px !important;
    background: var(--accent); border: 1px solid transparent; color: var(--on-accent);
    touch-action: manipulation; transition: transform 160ms var(--ease-out), background-color 150ms ease;
}
:is(.stButton, .stFormSubmitButton) > button p { color: var(--on-accent) !important; font-weight: 600; white-space: nowrap; }
:is(.stButton, .stFormSubmitButton) > button:active { transform: scale(.97); }
.st-key-try_example > button, .st-key-try_example button { background: transparent !important; border: 1px solid var(--field-line) !important; }
.st-key-try_example button p { color: var(--ink) !important; }
@media (hover: hover) and (pointer: fine) {
    :is(.stButton, .stFormSubmitButton) > button:hover { background: var(--accent-hover); border-color: transparent; color: var(--on-accent); }
    .st-key-try_example button:hover { background: var(--sunken) !important; }
    [data-testid="stTextInputRootElement"]:hover, [data-testid="stSelectbox"] [role="group"]:hover { border-color: var(--ink-2) !important; }
}

/* ── Page links. The two keyed ones on Home look like buttons ── */
[data-testid="stPageLink-NavLink"] { background: transparent !important; border-radius: 8px; }
[data-testid="stPageLink-NavLink"] p { font-weight: 550; color: var(--link) !important; }
[data-testid="stPageLink-NavLink"] [data-testid="stIconMaterial"] { color: var(--link) !important; transition: transform 200ms var(--ease-out); }
[class*="st-key-cta_"] [data-testid="stPageLink-NavLink"] { min-height: 48px; padding: 0 1.4rem !important; transition: transform 160ms var(--ease-out), background-color 150ms ease; }
[class*="st-key-cta_"] [data-testid="stPageLink-NavLink"]:active { transform: scale(.97); }
[class*="st-key-cta_"] [data-testid="stPageLink-NavLink"] p { font-weight: 600; white-space: nowrap; }
.st-key-cta_main [data-testid="stPageLink-NavLink"] { background: var(--accent) !important; }
.st-key-cta_main [data-testid="stPageLink-NavLink"] :is(p, [data-testid="stIconMaterial"]) { color: var(--on-accent) !important; }
.st-key-cta_more [data-testid="stPageLink-NavLink"] { border: 1px solid var(--field-line); }
.st-key-cta_more [data-testid="stPageLink-NavLink"] :is(p, [data-testid="stIconMaterial"]) { color: var(--ink) !important; }
@media (hover: hover) and (pointer: fine) {
    .st-key-cta_main [data-testid="stPageLink-NavLink"]:hover { background: var(--accent-hover) !important; }
    .st-key-cta_more [data-testid="stPageLink-NavLink"]:hover { background: var(--sunken) !important; }
    [class*="st-key-cta_"] [data-testid="stPageLink-NavLink"]:hover [data-testid="stIconMaterial"] { transform: rotate(-12deg) scale(1.08); }
}

/* ── Sidebar: the same burgundy as the board, in both themes ── */
[data-testid="stSidebarNav"] { display: none; }  /* Streamlit's own list calls Home "app"; sidebar() draws ours */
[data-testid="stSidebar"] { background: var(--board); border-right: none; }
[data-testid="stSidebar"] :is(p, span, label, h1, h2, h3) { color: var(--on-board) !important; }
[data-testid="stSidebar"] [data-testid="stCaptionContainer"] p { color: var(--on-board-2) !important; }
[data-testid="stSidebar"] [data-testid="stIconMaterial"] { color: var(--on-board-2) !important; }
[data-testid="stExpandSidebarButton"] [data-testid="stIconMaterial"] { color: var(--ink) !important; }
[data-testid="stSidebar"] [data-testid="stPageLink"], [data-testid="stSidebar"] [data-testid="stPageLink-NavLink"] { width: 100%; }
.st-key-side_nav [data-testid="stElementContainer"]:has([data-testid="stPageLink"]) { margin: 0 !important; }
[data-testid="stSidebar"] [data-testid="stPageLink-NavLink"] { min-height: 44px; margin: 0; padding: 0 .75rem !important; transition: background-color 150ms ease; }
.nav-here { display: flex; align-items: center; gap: .5rem; min-height: 44px; padding: 0 .75rem; border-radius: 8px; background: var(--board-square); color: var(--on-board); font-weight: 550; font-size: .875rem; }
.nav-here i { font: normal 1rem/1 "Material Symbols Rounded"; color: var(--marker); }  /* Streamlit's own icon font */
@media (hover: hover) and (pointer: fine) {
    [data-testid="stSidebar"] [data-testid="stPageLink-NavLink"]:hover { background: var(--board-square) !important; }
}
[data-testid="stSidebar"] [data-testid="stRadioOption"] > div > div:first-child { background-color: transparent !important; border-color: var(--on-board-2) !important; }
[data-testid="stSidebar"] [data-testid="stRadioOption"][data-selected="true"] > div > div:first-child { background-color: var(--marker) !important; border-color: var(--marker) !important; }
[data-testid="stSidebar"] [data-testid="stRadioOption"][data-selected="true"] > div > div:first-child > div { background-color: var(--board) !important; }
.brand { display: flex; align-items: center; gap: .65rem; font-size: 1.1rem; font-weight: 650; letter-spacing: -.01em; line-height: 1.15; color: var(--on-board); padding: 0 .75rem .5rem; }
.brand svg { width: 30px; height: 30px; flex: none; }
.st-key-side_nav, .st-key-side_more { gap: .25rem !important; }
.st-key-side_nav .brand { margin-bottom: 1rem; }
.st-key-side_more [data-testid="stRadio"] { padding: 0 .75rem .25rem; }
.st-key-side_more [data-testid="stRadioOption"] { min-height: 44px; display: flex; align-items: center; }
.st-key-side_more [data-testid="stCaptionContainer"] { padding: .75rem .75rem 0; }
.st-key-side_more { margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--board-mark); }

/* ── Keyboard focus ── */
[data-testid="stTextInputRootElement"]:focus-within, [data-testid="stSelectbox"] [role="group"]:focus-within,
[data-testid="stSlider"] div:has(> div > input[type="range"]:focus-visible),
.stApp button:focus-visible, [data-testid="stPageLink-NavLink"]:focus-visible,
[data-testid="stMarkdownContainer"] a:focus-visible, [data-testid="stRadioOption"]:has(input:focus-visible) {
    outline: 2px solid var(--accent) !important; outline-offset: 2px; box-shadow: none !important;
}
[data-testid="stSidebar"] :is(button:focus-visible, [data-testid="stPageLink-NavLink"]:focus-visible, [data-testid="stRadioOption"]:has(input:focus-visible)) { outline-color: var(--marker) !important; border-radius: 8px; }
.st-key-search_by [data-testid="stRadioOption"]:has(input:focus-visible) { outline-color: var(--ink) !important; outline-offset: -4px; border-radius: 8px; }
.st-key-search_by [data-testid="stRadioOption"][data-selected="true"]:has(input:focus-visible) { outline-color: var(--on-accent) !important; }
/* Streamlit's own "Skip to main content" link: hidden until the Tab key reaches it */
[data-testid="stSkipToContent"]:focus {
    position: fixed !important; left: 12px !important; top: 12px !important; z-index: 1000002; padding: 10px 16px !important; border-radius: 8px !important;
    background: var(--marker) !important; color: #2a1b00 !important; font: 600 1rem var(--font) !important; text-decoration: none;
    outline: 2px solid var(--ink) !important; outline-offset: 2px;
}

/* ── Messages ── */
[data-testid="stAlertContainer"] { border-radius: 8px !important; border: 1px solid var(--info-line) !important; background: var(--info-bg) !important; }
[data-testid="stAlertContainer"] :is(p, li, span) { color: var(--info-ink) !important; }
[data-testid="stAlertContainer"] p { margin-bottom: 0; }
[data-testid="stAlertContainer"] svg { fill: var(--info-ink) !important; }
[data-testid="stAlertContainer"]:has([data-testid="stAlertContentWarning"]) { background: var(--warn-bg) !important; border-color: var(--warn-line) !important; }
[data-testid="stAlertContainer"]:has([data-testid="stAlertContentWarning"]) :is(p, li, span) { color: var(--warn-ink) !important; }
[data-testid="stAlertContainer"]:has([data-testid="stAlertContentError"]) { background: var(--error-bg) !important; border-color: var(--error-line) !important; }
[data-testid="stAlertContainer"]:has([data-testid="stAlertContentError"]) :is(p, li, span) { color: var(--error-ink) !important; }

/* ── Pieces: the wooden cubes that stand on the track ── */
.piece {
    display: inline-grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: 6px;
    font-size: .875rem; font-weight: 700; line-height: 1; background: var(--c); color: var(--n);
    box-shadow: inset 0 0 0 1.5px rgba(31,23,32,.55), inset 0 3px 0 rgba(255,255,255,.28);
}
.piece-1 { --c: var(--p1); --n: var(--p1n); }  .piece-2 { --c: var(--p2); --n: var(--p2n); }
.piece-3 { --c: var(--p3); --n: var(--p3n); }  .piece-4 { --c: var(--p4); --n: var(--p4n); }
.piece-5 { --c: var(--p5); --n: var(--p5n); }

/* ── The track above the results: a square per step of the match score ── */
.track { display: grid; grid-template-columns: repeat(var(--squares), minmax(0, 1fr)); margin: 1.25rem 0 1.75rem; }
.track-col { display: flex; flex-direction: column; justify-content: flex-end; min-width: 0; }
.track-piece { display: flex; justify-content: center; width: 100%; margin-bottom: 3px; animation: travel 700ms var(--ease-out) both; animation-delay: calc(var(--rank) * 45ms); }
.track .piece { width: min(28px, calc(100% - 2px)); height: auto; aspect-ratio: 1; }
.track .rest { width: min(16px, calc(100% - 4px)); border-radius: 4px; --c: var(--field-line); box-shadow: none; }
.track-square { height: 22px; background: var(--board-square); border-right: 2px solid var(--page); }
.track-square.mark { background: var(--board); }
.track-col:last-child .track-label { display: flex; justify-content: flex-end; }  /* stay inside the page */
.track-label { font-size: .8125rem; color: var(--ink-2); height: 1.4em; margin-top: 4px; white-space: nowrap; overflow: visible; }
@keyframes travel { from { transform: translateX(calc(var(--steps) * -100%)); } }

/* ── The board on Home: a 50-square track around a real search ── */
.board { display: grid; grid-template-columns: repeat(16, minmax(0, 1fr)); grid-template-rows: repeat(11, minmax(0, 1fr)); gap: 3px; min-height: 400px; background: var(--board); border-radius: 16px; padding: 10px; box-shadow: var(--shadow); color: var(--on-board); }
.board-square { display: grid; place-items: center; min-width: 0; border-radius: 3px; background: var(--board-square); font-size: .75rem; font-weight: 600; color: var(--on-board); animation: light 900ms ease-out both; animation-delay: calc(var(--i) * 18ms); }
.board-square.mark { background: var(--board-mark); }
.board-square .piece { width: min(28px, 100%); height: auto; aspect-ratio: 1; animation: land 350ms var(--ease-out) both; animation-delay: calc(var(--i) * 18ms + 120ms); }
@keyframes light { from { background: var(--marker); } }
@keyframes land { from { transform: translateY(-14px) scale(.9); opacity: 0; } }
.board-inside { grid-area: 2 / 2 / -2 / -2; display: flex; flex-direction: column; justify-content: center; gap: .9rem; padding: 1rem 1.4rem; }
.board-label { font-size: .9rem; color: var(--on-board-2); }
.board-likes { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.board-likes b { padding: .25rem .7rem; border-radius: 6px; background: var(--on-board); color: var(--board); font-weight: 600; }
.board-head { display: flex; justify-content: space-between; gap: 1rem; }
.board-pick { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; gap: .15rem .75rem; align-items: center; }
.board-pick b { font-weight: 600; }
.board-pick .why { grid-column: 2 / -1; font-size: .875rem; line-height: 1.4; color: var(--on-board-2); }

.st-key-home_links { margin-top: .75rem; }

/* ── Home: what the score is made of, one cube per 5% ── */
.score-rows { border-top: 1px solid var(--line); margin-top: 1rem; }
.score-row { display: grid; grid-template-columns: 164px 12.5rem minmax(0, 1fr); gap: .35rem 1.5rem; align-items: baseline; padding: 1rem 0; border-bottom: 1px solid var(--line); }
.score-row b { font-weight: 600; }
.score-row span.lead { grid-column: 3; }
.cubes { display: flex; gap: 4px; align-self: start; padding-top: .2rem; }
.cubes i { width: 20px; height: 20px; border-radius: 4px; background: var(--c); box-shadow: inset 0 0 0 1.5px rgba(31,23,32,.5), inset 0 2px 0 rgba(255,255,255,.28); }

/* ── What we searched for ── */
.summary { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: .5rem 1.5rem; margin: .75rem 0 0; }
.summary dt { color: var(--ink-2); font-weight: 400; }
.summary dd { margin: 0; color: var(--ink); overflow-wrap: anywhere; }

/* ── Top picks ── */
.picks { display: grid; gap: .75rem; }
.pick { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); grid-template-rows: auto 1fr; gap: .9rem 2rem; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 1.25rem; }
.pick:first-child { padding: 1.75rem; box-shadow: var(--shadow); }
.pick-head { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: .25rem .85rem; align-items: start; }
.card-title { font-size: 1.15rem; font-weight: 650; line-height: 1.25; letter-spacing: -.01em; color: var(--ink); text-wrap: balance; padding-top: .15rem; }
.pick:first-child .card-title { font-size: clamp(1.35rem, 1.1rem + 1vw, 1.75rem); padding-top: 0; }
.card-facts { display: flex; flex-wrap: wrap; gap: .25rem 1rem; grid-column: 2 / -1; font-size: .9375rem; color: var(--ink-2); }
.fact { display: inline-flex; align-items: center; gap: .35rem; white-space: nowrap; }
.fact svg { width: 17px; height: 17px; flex: none; }
.pips { display: inline-flex; gap: 3px; }
.pips i { width: 8px; height: 8px; border-radius: 2px; border: 1px solid var(--ink-2); }
.pips i.on { background: var(--ink-2); }
.pick-score { text-align: right; line-height: 1.15; }
.pick-score .num { display: block; font-size: 1.3rem; font-weight: 650; color: var(--ink); }
.pick:first-child .pick-score .num { font-size: 1.75rem; }
.pick-score .unit { font-size: .8125rem; color: var(--ink-2); }
.card-reason { grid-column: 2; grid-row: 1 / 3; font-size: .9375rem; line-height: 1.5; color: var(--ink); }
.card-reason > b { display: block; font-weight: 600; margin-bottom: .35rem; }
.why-row { display: grid; grid-template-columns: 5.75rem minmax(0, 1fr); gap: .5rem; padding: .2rem 0; }
.why-kind { color: var(--ink-2); padding-top: .1rem; }
.tags { display: flex; flex-wrap: wrap; gap: .3rem; }
.tag { background: var(--sunken); color: var(--ink); border-radius: 5px; padding: .1rem .5rem; overflow-wrap: anywhere; }
.card-foot { display: flex; flex-wrap: wrap; justify-content: space-between; align-self: end; gap: .35rem 1rem; font-size: .9375rem; color: var(--ink-2); }

/* ── "All results" and its slider ── */
.st-key-results_head { margin-top: 2.5rem; }
.st-key-results_head .section-title { margin: 0; }

/* ── Analytics numbers ── */
.figures { display: flex; flex-wrap: wrap; gap: 1rem 3rem; margin: 1.5rem 0 0; }
.figures div { display: flex; flex-direction: column-reverse; }
.figures dt { color: var(--ink-2); font-size: .9375rem; font-weight: 400; }
.figures dd { margin: 0; color: var(--ink); font-size: 1.5rem; font-weight: 650; letter-spacing: -.01em; line-height: 1.3; }
.figures.stacked { flex-direction: column; gap: 1rem; margin-top: .5rem; }

/* ── Terms and privacy: one readable column ── */
.legal { max-width: 68ch; }
.legal .section-title { font-size: 1.2rem; margin: 2rem 0 .4rem; }
.legal div.lead { color: var(--ink); line-height: 1.65; }

/* ── Nothing found ── */
.not-found { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1.5rem; align-items: center; margin: 1.5rem 0; }
.not-found svg { width: clamp(88px, 14vw, 132px); height: auto; }
.not-found .card-title { font-size: 1.35rem; margin-bottom: .35rem; }

.foot { margin-top: 4rem; padding-top: 1.25rem; border-top: 1px solid var(--line); font-size: .9375rem; color: var(--ink-2); }

/* ── Tablet ── */
@media (max-width: 1024px) {
    .block-container { padding: 3.5rem 1.5rem 3rem !important; }
    .score-row { grid-template-columns: 164px minmax(0, 1fr); }
    .score-row span.lead { grid-column: 2; }
}
@media (max-width: 1024px) {
    .pick { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; }
    .card-reason { grid-column: 1; grid-row: auto; }
}
/* The board and the intro need about 900px side by side; the sidebar takes 300 */
@media (max-width: 1200px) {
    [data-testid="stHorizontalBlock"]:has(.board) { flex-direction: column; gap: 2rem !important; }
    [data-testid="stHorizontalBlock"]:has(.board) > [data-testid="stColumn"] { width: 100% !important; flex: 1 1 auto !important; }
}

/* ── Phone ── */
@media (max-width: 640px) {
    .block-container { padding: 3.5rem 1rem 3rem !important; }
    [data-testid="stHorizontalBlock"] { flex-wrap: wrap !important; gap: .75rem !important; }
    [data-testid="stColumn"] { width: 100% !important; min-width: 100% !important; flex: 0 0 100% !important; }
    [class*="st-key-panel_"] { padding: 1rem; }
    .st-key-example_row { justify-content: flex-start !important; }
    .st-key-search_by [data-testid="stRadioOption"] { padding: 0 .1rem !important; }
    .st-key-search_by [data-testid="stRadioOption"] p { font-size: clamp(.78rem, 3.9vw, .9rem); }
    [data-testid="InputInstructions"] { display: none; }  /* "Press Enter to submit" covered the text */
    .section-title { margin-top: 2rem; }
    .board { gap: 2px; padding: 6px; border-radius: 12px; }
    .board-square { font-size: .625rem; border-radius: 2px; }
    .board-square .piece { font-size: .75rem; border-radius: 4px; }
    .board-inside { padding: 1rem .75rem; }
    .track .piece { font-size: .75rem; border-radius: 4px; }
    .track-square { border-right-width: 1px; height: 18px; }
    .pick, .pick:first-child { padding: 1.1rem; }
    .why-row { grid-template-columns: minmax(0, 1fr); gap: .15rem; }
    .score-row { grid-template-columns: minmax(0, 1fr); }
    .score-row span.lead { grid-column: 1; }
    .summary { grid-template-columns: minmax(0, 1fr); gap: .1rem; }
    .summary dd { margin-bottom: .6rem; }
    .not-found { grid-template-columns: minmax(0, 1fr); }
}

/* ── Touch screens: 44px targets ── */
@media (pointer: coarse) {
    [data-testid="stPageLink-NavLink"] { min-height: 44px; }
    .card-foot a { padding: .6rem 0; margin: -.6rem 0; }
}
/* ── Less motion: everything is simply in place ── */
@media (prefers-reduced-motion: reduce) {
    .track-piece, .board-square, .board-square .piece { animation: none; }
    :is(.stButton, .stFormSubmitButton) > button, [data-testid="stPageLink-NavLink"], [data-testid="stPageLink-NavLink"] [data-testid="stIconMaterial"] { transition: none !important; }
    :is(.stButton, .stFormSubmitButton) > button:active, [class*="st-key-cta_"] [data-testid="stPageLink-NavLink"]:active,
    [class*="st-key-cta_"] [data-testid="stPageLink-NavLink"]:hover [data-testid="stIconMaterial"] { transform: none !important; }
}
/* ── Windows High Contrast drops backgrounds, so shapes need borders ── */
@media (forced-colors: active) {
    .piece, .cubes i, .track-square, .board-square, .board, .tag { border: 1px solid CanvasText; }
    .pips i.on { background: CanvasText; forced-color-adjust: none; }
}
</style>
"""

_ICONS = {
    # Drawn on one 24px grid with one stroke, like the pieces: square corners, slightly rounded
    "players": '<circle cx="9" cy="8" r="3.25"/><path d="M3 19.5c0-3.6 2.4-6 6-6s6 2.4 6 6"/><path d="M15.5 5a3.25 3.25 0 0 1 0 6"/><path d="M17.5 13.9c2.2.8 3.5 2.8 3.5 5.6"/>',
    "time": '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.2l3.4 2"/>',
}

# The brand mark: a score-track corner with one piece on it
_BRAND = (
    '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">'
    '<path d="M1 3a2 2 0 0 1 2-2h26a2 2 0 0 1 2 2v7H10v21H3a2 2 0 0 1-2-2z" fill="#fcf4f7"/>'
    '<path d="M10 1v9H1M20.5 1v9M1 20.5h9" stroke="#4a1029" stroke-width="1.6" fill="none"/>'
    '<rect x="14" y="14" width="16" height="16" rx="3.5" fill="#f5b82e"/></svg>'
)

# "Nothing found": a run of track with a square missing and a piece that has nowhere to stand
_GAP = (
    '<svg viewBox="0 0 132 84" aria-hidden="true" focusable="false">'
    '<g fill="var(--board-square)"><rect x="0" y="52" width="24" height="24" rx="3"/><rect x="27" y="52" width="24" height="24" rx="3"/>'
    '<rect x="81" y="52" width="24" height="24" rx="3"/><rect x="108" y="52" width="24" height="24" rx="3"/></g>'
    '<rect x="55" y="53" width="22" height="22" rx="3" fill="none" stroke="var(--field-line)" stroke-width="1.5" stroke-dasharray="4 3"/>'
    '<rect x="53" y="12" width="26" height="26" rx="5" transform="rotate(14 66 25)" fill="var(--marker)" stroke="#1f1720" stroke-opacity=".55" stroke-width="1.5"/></svg>'
)


def icon(name: str) -> str:
    """One of the small line icons (decorative, hidden from screen readers)."""
    return (
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" '
        f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">{_ICONS[name]}</svg>'
    )


def block(markup: str):
    """Show HTML. The line breaks go, because Markdown would read indented lines as code."""
    st.markdown("".join(line.strip() + " " for line in markup.splitlines()).strip(), unsafe_allow_html=True)


def page_title(title: str, subtitle: str = ""):
    sub = f'<div class="subtitle">{subtitle}</div>' if subtitle else ""
    block(f'<div class="main-title" role="heading" aria-level="1">{title}</div>{sub}')


def section_title(title: str, lead: str = ""):
    text = f'<div class="lead">{lead}</div>' if lead else ""
    block(f'<div class="section-title" role="heading" aria-level="2">{title}</div>{text}')


def sidebar(current: str = "") -> str:
    """Brand, page links and the theme switch, the same on every page. Applies the theme
    and returns its name ("Light" or "Dark").

    The links replace Streamlit's own list (.streamlit/config.toml turns that off), which
    can only show file names: it called Home "app" and listed the "Not Found" page.
    `current` is the label of the open page. It's drawn as plain text, because st.page_link
    can't say "this is the open page" to a screen reader.
    """
    def link(page, label, symbol):
        if label == current:
            block(f'<div class="nav-here" aria-current="page"><i aria-hidden="true">{symbol}</i>{label}</div>')
        else:
            st.page_link(page, label=label, icon=f":material/{symbol}:")

    with st.sidebar, st.container(key="side_nav"):
        block(f'<div class="brand">{_BRAND}<span>BoardGames Analyzer</span></div>')
        link("app.py", "Home", "home")
        link("pages/1_Recommendation.py", "Find games", "casino")
        link("pages/2_Analytics.py", "Data charts", "bar_chart")
        with st.container(key="side_more"):
            mode = _theme_switch()
            link("pages/4_Terms_of_Use.py", "Terms of use", "description")
            link("pages/5_Privacy_Policy.py", "Privacy policy", "lock")
            st.caption("Board Game Discovery Engine, a student research project.")
    # On a phone the sidebar covers the page, and Streamlit only closes it for its own page list
    st.html(
        """<script>
        if (!window.closesMenuOnPhones) {
            window.closesMenuOnPhones = true;
            document.addEventListener('click', function (event) {
                if (!window.matchMedia('(max-width: 768px)').matches) return;
                if (!event.target.closest('[data-testid="stSidebar"] [data-testid="stPageLink-NavLink"]')) return;
                var close = document.querySelector('[data-testid="stSidebarCollapseButton"] button');
                if (close) setTimeout(function () { close.click(); }, 0);
            });
        }
        </script>""",
        unsafe_allow_javascript=True,
    )
    apply_theme(mode)
    return mode


def _theme_switch() -> str:
    """Start in the visitor's own light or dark mode, then remember what they choose."""
    if "theme" not in st.session_state:
        st.session_state["theme"] = "Dark" if st.context.theme.type == "dark" else "Light"
    options = ["Light", "Dark"]
    selected = st.radio(
        "Theme", options, index=options.index(st.session_state["theme"]), key="theme_radio", horizontal=True
    )
    st.session_state["theme"] = selected
    return selected


def apply_theme(theme_mode: str):
    st.markdown(_CSS.replace("__TOKENS__", _TOKENS[theme_mode]), unsafe_allow_html=True)


def footer():
    block('<div class="foot">BoardGames Analyzer · board game recommendations with reasons · built with Streamlit</div>')


def set_meta_description(description: str):
    """Add <meta name="description"> to the document head.

    Streamlit has no public API for this (st.set_page_config only controls
    <title> and the favicon), so a small script does it. Only pass fixed text
    here, never anything a visitor typed: the script runs in the page itself.
    """
    payload = json.dumps(description)
    st.html(
        f"""
        <script>
        (function() {{
            var doc = document;
            var meta = doc.querySelector('meta[name="description"]');
            if (!meta) {{
                meta = doc.createElement('meta');
                meta.name = "description";
                doc.head.appendChild(meta);
            }}
            meta.content = {payload};
        }})();
        </script>
        """,
        unsafe_allow_javascript=True,
    )


def chart_colors(theme_mode: str) -> dict:
    """Colours for the Altair charts on the Analytics page (transparent background, so
    they sit on the page itself). Bar colours keep at least 3:1 against the page."""
    if theme_mode == "Dark":
        return {"text": "#f6f0f4", "grid": "#43373f", "primary": "#f5b82e", "secondary": "#7fb2e5", "accent": "#6fc296"}
    return {"text": "#1f1720", "grid": "#cfd3da", "primary": "#8a1c45", "secondary": "#2b6cb0", "accent": "#27784c"}


# ─────────────────────────────────────────────────────────────────────────────
# The score track
# ─────────────────────────────────────────────────────────────────────────────
MAX_SQUARES = 16  # still 19px wide on a 320px phone
MIN_SQUARES = 10


def track_squares(scores: list) -> tuple:
    """(square size, first square, number of squares) of a track that holds every score.

    Whole numbers of steps, not decimals, so 0.30 can't land on the 0.29 square.
    """
    for size in (0.01, 0.02, 0.05, 0.1):
        low, high = (math.floor(round(s / size, 6)) for s in (min(scores), max(scores)))
        count = high - low + 1
        if count <= MAX_SQUARES:
            break
    spare = max(0, MIN_SQUARES - count)
    return size, max(0, low - spare // 2), count + spare


def score_track(names: list, scores: list):
    """Every result as a piece on the square of its match score, best five numbered.

    Shows what a ranked list hides: whether the first pick is far ahead or the top
    results are nearly tied (pieces on one square stack up).
    """
    size, first, count = track_squares(scores)
    label_every = 5 if size in (0.01, 0.02) else 2
    columns = []
    for square in range(first, first + count):
        here = [i for i, s in enumerate(scores) if math.floor(round(s / size, 6)) == square]
        pieces = "".join(
            f'<div class="track-piece" style="--steps:{square - first};--rank:{i}">'
            + (f'<span class="piece piece-{i + 1}">{i + 1}</span>' if i < 5 else '<span class="piece rest"></span>')
            + "</div>"
            for i in reversed(here)
        )
        marked = square % label_every == 0
        label = f"{square * size:.2f}" if marked else ""
        columns.append(
            f'<div class="track-col">{pieces}<div class="track-square{" mark" if marked else ""}"></div>'
            f'<div class="track-label">{label}</div></div>'
        )
    top = "; ".join(f"{i + 1}, {name}, {score:.3f}" for i, (name, score) in enumerate(zip(names[:5], scores)))
    summary = f"Match scores of the {len(scores)} results, from {min(scores):.3f} to {max(scores):.3f}. {top}."
    block(
        f'<div class="track" role="img" aria-label="{html.escape(summary)}" style="--squares:{count}">'
        + "".join(columns) + "</div>"
    )


def score_board(liked: list, picks: list):
    """The Home page's board: a 50-square track (0.02 each) around a real search.

    picks: (name, match score, what it shares) in rank order.
    """
    columns, rows = 16, 11
    path = (
        [(1, c) for c in range(1, columns + 1)]
        + [(r, columns) for r in range(2, rows + 1)]
        + [(rows, c) for c in range(columns - 1, 0, -1)]
        + [(r, 1) for r in range(rows - 1, 1, -1)]
    )
    standing = {math.floor(round(score / 0.02, 6)): rank for rank, (_, score, _) in enumerate(picks, 1)}
    squares = ""
    for i, (row, column) in enumerate(path):
        mark = i % 5 == 0
        inside = f"{i * 0.02:.1f}" if mark else ""
        if i in standing:
            inside = f'<span class="piece piece-{standing[i]}">{standing[i]}</span>'
        squares += (
            f'<div class="board-square{" mark" if mark else ""}" aria-hidden="true" '
            f'style="grid-area:{row}/{column};--i:{i}">{inside}</div>'
        )
    likes = "".join(f"<b>{html.escape(name)}</b>" for name in liked)
    found = "".join(
        f'<div class="board-pick"><span class="piece piece-{rank}">{rank}</span><b>{html.escape(name)}</b>'
        f'<span class="num">{score:.3f}</span><span class="why">Shares {html.escape(shared)}</span></div>'
        for rank, (name, score, shared) in enumerate(picks, 1)
    )
    block(
        f'<div class="board">{squares}<div class="board-inside">'
        f'<div class="board-likes"><span class="board-label">You like</span>{likes}</div>'
        f'<div class="board-label board-head"><span>You could try</span><span>Match score</span></div>{found}</div></div>'
    )


def render_not_found(title: str, message: str, show_links: bool = False):
    """The "nothing here" message, for empty results and for the 404 page.

    title/message are escaped because the 404 page fills message from the ?reason=
    query param, which anyone can put in a link. Whitespace is collapsed too: a blank
    line would end the HTML block and let the rest render as Markdown (e.g. links).
    """
    title = " ".join(str(title).split())
    message = " ".join(str(message).split())
    block(
        f'<div class="not-found">{_GAP}<div>'
        f'<div class="card-title" role="heading" aria-level="2">{html.escape(title)}</div>'
        f'<div class="lead">{html.escape(message)}</div></div></div>'
    )
    if show_links:
        with st.container(horizontal=True):
            st.page_link("app.py", label="Home", icon=":material/home:")
            st.page_link("pages/1_Recommendation.py", label="Find games", icon=":material/casino:")
            st.page_link("pages/2_Analytics.py", label="Data charts", icon=":material/bar_chart:")
