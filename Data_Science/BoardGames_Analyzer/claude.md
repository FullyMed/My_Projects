# CLAUDE.md

# BoardGames Analyzer

## 1. Project overview

### Project name
BoardGames Analyzer

### Project type
Applied Data Science / Recommender Systems Research Project

### Core purpose
BoardGames Analyzer is an explainable hybrid board game recommendation system designed to help users discover board games using multiple recommendation approaches:

- Title-based recommendation
- Trait-based recommendation
- Combined guided discovery recommendation

The project emphasizes:
- Explainability
- Lightweight recommendation architecture
- Discovery-oriented recommendation
- Interpretable recommendation signals
- Practical usability over state-of-the-art complexity

The system integrates content similarity, gameplay trait overlap, sentiment analysis, and popularity signals. It does not use collaborative filtering or deep personalization.

### Research goal
The project functions as:
- A strong undergraduate applied ML/Data Science project
- A recommender systems portfolio project
- A conference-style student research paper (IEEE format)
- An explainable recommendation framework study

### Research positioning
This project is NOT intended to:
- Compete with industrial-scale recommender systems
- Replicate Netflix/Steam recommendation infrastructure
- Serve as a deep learning recommendation benchmark

Instead, it focuses on:
- Explainable recommendation
- Multi-mode discovery
- Lightweight hybrid recommendation
- Transparent methodology
- Practical usability

### Target audience
- Board game enthusiasts and casual hobby users
- Data Science / ML portfolio reviewers
- Academic evaluators and undergraduate research supervisors

---

# 2. Tech stack

## Programming languages
- Python
- Markdown
- LaTeX

## Core libraries

### Data processing
- pandas, numpy

### Recommendation / NLP
- scikit-learn, sentence-transformers, transformers, torch

### Similarity & embeddings
- TF-IDF Vectorizer, Cosine Similarity, MiniLM sentence-transformer embeddings

### Sentiment analysis
- HuggingFace Transformers: DistilBERT SST-2 sentiment model

### Visualization
- App: Altair (vector charts, readable on phones; see "Design rules" in Section 5)
- Notebooks and paper figures: matplotlib, seaborn

### App framework
- Streamlit 1.68.0 (since 2026-12-23; its widgets are React Aria now, not BaseWeb)

### Notebook environment
- Jupyter Notebook

### Local `.venv` (rebuilt 2026-12-07 on a new laptop)
- Python 3.11.9 (`py -3.11`). Don't use 3.13 or newer: numpy 1.26.4 has no wheels for them.
- Packages were reinstalled at the exact versions the old laptop's venv had (153 packages, including torch 2.9.1 and jupyter). On 2026-12-23 `App/requirements.txt` was installed on top (streamlit 1.68.0, pyarrow 25.0.1, pillow 13.0.0 and their dependencies). `pip check` is clean.
- `scikit-surprise` 1.1.4 (used only by Notebook 04) has no Windows wheel and needs the MSVC C++ build tools to compile. It was copied from the old venv instead (`surprise/` plus its `dist-info`), which works because it's the same Python 3.11.9 on Windows x64. If the venv is ever rebuilt from scratch, copy it the same way or install the "Desktop development with C++" build tools first.

---

# 3. Project structure

## Actual on-disk structure

```
BoardGames_Analyzer/
│
├── App/                            ← Multi-page Streamlit app (MAIN APP)
│   ├── app.py                      ← Home / landing page (don't rename it; see "Deployment" in Section 4)
│   ├── recommender.py              ← Self-contained copy of the engine
│   ├── theme.py                    ← The whole look: colors, CSS, sidebar, score track, icons, chart colors
│   ├── static/                     ← Rubik font files and their license (OFL.txt), tab icon (icon.png)
│   ├── requirements.txt            ← What Streamlit Cloud installs: every package pinned, indirect ones too
│   └── pages/
│       ├── 1_Recommendation.py     ← Recommendation engine UI
│       ├── 2_Analytics.py         ← EDA / analytics dashboard
│       ├── 3_Not_Found.py         ← Themed "Not Found" page (see Section 3, App/theme.py)
│       ├── 4_Terms_of_Use.py      ← Terms of Use page
│       └── 5_Privacy_Policy.py    ← Privacy Policy page
│
├── Notebooks/
│   ├── 01_Data_Inspection.ipynb
│   ├── 02_Preprocessing.ipynb
│   ├── 02b_sentiment_full_coverage.py   ← Current sentiment pipeline (replaces NB02's 20-game pilot)
│   ├── 03_EDA.ipynb
│   ├── 04_Modeling_CF.ipynb
│   ├── 05_Modeling_Content_NLP.ipynb
│   ├── 05b_embeddings_full_coverage.py  ← Current MiniLM embedding matrix (replaces NB05's 20-game one)
│   ├── 06_Hybrid_Model.ipynb
│   ├── 07_Evaluation_Metrics.ipynb      ← Superseded by 09 (kept as a record; see its top cell)
│   ├── 08_Discovery_Engine.ipynb
│   └── 09_Evaluation.ipynb              ← Evaluates the deployed App/recommender.py (source of all reported numbers)
│
├── Dataset/
│   ├── Raw/
│   │   ├── games_detailed_info.csv ← Primary game metadata (21,631 games)
│   │   ├── games.csv
│   │   ├── 2020-08-19.csv / 2022-01-08.csv
│   │   ├── large_bgg-26m-reviews.csv
│   │   ├── large_user_ratings.csv
│   │   ├── mechanics.csv / subcategories.csv / themes.csv
│   │   └── ...
│   └── Processed/
│       ├── desc_topk_csr.joblib    ← TF-IDF description similarity (sparse CSR)
│       ├── content_topk_csr.joblib ← Combined content similarity (sparse CSR)
│       ├── emb_topk_csr.joblib     ← MiniLM name+description embedding similarity (sparse CSR, from 05b)
│       ├── sentiment_summary.csv   ← Per-game mean P(positive) review sentiment (from 02b)
│       ├── sentiment_review_sample.parquet / sentiment_review_scored.parquet ← 02b working files (gitignored)
│       ├── game_description_embeddings.npy ← 05b embedding cache (gitignored)
│       ├── game_description_embeddings.sha256 / sentiment_review_scored.sha256 ← which texts those caches were made from (gitignored)
│       ├── merged_clean_sample.csv
│       └── ...
│
├── Reports/
│   ├── paper.tex                   ← IEEE research paper (main document)
│   ├── references.bib
│   ├── paper.pdf                   ← Compiled output
│   ├── eval_metrics_results.csv    ← Legacy NB07 output (pre-NDCG-fix; not used anywhere)
│   ├── notebook09_summary_metrics.csv ← paper Table II (3 modes + 2 baselines + sentiment ablation); _ci.csv adds 95% bootstrap CIs
│   ├── notebook09_longtail_metrics.csv / notebook09_longtail_ci.csv ← paper Table III
│   ├── notebook09_paired_differences.csv ← paper Table IV (paired bootstrap differences at K=10)
│   ├── notebook09_discovery_metrics.csv  ← paper Table V (coverage, long-tail share, novelty, diversity)
│   ├── notebook09_user_level_results.csv ← one row per evaluated user (2,000)
│   └── images/
│       ├── architecture.tex       ← Fig. 1, drawn in TikZ and \input by paper.tex (since 2026-11-27)
│       ├── architecture.png       ← old Fig. 1 (web-style mockup); no longer used by the paper
│       └── performance_chart.png
│
├── tests/
│   ├── test_search.py              ← Engine input and Recommendation page tests (unittest)
│   └── test_project.py             ← Every page loads, engine copies and configs match, all pins exact
├── app.py                          ← Original single-page Streamlit app (root)
├── recommender.py                  ← Synced copy of engine (kept in sync with App/recommender.py)
├── Requirements.txt
├── Run.txt
└── README.md
```

---

## Important files

### `App/app.py`
Home / landing page of the multi-page Streamlit app. Renaming it (e.g. to `Home.py`) was considered on 2026-10-01 and declined: see "Deployment" in Section 4. The sidebar is our own since 2026-12-23, so it says "Home", not "app".

Displays:
- Title, one sentence and two buttons (Find games, See the charts)
- The board: a real Title-Based search (Splendor + Azul) with its three best results standing on a 50-square score track. The names, scores and shared traits are fixed text (`EXAMPLE_PICKS`), so Home opens without loading the engine. **If the engine or its data changes, `test_home_shows_a_real_search` fails until the text is updated**
- "What goes into a score": the four Title-Based weights, one cube per 5%
- "The data behind it": the size of the dataset

### `App/theme.py`
The whole look of the app, shared by all pages. Rewritten in the 2026-12-23 redesign (see "Design rules" in Section 5).

- `_TOKENS`: the colors as CSS variables, once for Light and once for Dark. `_CSS` is one stylesheet that uses only those variables. Change a color in `_TOKENS`, never in a rule
- `_CSS` **pins every color Streamlit would otherwise take from its own base theme** (alerts, widget labels, captions, links, slider ticks, dropdown list, `help=` icon). Streamlit follows the visitor's OS light/dark setting, not this app's switch, so anything left unpinned becomes unreadable when the two differ (see Bug 13). If you add a new native widget, check it in both themes with the OS in both modes
- Widget selectors are written for Streamlit 1.68. There is no `data-baseweb` any more: text boxes are `stTextInputRootElement`, dropdowns `stSelectbox [role="group"]`, radio options `stRadioOption`, and slider thumbs the `div` around `input[type="range"]`. **After a Streamlit upgrade, check these in the browser**: a selector that stops matching fails silently
- `sidebar(current)`: brand, page links, theme switch and legal links, on every page. It applies the theme and returns its name. `current` is the label of the open page, which is drawn as text with `aria-current="page"`. It also closes the menu after a tap on a phone, which Streamlit only does for its own page list. A new page needs a line here
- `_theme_switch()`: starts in the visitor's own light or dark mode, then keeps their choice for the session
- `block(html)`: shows HTML through `st.markdown` on one line, because Markdown reads indented lines as code
- `page_title()`, `section_title()`, `footer()`: headings carry `role="heading"` and a level
- `track_squares()` / `score_track()`: the track above the results, one piece per result on the square of its match score. It picks a step (0.01 to 0.1) that needs 16 squares or fewer, so it fits a 320px phone
- `score_board()`: the board on Home
- `chart_colors(mode)`: the Altair colors for the active theme
- `render_not_found(title, message, show_links)`: the "nothing here" message (see Section 6, "Custom 404 / not found"). Escapes `title`/`message` and collapses whitespace, because the 404 page feeds it the user-controllable `?reason=` query param (see Bug 12)
- `set_meta_description(description)`: adds `<meta name="description">` to the document head per page (see Section 6, "Per-page meta title / description")

### `App/recommender.py`
Self-contained copy of the core `BoardGameDiscoveryEngine` class.

Key design decisions:
- Instantiated with `base_path=str(PROJECT_ROOT)` so it resolves Dataset/ correctly regardless of working directory
- Loaded once via `@st.cache_resource` in the recommendation page
- `difficulty_label` is handled as a **post-processing filter** via `_apply_difficulty_filter()`, NOT as part of `has_trait` detection (see Bug Fixes section below)

### `App/pages/1_Recommendation.py`
Full recommendation UI page.

Features:
- Three modes: Title-Based, Trait-Based, Combined
- The search box holds everything: "Search by" (the mode, a radio drawn as three tiles), Difficulty and the text boxes. "Number of results" sits beside the table it changes
- `keep_choice()` / `save_choice()` keep the mode, difficulty and number of results when the visitor opens another page (Streamlit forgets widget values there)
- "Try an example" button pre-fills a Splendor/Azul query
- The text boxes are in `st.form("search_form")`, so Enter searches. Text typed but not submitted is lost on a page change; submitted text is kept
- The last search lives in `st.session_state` (`last_search`, `search_key`, `search`), so results survive changed settings and page visits. It always computes 20 results and shows the first N. Never move this to `st.cache_data`: that cache is shared between visitors
- Boxes the chosen mode ignores are disabled and keep their text
- A trait typed in the wrong box gets a hint (`engine.locate_trait()`): `"Cooperative Game" (try it under Mechanics)`
- The score track shows how far apart the results are; the top five pieces have the same number and color as their cards
- Each of the five cards is a full-width row: game, year, players, time, weight and BGG link on the left, the shared traits by kind on the right. Publishers past the first two become "and N more" (the engine's own reasons are not shortened)
- Errors log the exception type and traceback frames, never the message, because it could quote what a visitor typed
- The "What we searched for" section shows which catalog game each typed title matched ("catan → Catan") plus expanded categories/mechanics; a warning lists any title that matched nothing
- Input placeholders are real BGG values that return results (families are "Group: Name" strings such as `Components: Miniatures`; the publisher is `CMON Global Limited`, not `CMON`)
- Top five cards ("Top picks") with a "Why this game" reason, then the full results table

### `App/pages/2_Analytics.py`
EDA / analytics dashboard page.

Six chart sections:
1. A few numbers (games after the filter, their average rating and complexity), under a panel with the three filters
2. Rating distribution + Complexity distribution (histograms)
3. Top N highest-rated games (dots, not bars: the axis starts near 8, and a bar that doesn't start at 0 exaggerates the gaps)
4. Top N most-rated games (horizontal bar, by `usersrated`)
5. Top N mechanics + categories (side by side)
6. Games published per year (line chart with area fill)
7. Community sentiment distribution (if sentiment data exists): mean P(positive) per game from `02b_sentiment_full_coverage.py`, with a caption explaining the sampling

All charts are Altair (since 2026-10-20; they were matplotlib images, whose labels shrank to about 5px on a phone), use `width='stretch'` and `theme=None`, and are drawn by the `show_chart()` / `hbar_chart()` / `histogram_chart()` helpers. Row 1 also shows a `help=` tooltip on the "Minimum ratings" slider.

### `App/pages/3_Not_Found.py`
Standalone, themed "404 / Not Found" page. It isn't in the sidebar any more (since 2026-12-23), but its URL works. Reads an optional `?reason=` query param to customize its message, and renders `theme.render_not_found(..., show_links=True)` with links back to Home, Find games and Data charts.

### `App/pages/4_Terms_of_Use.py` / `App/pages/5_Privacy_Policy.py`
Static legal pages in one readable column (`.legal`). Content is deliberately scoped to what's actually true for this project. See "Legal pages" in Section 6 below for why, and for what must be kept in sync if the app's data handling ever changes.

### `Notebooks/08_Discovery_Engine.ipynb`
Main recommendation system notebook.

### `Notebooks/09_Evaluation.ipynb`
Evaluation notebook, the source of every number in the paper. It **imports `App/recommender.py`** (since 2026-10-01), so the numbers describe the deployed app. Since 2026-11-27 it runs protocol v2 (Section 7): 2,000 random users, random seeds, rating ≥ 7 as relevant, Recall@K / NDCG@K with 95% bootstrap CIs, paired bootstrap differences, and four discovery measures (coverage, long-tail share, novelty, intra-list diversity). It also evaluates a popularity baseline, a content-only baseline and a no-sentiment ablation, saves the CSVs in `Reports/`, prints the verbatim case-study explanations used in the paper's Table I, and regenerates `Reports/images/performance_chart.png` (with CI error bars). It checkpoints every 100 users to `Dataset/Processed/nb09_eval_checkpoint_seed2026_n{N}.parquet` (gitignored), so an interrupted run resumes; delete that file to start fresh. `NB09_N_USERS` overrides the sample size (handy for a 20-user smoke test). The pre-v2 notebook is in git at `27ac547`.

### `Notebooks/02b_sentiment_full_coverage.py` / `Notebooks/05b_embeddings_full_coverage.py`
Standalone, resumable scripts (run from the project root with the venv's python) that rebuild `sentiment_summary.csv` and `emb_topk_csr.joblib`. They exist because Notebooks 02 and 05 built both signals from a 500,000-row slice of the reviews file that covered only 20 games (see Bugs 14 and 15). The docstring at the top of each explains the method. Since 2026-12-23 each cache has a `.sha256` file next to it that says which texts it was made from: if the texts change, 05b recomputes its embeddings and 02b moves its old checkpoint to `.old.parquet` and starts again. The first run on a new computer downloads the model.

### `Reports/paper.tex`
Main IEEE research paper.

### `app.py` / `recommender.py` (project root)
Original single-page Streamlit app, kept for reference. Run with `streamlit run app.py`.

---

# 4. How to run

```bash
# Activate virtual environment (Windows)
.\.venv\Scripts\activate

# Run the full multi-page App (recommended)
streamlit run App/app.py

# Run the tests (about 30 s)
.venv\Scripts\python.exe -m unittest discover tests

# Run the original single-page app (root)
streamlit run app.py

# Rebuild the review-sentiment signal (~1.5 h on CPU; resumable)
.venv\Scripts\python.exe Notebooks\02b_sentiment_full_coverage.py

# Rebuild the MiniLM embedding similarity (~20 min on CPU)
.venv\Scripts\python.exe Notebooks\05b_embeddings_full_coverage.py

# Re-run the evaluation (~1.5 h for 2,000 users; resumable; writes Reports/notebook09_*.csv + performance_chart.png)
cd Notebooks
..\.venv\Scripts\jupyter.exe nbconvert --to notebook --execute --inplace --ExecutePreprocessor.timeout=-1 09_Evaluation.ipynb

# Recompile the paper (MiKTeX)
cd Reports
latexmk -pdf paper.tex
```

In Claude Code's desktop app, the `boardgames-analyzer` entry in `.claude/launch.json` starts the App on port 8501.

**New laptop check (2026-12-11):** every gitignored data file came across (the large review and rating CSVs, the `*.npy` similarity and embedding caches, the 02b sentiment parquets and the NB09 checkpoint with all 2,000 users), the three `*_topk_csr.joblib` matrices load at 21,631 × 21,631, `pip check` is clean, and Jupyter and `scikit-surprise` import. The App runs locally: Splendor + Azul returns the same five top picks as the 2026-10-26 live check, and Analytics draws 8 charts with no errors (21,510 games with sentiment, mean 0.584). The live app was up the same day. The same day MiKTeX 25.12 (per-user, `%LOCALAPPDATA%\Programs\MiKTeX`, on the user PATH) and Strawberry Perl 5.42 (`C:\Strawberry`, needed by MiKTeX's `latexmk`) were installed with winget, and MiKTeX's on-the-fly package install was set to "always" (`initexmf --set-config-value=[MPM]AutoInstall=1`). A test build of `paper.tex` in a scratch folder matched the committed build: 7 pages, an identical `paper.bbl`, and the same few Underfull warnings with no Overfull boxes. The committed `Reports/` files were left as they were. Open a new terminal before running `latexmk` so it picks up the new PATH. MiKTeX prints "you have not checked for MiKTeX updates" until an update check is run once in MiKTeX Console; it's harmless.

## Deployment (Streamlit Community Cloud)
The live app is https://boardgamediscovery.streamlit.app/, and its entrypoint is `Data_Science/BoardGames_Analyzer/App/app.py` in the `FullyMed/My_Projects` repo. Cloud runs it from the **repo root**, so it reads `.streamlit/config.toml` only at the repo root (`My Projects/.streamlit/config.toml`), never this project's copy. Since 2026-10-26 the repo root has a copy for the live app, and this project's copy stays for local runs from this folder. **Keep the two files identical** (the root one only adds a header comment); change both whenever you change one. See "Live app check" in Section 12. **Community Cloud cannot change an existing app's entrypoint path**: it identifies an app by repo + branch + entrypoint, so renaming or moving `App/app.py` and pushing leaves the live app broken and "view-only". The documented procedure is delete the app → push the change → redeploy, and the docs don't guarantee the same `*.streamlit.app` URL. So never rename or move it. Dependencies come from `App/requirements.txt`, and **every** package in it is pinned, indirect ones too (Bug 26 shows what happens otherwise). To update packages: change the versions there, `pip install -r App/requirements.txt` in the `.venv`, run the tests, look at the app in a browser in both themes, then copy the versions into `Requirements.txt` (a test compares the two). Cloud redeploys on its own after a push. The deployed data files are the git-tracked ones: `games_detailed_info.csv`, the three `*_topk_csr.joblib` matrices and `sentiment_summary.csv`.

---

# 5. Coding style & conventions

## General philosophy
Prioritize:
- Readability and explainability
- Reproducibility and modularity
- Simplicity over unnecessary sophistication

Avoid overengineering.

## Naming conventions

### Variables: descriptive snake_case
```
GOOD: content_similarity_score, trait_overlap_score, recommended_games
BAD:  x, temp1, data123
```

### Functions: verb-oriented snake_case
```
GOOD: calculate_similarity(), generate_recommendations(), compute_trait_overlap()
```

### File names: lowercase with underscores
```
GOOD: recommender.py, evaluation_utils.py
```

## Writing style (added 2026-10-15)
All user-facing text went through the Humanizer and Stop Slop skills on 2026-10-15: the app's on-screen text, both legal pages, `README.md`, this file and the paper. Keep new text in the same style. The page URLs come from the filenames in `pages/`, so don't rename those files; the names in the sidebar are set in `theme.sidebar()`.

**App text** (`App/app.py`, `App/pages/*.py`): plain and friendly, talking to a board gamer as "you". Short sentences. Be honest about what the system can't do (the Home page says popularity means "big hits show up more often than hidden gems"). Specific rules:
- No em dashes in anything a user reads. Page titles use `Page · Board Game Discovery Engine`. The `—` in data cells and metric fallbacks is an empty-value placeholder, which is fine.
- Sentence case for headings, buttons and labels ("Get recommendations", "Top picks", "Terms of use").
- No AI vocabulary ("seamless", "leverage", "enhance", "crucial", "robust", "showcase") and no stacked "-ing" clauses.
- Don't give things human verbs ("recommendations that explain themselves" was rewritten to "recommendations with reasons").
- US spelling ("favorite", "behavior"), the same as the paper.
- The mode names `Title-Based`, `Trait-Based` and `Combined` are logic keys in `1_Recommendation.py`; don't rename the option values. Difficulty values `low/medium/high` are engine inputs; the page shows them through `DIFFICULTY_LABELS` ("Light (BGG weight up to 2)" and so on).

**Legal pages**: same plain voice, but the meaning must stay exactly what the code supports (see "Legal pages" in Section 6). Bump "Last updated" when the wording changes (October 15, 2026 for the terms, December 23, 2026 for the privacy policy).

**Paper** (`Reports/paper.tex`): formal academic register with an active "we" voice, US spelling, no em dashes, no promotional or significance-inflating words. Every number, equation, table, citation key and label must survive a rewrite unchanged; the 2026-10-15 and 2026-11-28 passes checked this with a before/after diff. Don't claim anything about the explanations' usefulness or about gaps in the literature that the paper can't back up. Don't add claims about cited works beyond what the original sentence said.

**README.md / CLAUDE.md**: plain sentences, sentence-case headings, no em dashes, no bold-label bullet lists in the README. CLAUDE.md keeps its structured "What was wrong / Fix" bug entries, because those are reference fields rather than prose.

## Design rules (redesigned 2026-12-23)
The look is "the score track", the numbered path around a board game's board. It replaced the indigo and violet look from before. Keep these rules:

- **Colors**: a burgundy board (`#4a1029`, also the sidebar in both themes), cool gray pages with white panels in Light, plum black with a marigold accent in Dark. The five piece colors (red, blue, yellow, green, off-white) stand for rank 1 to 5; on Home they also mark the parts of a score. Don't use them for anything else. No gradients, no gradient text, no glass effects.
- **Type**: one typeface, Rubik, served by the app itself from `App/static` (`enableStaticServing`, `[[theme.fontFaces]]`). Nothing is loaded from Google Fonts. Its license (`OFL.txt`) has to stay beside the files.
- **Contrast**: every page passes WCAG AA (4.5:1 for normal text, 3:1 for large text and marks) in all four combinations of app theme × OS light/dark. Check new text with a contrast audit, not by eye, and count CSS `opacity` too: Streamlit draws captions at 60% opacity, which an audit of `color` alone misses (Bug 30).
- **Config**: `.streamlit/config.toml` holds the palette per theme, the font and `showSidebarNavigation = false`. Use the per-theme sections, never a top-level `[theme] base`, so Streamlit keeps following the visitor's OS. The live app reads the repo-root copy, so edit both (see "Deployment" in Section 4).
- **Keyboard**: Streamlit 1.68 has its own "Skip to main content" link; we only style it (`stSkipToContent`). Don't add a second one. Every control shows a 2px outline.
- **Icons**: no emoji. Page links use Material icons (`icon=":material/home:"`), the cards use the small SVGs in `theme._ICONS`, and the tab icon is `App/static/icon.png`.
- **Containers**: anything with widgets inside is a keyed `st.container`, styled through `[class*="st-key-…"]`. `panel_…` keys get the white panel. Settings go beside what they change, not in the sidebar.
- **Motion**: pieces travel along the track to their score, the squares on Home light up in turn and the pieces land, and buttons scale to 0.97 on press. Hover effects only apply with a mouse. `prefers-reduced-motion` turns the movement off. Don't add entrance animations to page sections.
- **Charts** (`pages/2_Analytics.py`): Altair, drawn with `st.altair_chart(..., width="stretch", theme=None)`. `theme=None` matters: Streamlit's chart theme follows the OS, so it would override the app's switch. Text is 12px at every width, histograms are binned in pandas first, long names truncate (full name in the tooltip), big counts use `~s` on the axis. Bars always start at 0; use dots (`hbar_chart(..., zero=False)`) when the axis can't.
- **Layout**: the main column is capped at 1160px. Below 1200px the Home board moves under the intro, below 1024px a card's reasons move under the game, and below 640px all columns stack. Fields that stack have to stay in a sensible order, so put them in rows of `st.columns`, not in long columns. Touch targets are 44px. Windows High Contrast mode gets borders on the pieces and squares.

## Python formatting
- 4 spaces indentation
- PEP8-compliant
- Keep functions reasonably short
- Avoid deeply nested logic

## Comment style
Explain WHY, not obvious WHAT.
```
GOOD: # Normalize popularity scores to prevent dominance
BAD:  # Add popularity score
```

---

# 6. Key features

## Recommendation modes

### 1. Title-Based
- Recall@10 0.0557, NDCG@10 0.0674 (Section 7, protocol v2)
- Uses TF-IDF description + mechanic/theme attribute similarity (averaged into `text_sim`) and MiniLM name+description embedding similarity
- Seed game → similarity scored against all 21K+ games, then the same-series cap
- Hybrid signal: `0.35 * text_sim + 0.35 * emb_sim + 0.10 * sentiment + 0.20 * popularity`

### 2. Trait-Based
- Exploratory mode (Recall@10 0.0580, NDCG@10 0.0605)
- Uses category, mechanic, family, publisher overlap scoring: `0.40 cat + 0.35 mech + 0.15 fam + 0.10 pub`, then `0.70 * score_trait + 0.15 * rating + 0.10 * log-votes + 0.05 * sentiment`
- Trait expansion: e.g. "strategy" → expands to ["economic", "puzzle", "tile placement", ...]
- Designed for exploratory discovery, not ranking

### 3. Combined
- Guided discovery; best of the three modes on every metric, significantly (Recall@10 0.0712, NDCG@10 0.0811)
- Outer-joins title similarity with trait filtering
- Final score: `0.65 * score_like + 0.35 * score_trait + 0.08 * rating + 0.04 * votes + 0.03 * sentiment`

## Difficulty filter
- Three levels: low (complexity ≤ 2.0), medium (2.0–3.0), high (> 3.0)
- Applied as a **post-processing step** in `_apply_difficulty_filter()` on ALL three paths
- Works correctly in Title-Based mode (see Bug Fixes section)

## Same-series cap (added 2026-10-01)
- Once the embedding matrix covered every game, pure similarity put a seed's own editions/expansions first (Ticket to Ride → six Ticket to Ride boxes; an Unlock! seed → six Unlock! boxes)
- `_cap_same_series()` keeps at most `MAX_PER_SEED_SERIES = 2` results per BGG series tag that a **seed** has. Series tags are `boardgamefamily` values starting with `Game:` (one game line, e.g. `Game: Catan`) or `Series:` (a publisher line, e.g. `Series: Unlock! (Space Cowboys)`); `Game:` alone would miss Unlock!
- Applied after ranking, before `head(top_n)`, on the two seeded paths (title-only, combined). The title candidate pool is `max(top_n * 10, 200)` so the cap can't starve the list
- Explainable: title mode now fills `matched_families` with the shared series tags, so the reason reads e.g. "Families: Game: Ticket to Ride (Official)"
- Like the difficulty filter, this is a post-ranking rule, not a score term. Keep it that way, and keep it inside `discover()` so Notebook 09 evaluates it

## Responsive design
The App/ Streamlit app supports:
- iOS / Android (≤640px): all columns stack vertically, reduced font sizes, 44px minimum touch targets, 16px input font to prevent iOS auto-zoom
- iPad / tablet (641–1024px): 2-column layouts maintained, reduced padding
- Laptop / Desktop (≥1025px): full layout

## Light / dark theme
The app starts in the visitor's own light or dark mode and has a switch in the sidebar. Both themes share every CSS rule and differ only in `theme._TOKENS`. The colors are under "Design rules" in Section 5.

## Custom 404 / not found
Streamlit's `pages/`-folder multi-page routing has a hard constraint: visiting an unrecognized URL always triggers Streamlit's own built-in banner ("Page not found. ... Running the app's main page.") before falling back to the Home page. Streamlit's router generates it itself, before any app code runs, and there is no public API (checked with Streamlit 1.52) to intercept or replace it for arbitrary unknown URLs without abandoning the `pages/` convention for `st.navigation` + manual routing (a much larger architecture change this project deliberately avoids, per "Prioritize simplicity").

Given that constraint, the app instead ships a **themed "Not Found" experience for in-app bad states**, not a router-level interceptor:
- `theme.render_not_found(title, message, show_links)`: a drawing of a track with a square missing and a message, optionally with links to the other pages
- `App/pages/3_Not_Found.py`: a real, standalone page using that component in full-page form (not in the sidebar)
- `App/pages/1_Recommendation.py`: the zero-results empty state uses the same component inline instead of a plain `st.info()`

## Per-page meta title / description
Each of the 6 pages (`App/app.py`, `pages/1_Recommendation.py`, `pages/2_Analytics.py`, `pages/3_Not_Found.py`, `pages/4_Terms_of_Use.py`, `pages/5_Privacy_Policy.py`) sets:
- **Meta title**: via `st.set_page_config(page_title=...)`, Streamlit's native, fully-supported way to set the real `<title>` tag. Already distinct per page.
- **Meta description**: via `theme.set_meta_description(text)`, called immediately after `st.set_page_config` on every page. Streamlit has **no public API** for `<meta name="description">`, so this adds it to the document head with a small script through `st.html(..., unsafe_allow_javascript=True)`. Until 2026-12-23 it used a zero-size `st.components.v1.html` iframe, which Streamlit has deprecated. The script contains only our own text; never pass visitor input to it. **Verified in-browser**: `document.title` and `document.querySelector('meta[name="description"]').content` were checked on the real top-level document for all 4 pages and update correctly per page.

If a new page is added, it must call both `st.set_page_config(page_title=...)` and `theme.set_meta_description(...)` right after it, with distinct, page-specific text for each.

## Loading states
Streamlit's default "running" indicator (top-right spinner icon) is easy to miss, so slow operations show an explicit, custom-worded spinner instead of relying on it:
- `App/pages/1_Recommendation.py`: `load_engine()` (`@st.cache_resource`) uses `show_spinner="Loading the recommender. The first load takes a few seconds..."` for the cold-start load of the CSR similarity matrices + metadata; each new search runs inside `with st.spinner("Finding games..."):`
- `App/pages/2_Analytics.py`: `load_games()` and `load_sentiment()` (`@st.cache_data`) use `show_spinner="Loading the game data..."` / `"Loading review sentiment..."`

**Verified in-browser**: screenshotted the app mid-load and caught both the cold-start spinner and the per-search spinner (on Get recommendations click) rendering correctly, with results still rendering normally afterward.

Root `app.py` (legacy single-page reference app) was **not** touched: it has no `App/`-style UI parity requirement (only `recommender.py` must stay synced, per Section 10), so it was left out of scope for this pass.

If a new slow operation (cached loader, heavy compute) is added, give it an explicit `show_spinner="..."` or wrap it in `st.spinner("...")` with page-specific wording rather than relying on Streamlit's default indicator.

## Legal pages
`App/pages/4_Terms_of_Use.py` and `App/pages/5_Privacy_Policy.py` are real, public-facing pages (indexed by search engines via their own meta title/description, like every other page; see "Per-page meta title and description" above). Their content was written to be **factually accurate for what this app actually does**, not generic boilerplate:
- No account creation, login, or persisted personal data, confirmed by reading the actual code (no database, no forms that write anywhere; the text and the last search on the Recommendation page live only in `st.session_state` for that session, on the server, and are gone when it ends)
- No fabricated legal claims: no specific open-source license is asserted (none is published in this repo), no compliance certifications, no invented contact email or entity name
- Both explicitly disclaim BGG affiliation and note recommendations are algorithmic, not advice
- Both link to the actual public GitHub repo (`github.com/FullyMed/My_Projects`) as the contact method, since no other public contact channel exists
- Both are linked from the sidebar on every page

**If the app's actual data handling changes** (e.g. a database, user accounts, or third-party analytics/cookies are added), both pages **must** be updated to match. The whole point is that they stay true to the code, not that they sound reassuring.

---

# 7. Evaluation results

Source: `Notebooks/09_Evaluation.ipynb` (evaluates the deployed `App/recommender.py`), saved to `Reports/notebook09_*.csv`. **Protocol v2**, run 2026-11-27 (Felix asked to redo the evaluation; the old 300-user protocol is described at the end of this section).

**Protocol v2 (accurate description):** ratings from `large_user_ratings.csv` on catalog games, one per user and game (18,712,428 ratings, 410,471 users; 67.8% are ≥ 7). A game is *liked* if rated ≥ 7 (BGG's "good"). Eligible users have ≥ 6 liked games and ≥ 3 liked games with a **unique name** (248,198 users); 773 catalog games share a name, and the engine takes seeds as titles, so seeds come only from the 20,858 unique-name games, which guarantees every seed resolves to the rated game (checked: all 2,000 users resolve). 2,000 users are sampled with RNG seed 2026; each user's 3 seeds are random liked unique-name games (`np.random.default_rng([2026, user_index])`), and **all** other liked games are targets (median 22, mean 47.9, min 3, max 876). The data has no timestamps, so the split is random. Trait query for Trait/Combined = the seeds' 2 most frequent categories + 2 most frequent mechanics. Every model returns 20 games excluding the seeds. Recall@K = hits / min(K, |T|) (Liang et al. 2018); IDCG uses min(K, |T|). 24.3% of targets are top-100 most-rated games (63.0% under the old protocol); 93.8% of users have at least one.

**Statistics:** 95% percentile bootstrap CIs over users (2,000 resamples); model comparisons use paired bootstrap differences, "significant" = the interval excludes zero.

**Main protocol** (`notebook09_summary_metrics.csv`, CIs in `notebook09_summary_ci.csv`). At K=10 the CI half-widths are ≤ 0.006, and 0.011 for popularity.

| Model | Recall@5 | NDCG@5 | Recall@10 | NDCG@10 | Recall@20 | NDCG@20 |
|---|---|---|---|---|---|---|
| Title-Based | 0.0728 | 0.0828 | 0.0557 | 0.0674 | 0.0470 | 0.0571 |
| Trait-Based | 0.0619 | 0.0643 | 0.0580 | 0.0605 | 0.0574 | 0.0577 |
| Combined | 0.0851 | 0.0946 | 0.0712 | 0.0811 | 0.0665 | 0.0733 |
| Popularity baseline | 0.2688 | 0.2793 | 0.2539 | 0.2636 | 0.2550 | 0.2555 |
| Content-only baseline | 0.0595 | 0.0685 | 0.0422 | 0.0533 | 0.0335 | 0.0436 |
| Title-Based, no sentiment | 0.0721 | 0.0825 | 0.0536 | 0.0659 | 0.0463 | 0.0565 |

A popularity top-10 hits at least one target for 75.6% of users; Combined for 42.0%, Title 34.8%, Trait 33.2%, Content-only 27.8%.

**Long tail** (`notebook09_longtail_metrics.csv` / `_ci.csv`): the same lists scored only on targets outside the 100 most-rated games, for the 1,975 users who have one (cut-off fixed before looking at results).

| Model | Recall@5 | NDCG@5 | Recall@10 | NDCG@10 | Recall@20 | NDCG@20 |
|---|---|---|---|---|---|---|
| Title-Based | 0.0459 | 0.0502 | 0.0366 | 0.0420 | 0.0320 | 0.0364 |
| Trait-Based | 0.0313 | 0.0313 | 0.0333 | 0.0319 | 0.0380 | 0.0332 |
| Combined | 0.0505 | 0.0549 | 0.0433 | 0.0475 | 0.0424 | 0.0439 |
| Popularity baseline | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| Content-only baseline | 0.0434 | 0.0489 | 0.0343 | 0.0402 | 0.0300 | 0.0347 |
| Title-Based, no sentiment | 0.0454 | 0.0500 | 0.0355 | 0.0412 | 0.0319 | 0.0361 |

**Paired differences at K=10** (`notebook09_paired_differences.csv`, paper Table IV; * = CI excludes zero):

| Comparison | Main Recall@10 | Main NDCG@10 | Long-tail Recall@10 | Long-tail NDCG@10 |
|---|---|---|---|---|
| Combined − Title | +0.0156* | +0.0137* | +0.0067* | +0.0055* |
| Combined − Trait | +0.0132* | +0.0206* | +0.0100* | +0.0156* |
| Title − Trait | −0.0024 | +0.0068* | +0.0033 | +0.0101* |
| Title − Content-only | +0.0135* | +0.0141* | +0.0023* | +0.0017* |
| Title − No sentiment | +0.0021* | +0.0014* | +0.0011* | +0.0008 |
| Popularity − Combined | +0.1826* | +0.1825* | −0.0433* | −0.0475* |

**Discovery measures of the top-10 lists** (`notebook09_discovery_metrics.csv`, paper Table V). Coverage = share of the 21,631 catalog games in at least one user's list; long-tail share = share outside the top 100 by `usersrated`; novelty = mean −log2((raters+1)/(users+1)); diversity = mean pairwise Jaccard distance of category + mechanic sets.

| Model | Coverage (games) | Long-tail share | Novelty (bits) | Diversity |
|---|---|---|---|---|
| Title-Based | 24.1% (5,216) | 0.917 | 8.96 | 0.799 |
| Trait-Based | 15.2% (3,285) | 0.810 | 6.67 | 0.698 |
| Combined | 22.9% (4,943) | 0.877 | 8.01 | 0.749 |
| Popularity baseline | 0.06% (13) | 0.000 | 2.32 | 0.917 |
| Content-only baseline | 25.2% (5,458) | 0.956 | 9.38 | 0.793 |
| Title-Based, no sentiment | 24.5% (5,302) | 0.919 | 9.00 | 0.796 |

**What the paper concludes from this:** popularity still wins accuracy by a wide margin; Combined is the best mode, significantly, on main and long-tail targets; Title vs Trait don't differ in Recall@10; the popularity term buys accuracy at the cost of novelty (content-only is least accurate and most novel); sentiment adds a small but significant gain (+0.002 Recall@10, about one extra hit per 50 users); the popularity lists are the most *diverse* (popular games span genres), and Trait is the least. Don't reframe any of this as a win over popularity.

**The old protocol (2026-10-01, replaced):** the first 300 users in `groupby` order, each user's first 3 ratings in file order as seeds and the next 3 held out, any rating relevant, no CIs. The file is sorted most-rated game first, so 63.0% of held-out games were top-100 games (Combined Recall@10 0.0367, popularity 0.2300). Before that, a Title Recall@10 of 0.2033 came from the 20-game embedding/sentiment bug (Bugs 14–15). Don't quote either set anywhere.

# 8. Current progress

## Completed

### Data pipeline
- EDA, preprocessing, and filtering pipeline all complete

### Recommendation engine
- Title-based, trait-based, and combined modes all complete
- Difficulty filter works correctly across all three modes

### Evaluation
- Recall@K and NDCG@K evaluation of the deployed engine, with popularity / content-only baselines, a no-sentiment ablation and a long-tail analysis (2026-10-01)
- 2026-11-27: protocol v2 (2,000 random users, random seeds, rating ≥ 7 relevant), bootstrap CIs, paired differences, and coverage / novelty / diversity measures (Section 7)

### Research paper
- IEEE paper structure complete
- 2026-10-01: methodology rewritten to match the code (per-mode formulas, real feature construction, sentiment sampling, post-ranking rules, accurate protocol); results, discussion and conclusion rewritten around the new numbers (popularity baseline wins the main protocol); the explanation table (Table I) now shows verbatim system output; PDF recompiled
- 2026-11-27: evaluation section rewritten for protocol v2. Tables: I explanations, II main results, III long tail, IV paired differences with CIs (a two-column `table*`; its source sits right after Table III so it's numbered IV and lands next to its text), V discovery measures. Fig. 2 has CI error bars. Related Work gained a paragraph on popularity bias in test sets and on novelty/diversity metrics; six references added (Cremonesi 2010, Steck 2011, Liang 2018, Vargas 2011, Ziegler 2005, Efron 1993). Abstract, discussion, limitations, future work and conclusion rewritten around the new numbers. The architecture figure is now `\columnwidth` (it was 6pt too wide). Compiles to 7 pages with no overfull boxes
- 2026-11-27 (later the same day, Felix said yes to the presentation fixes): Fig. 1 redrawn in TikZ (`Reports/images/architecture.tex`, vector, the paper's own font, one column; it shows the real pipeline: metadata and reviews → the five signals T, E, O, P/R/V, S → the three fixed-weight modes plus the user query → post-ranking rules → the explained list). The old `architecture.png` had an in-figure title, no embeddings or traits and listed evaluation as a pipeline stage. Added a "Data and Code Availability" section (GitHub folder, live demo, NB09 reproduces Section IV with a fixed seed, which data the repo holds) and cited both Kaggle sources in Dataset Description: Jesse van Elteren, "BoardGameGeek Reviews" (version 4, 2025: `games_detailed_info.csv`, `bgg-26m-reviews.csv`, the dated rank snapshots) and Jen Wadkins, "Board Game Database from BoardGameGeek" (version 4, 2022, CC BY-SA 3.0: `user_ratings.csv` = our `large_user_ratings.csv`, mechanics, themes, subcategories, `games.csv`). `\hypersetup{hidelinks}` removes the coloured link boxes; `\UrlBreaks` lets long URLs wrap (`xurl` isn't installed, and MiKTeX hung trying to install it, so don't add it). On 2026-11-28 the affiliation became "Asia University, Taichung, Taiwan". The author email is now his own student address (`live.asia.edu.tw`), replacing the personal Gmail; office addresses such as `csie@asia.edu.tw` were not used, since an author email must reach the author. Student accounts may close after graduation, so switch back to a personal address for any version published after then
- 2026-11-28: a second Humanizer + Stop Slop pass over the whole paper (Felix asked). It kept the formal "we" register and cut section-opening roadmap sentences, the unsupported "few systems combine..." gap claim, "the explanations are the system's main strength" (no user study backs it; the paper now says we did not measure how useful players find them), "X, not Y" contrasts, a duplicated normalization sentence, "Many platforms use this simple strategy" (now cites Cremonesi's popularity baseline) and stray adverbs. A script compared the before and after text: no number, citation, label, reference or equation was lost; the only additions are "0.70" (title mode's similarity weight, 0.35 + 0.35) and that one Cremonesi citation

### App
- Multi-page Streamlit app (`App/`) complete with Home, Recommendation, and Analytics pages
- Light/dark theme with full responsive design
- All major bugs fixed (see Bug Fixes section)
- Deployed live on Streamlit Community Cloud

---

## Known paper vs. code inconsistencies: resolved 2026-10-01

All three earlier inconsistencies are fixed in `Reports/paper.tex`:
1. **Weight mismatch**: the single `w1..w4` formula was replaced by the real per-mode formulas (title, trait, combined).
2. **Missing baseline results**: the results table (now Table II) has popularity and content-only baselines plus a no-sentiment ablation, and a long-tail table was added.
3. **Hand-written explainability example**: the explanation table (now Table I) reproduces the system's verbatim explanations (publisher lists abbreviated with "…").

The rewrite also fixed claims the code never supported: a "random holdout" of "positively rated" games, player count/complexity as traits, "no normalisation needed", and explanations mentioning sentiment/popularity. **Rule:** if the engine, the data or the protocol changes, update the paper in the same pass and re-run NB09.

---

## Explicitly NOT planned
- Full collaborative filtering architecture
- Industrial-scale personalization
- GNN recommendation systems
- Large-scale neural ranking pipelines

---

# 9. Bug fixes applied

## Bug 1: Difficulty filter silently ignored in Title-Based mode (`App/recommender.py`)
**What was wrong:** `has_trait` included `difficulty_label is not None`. When Title-Based mode was used with a difficulty filter and no trait terms, `build_type_candidates` was called with no categories/mechanics, produced all-zero trait scores, then the `score_trait > 0` guard emptied `trait_df`. The outer merge returned title results with no difficulty filtering applied.

**Fix:** Removed `difficulty_label is not None` from `has_trait`. Added `_apply_difficulty_filter()` method that is called as a post-processing step at the end of all three return paths in `discover()`.

## Bug 2: Crash on empty filtered dataset in Analytics page (`App/pages/2_Analytics.py`)
**What was wrong:** `_rating_hbar` guarded `x_pad` with `if len(ratings) > 0` but the next line called `ratings.min()` and `ratings.max()` unconditionally on a numpy array. When `df_rated` was empty (min_votes slider set too high), numpy raised `ValueError: zero-size array to reduction operation`.

**Fix:** Added an early-return guard at the top of `_rating_hbar`. If `ratings` is empty, displays an `st.info()` message and returns before any matplotlib calls.

## Bug 3: Fragile `"formatted" in locals()` pattern (`App/pages/1_Recommendation.py`)
**What was wrong:** At module level in Python, `locals()` equals `globals()`. The `"formatted" in locals()` check could find a stale `formatted` value from a previous execution context.

**Fix:** Initialized `formatted = None` at the top of the `if run_btn:` block. Replaced both `"formatted" in locals()` guards with `formatted is not None`.

## Bug 4: Dataframe height too small for few results (`App/pages/1_Recommendation.py`)
**What was wrong:** `height = min(400, 40 + 35 * len(formatted))` gave 75px for a 1-row result, too small to read.

**Fix:** `height = min(400, max(120, 40 + 35 * len(formatted)))` enforces a 120px floor.

## Bug 5: Root `recommender.py` out of sync with `App/recommender.py`
**What was wrong:** The root `recommender.py` still had `difficulty_label is not None` inside `has_trait` (Bug 1) and was missing the `_apply_difficulty_filter()` method entirely, 18 lines behind the fixed App copy.

**Fix:** Replaced root `recommender.py` with the canonical `App/recommender.py`. Both files are now identical. The rule in Section 10 (Keep App/ Self-Contained) still applies going forward.

## Bug 6: Deprecated `use_container_width` parameter across all app files
**What was wrong:** Streamlit 1.52 deprecated `use_container_width=True` in favour of `width='stretch'`, with removal set for after 2025-12-31. All 9 call sites across `App/pages/1_Recommendation.py`, `App/pages/2_Analytics.py`, and root `app.py` used the old parameter.

**Fix:** Replaced all `use_container_width=True` with `width='stretch'` across all three files.

## Bug 7: `scipy` missing from `App/requirements.txt`
**What was wrong:** `App/requirements.txt` only listed 5 packages and omitted `scipy`. The recommender loads scipy sparse CSR matrices via `joblib.load()` and calls `.getrow()` on them, so scipy is required at runtime. On Streamlit Cloud, scipy was only available as a transitive dependency of scikit-learn, making the deployment fragile and liable to break on future scikit-learn version changes.

**Fix:** Added `scipy` to `App/requirements.txt`.

## Bug 8: Fragile `"formatted" in locals()` pattern in root `app.py`
**What was wrong:** The same Bug 3 pattern (`"formatted" in locals()`) remained in root `app.py` (lines 457 and 510) and was never updated when Bug 3 was fixed in `App/pages/1_Recommendation.py`.

**Fix:** Added `formatted = None` initialization at the top of the `if run_btn:` block. Replaced both `"formatted" in locals()` guards with `formatted is not None`.

## Bug 9: Trait-only path in `discover()` missing `_apply_difficulty_filter()` post-processing call
**What was wrong:** The title-only and combined return paths in `discover()` both called `_apply_difficulty_filter()` as a post-processing step, but the trait-only path did not: difficulty filtering only happened inside `build_type_candidates()`, making the architecture inconsistent with the documented design.

**Fix:** Added `out = self._apply_difficulty_filter(out, difficulty_label)` before the `return` in the trait-only path in both `App/recommender.py` and root `recommender.py`. The call is safe (no double-filtering side effects) because `_apply_difficulty_filter()` returns the dataframe unchanged when `difficulty_label is None`, and the data is already filtered when it is set.

---

## 2026-10-01 fix pass (bugs 10–20)
Found by an engine stress test (17 normal and edge-case queries), driving the real app in a browser in both themes with the OS in both light and dark mode plus a 375 px mobile viewport, and a data audit of the processed files. Every item below was re-verified after the fix.

## Bug 10: Title-Based + difficulty filter returned fewer rows than requested (`App/recommender.py`)
**What was wrong:** The difficulty filter runs after ranking, on only the top `max(top_n * 5, 100)` title candidates. A narrow band far from the seed (e.g. "high" for Splendor) left 7 of 10 rows.

**Fix:** `discover()` uses a deeper pool, `max(top_n * 100, 2000)`, when `difficulty_label` is set. It's still a post-processing filter (Section 10 rule unchanged); the evaluation never sets a difficulty, so its numbers are unaffected.

## Bug 11: Result cards drew an empty box above their content (`App/pages/1_Recommendation.py`, root `app.py`)
**What was wrong:** `st.markdown('<div class="result-card">')` … `st.markdown('</div>')`: each `st.markdown` is its own element, so the div closed immediately (measured: all 5 `.result-card` divs had empty innerHTML) and the card styling applied to a thin empty bar.

**Fix:** Each card is `with st.container(key=f"result_card_{rank}")`; `theme.py` (and root `app.py`'s inline CSS) style `[class*="st-key-result_card_"]` with the same rules as `.result-card`.

## Bug 12: HTML injection through the 404 page's `?reason=` param (`App/theme.py`, `App/pages/3_Not_Found.py`)
**What was wrong:** `render_not_found()` put `message` into HTML unescaped, and `3_Not_Found.py` passes the URL's `?reason=` straight in. A crafted link rendered arbitrary markup on the live site; verified with an injected "Click to log in" link to an external domain. Streamlit stripped `onerror` handlers, but links and images got through.

**Fix:** `html.escape` on `icon`/`title`/`message`, whitespace collapsed (a blank line would otherwise end the HTML block and let Markdown links render), and `reason` capped at 200 chars. Re-verified with both an HTML payload and a `%0A%0A[link](url)` Markdown payload: both render as inert text.

## Bug 13: Text unreadable when the visitor's OS theme differs from the app's toggle (`App/theme.py`)
**What was wrong:** Streamlit colours its native widgets from its own base theme, which follows the OS/browser, not this app's Light/Dark radio. Light theme + OS dark mode: `st.warning` text was `rgb(255,255,194)` on pale yellow. Dark theme + OS light mode: sidebar title, every widget label, captions, slider ticks, metric values and links came out at a ~1.4:1 contrast ratio.

**Fix:** Both `_LIGHT_CSS` and `_DARK_CSS` now pin those colours explicitly, with per-kind alert colours via `[data-testid="stAlertContainer"]:has([data-testid="stAlertContent{Warning,Info,Error,Success}"])`. Button labels (markdown `<p>`s) are pinned to white in `_BASE_CSS` so the themes' paragraph colour can't bleed into the gradient buttons. A contrast audit script over every page, in all four theme × OS combinations, now reports nothing below 3:1 (since the 2026-10-20 design pass, the full WCAG AA thresholds: 4.5:1 for normal text). **Known cosmetic leftover:** `st.dataframe` draws on a canvas using Streamlit's base theme, so in a mismatched combination the table renders in the other theme's colours (still readable).

## Bug 14: Sentiment covered 20 games and measured confidence, not positivity (`Notebooks/02_Preprocessing.ipynb` → `02b_sentiment_full_coverage.py`)
**What was wrong:** NB02 read `nrows=500000` of `large_bgg-26m-reviews.csv`, which is sorted by game, so only 20 very popular games were scored. It also averaged the pipeline's `score`, which is the confidence in *whichever* label was predicted (a confidently negative review counted as ~0.99), so all 20 values sat at 0.965–0.975 and the Analytics page showed "100% positive".

**Fix:** `02b_sentiment_full_coverage.py` samples up to 10 random non-empty comments for every game (chunked, fits in 8 GB RAM), scores them with the same model (128-token truncation, length-sorted batches), converts to P(positive), and writes `sentiment_summary.csv` for games with ≥ 3 scored comments. Resumable via a checkpoint parquet.

## Bug 15: MiniLM embedding similarity covered only the same 20 games (`Notebooks/05_Modeling_Content_NLP.ipynb` → `05b_embeddings_full_coverage.py`)
**What was wrong:** NB05 embedded review comments from that same 500K-row slice, so `emb_topk_csr.joblib` had neighbours for 20 games only (380 non-zeros). With a 0.35 weight in title mode, those 20 popular games recommended each other regardless of the seed: Splendor + Azul returned Carcassonne, Catan, Pandemic, Ticket to Ride and 7 Wonders. The paper also described the embeddings as coming from descriptions.

**Fix:** `05b_embeddings_full_coverage.py` embeds every catalog game's `name + description` (HTML-unescaped) with all-MiniLM-L6-v2 and keeps each game's top 50 cosine neighbours, in the engine's exact row order.

## Bug 16: Notebook 09 evaluated a copy of the engine, not the deployed one
**What was wrong:** NB09 re-implemented the engine in notebook cells and computed popularity from `large_user_ratings.csv` rating counts, while the app uses `usersrated`. The published numbers didn't describe the deployed ranking.

**Fix:** NB09 now `import`s `App/recommender.py`. Same 300-user protocol (replaced by protocol v2 on 2026-11-27); adds popularity / content-only baselines and a no-sentiment ablation; regenerates `performance_chart.png` from the computed numbers instead of hard-coded ones.

## Bug 17: Notebook 07: `np.asfarray` and inflated NDCG
**What was wrong:** `np.asfarray` was removed in NumPy 2.0. `ndcg_at_k` computed the ideal DCG by sorting the *retrieved* relevance list, so one hit at rank 1 scored NDCG = 1.0 even with 20 held-out items (visible in `Reports/eval_metrics_results.csv`: Recall 0.15 with NDCG 0.97).

**Fix:** `np.asarray(rels, dtype=float)`; IDCG now comes from `min(n_relevant, k)`. NB07 is superseded by NB09 and was **not re-run**; a markdown cell at its top says its saved outputs and `eval_metrics_results.csv` predate the fix.

## Bug 18: UI examples that returned nothing (`App/pages/1_Recommendation.py`, root `app.py`)
**What was wrong:** The Families placeholder "Family Games" and the Publishers placeholder "CMON" match no BGG value (families are "Group: Name" strings; the publisher is "CMON Global Limited"), so following the examples gave zero results.

**Fix:** Placeholders are now `Components: Miniatures, Crowdfunding: Kickstarter` and `Asmodee, CMON Global Limited`; every placeholder example was verified to return results.

## Bug 19: Stale Streamlit 1.52 selectors in `App/theme.py`
**What was wrong:** `[data-testid="column"]` (the mobile column-stacking rule), `stDeployButton` and `stThumbValue` no longer exist in 1.52's DOM.

**Fix:** Retargeted to `stColumn` and `stAppDeployButton` (verified at 375 px: card metric columns stack full-width, no horizontal scroll). The `stThumbValue` selector was **removed**, not retargeted: its rule paints an indigo background with dark text, which would make the slider's value label unreadable on `stSliderThumbValue`.

## 2026-10-20 design pass (UI/UX Pro Max, taste-skill, Frontend Design, Emil Kowalski)
Found by a WCAG AA contrast audit (all pages, both themes, OS in both modes), keyboard tabbing, a 375px phone viewport and the four skills' checklists. Each fix was re-verified in the browser.
- **No visible keyboard focus** on inputs and selects: the themes' `!important` borders hid Streamlit's focus border. Added `--focus-ring` outlines.
- **Streamlit's red accent** on the theme radio, sliders and focus: set per-theme `primaryColor` in `.streamlit/config.toml`.
- **Invisible tab stop**: `set_meta_description()`'s zero-size iframe was focusable on every page. The script now sets `tabindex="-1"` and `aria-hidden` on its own frame, and also injects a skip link.
- **Light-theme contrast**: subtitles, captions, metric labels and slider ticks were `#64748b` on lavender (4.26:1), and placeholders `#94a3b8` on white (2.6:1). Now `#475569` and `#64748b`.
- **Cold-start spinner** was dark text on a near-black box (1.29:1) in Light theme with a dark-mode OS, because Streamlit paints the spinner over its own base colour. Pinned per theme.
- **Dark rim around text inputs** (and a light rim in the opposite case): Streamlit's outer input wrapper kept its base-theme background. Made it transparent.
- **Dark-theme dropdown chevrons** fell back to Streamlit's grey; now `#cbd5e1`.
- **Analytics charts unreadable on phones** (matplotlib images at 24% scale, ~5px labels): rebuilt in Altair (Felix chose this over tuning matplotlib). `App/requirements.txt` now lists `altair` explicitly and no longer lists `matplotlib`.
- **Home cards looked clickable but weren't**: they're now keyed containers with real page links, equal height, links aligned.
- **Emoji used as icons** in titles, cards, result cards and page links: replaced with SVG / Material icons.
- (The 2026-12-23 redesign replaced the look these fixes were made for.)
- **"Try an example" wrapped onto two lines** in its narrow column: the button now sizes to its label.
- **Results order and table**: "Top picks" cards now come before the full table, which uses plain column names ("Match score", "BGG rating", "Why") with number formats and no index column.
- Smaller polish: 1180px max content width, `tabular-nums`, `text-wrap: balance`, press feedback with reduced-motion support, mouse-only hover, a forced-colors fallback for gradient text, 44px touch targets for page links.

## Bug 20: Smaller engine and page fixes
- **Silent title resolution:** titles resolve by exact name, then by substring (most-voted match), and unmatched titles were silently dropped. The page now shows "typed → matched" for every seed and warns about unmatched ones (`describe_seed_matches()` in `1_Recommendation.py`).
- **Expanded traits listed case duplicates** ("Strategy … strategy"): `expand_traits()` now de-duplicates case-insensitively (`_dedupe_casefold`). Scoring was already case-insensitive, so rankings are unchanged.
- **Title-mode explanations were lowercase** while trait-mode ones were Title Case: `recommend_by_titles()` now reports matched values in the catalog's own spelling (`_seed_values` / `_meta_overlap`).
- **Combined mode excluded seeds by typed name only:** it now also excludes the resolved seed ids. This is defensive: a leak into the top 20 was *not* reproducible even with the old code, because title-similarity scores always outrank trait-only rows.
- **pandas FutureWarning** (`fillna` downcasting on the object-dtype `score_like` of an empty title result): coerced with `pd.to_numeric` first.
- **Analytics "Most Reviewed Games"** actually charts `usersrated`: renamed "most-rated games".

## 2026-12-17 fix pass (bugs 21-25, committed and pushed in `a535356`)
The engine's output is unchanged for exact titles: 180 reference searches gave byte-identical results before and after, so the paper's numbers still hold (Notebook 09 only looks up exact, unique names).

- **Bug 21: every second edit to a text box was lost** (`1_Recommendation.py`, root `app.py`). Typing "Catan" and then changing it to "Catan, Azul" snapped back to "Catan". The boxes passed `value=st.session_state[...]`, and a changing `value=` makes Streamlit build a new widget. They now use `key=` (`remembered_text_input()`), which also keeps the text when the visitor opens another page. Never pass a changing `value=` to a widget.
- **Bug 22: title search needed exact punctuation and accents.** "Ticket to Ride Europe" and "Brass Birmingham" found nothing, and "orleans" picked New Orleans Big Band. `search_titles()` now tries, in order: the exact name, the name without accents and punctuation (`fold_text`), BGG's `alternate` names ("The Settlers of Catan" gives Catan; translated names work too), a substring, then whole words without punctuation.
- **Bug 23: terms with a comma couldn't be searched**, including "Deck, Bag, and Pool Building" (760 games). `split_titles()` / `split_traits()` keep the commas of known names.
- **Bug 24: traits BGG doesn't have were ignored without a word.** The page now names them and suggests the closest term ("deck building" gives Deck, Bag, and Pool Building), and does the same for titles ("carcasonne" gives Carcassonne). Unknown traits are left out of the search.
- **Bug 25: 499 games with no complexity votes counted as Light.** BGG stores 0 for them; the engine and Analytics now read 0 as unknown.
- Analytics logged a traceback on every run because Streamlit can't hash a column of lists; `top_values()` now takes the raw column.
- Added `tests/test_search.py` (13 tests for the engine's input handling and the page): `.venv\Scripts\python.exe -m unittest discover tests`. Run it after any change to `recommender.py` or `1_Recommendation.py`; it also checks that the two engine copies are identical.

## 2026-12-23 fix pass (bugs 26-37, committed and pushed)
The engine's rankings are unchanged for exact titles: 60 reference searches gave the same ids, scores and reasons before and after, and 120 saved Notebook 09 lists (40 users in 3 modes) came out identical, so the paper's numbers still hold. The tests went from 13 to 29, and the new ones failed on the old code first.

- **Bug 26: every search on the live app failed** ("Something went wrong on our side" instead of the results; confirmed live on 2026-12-23). `App/requirements.txt` pinned seven packages but not the ones they pull in. A Cloud rebuild installed pyarrow 27, which needs numpy 2, next to the pinned numpy 1.26.4. **Fix:** every package is pinned, pyarrow at 25.0.1, and a test fails if a line isn't pinned.
- **Bug 27: old packages with known security problems.** Streamlit went from 1.52.2 to 1.68.0 and Pillow from 12 to 13.0.0. Streamlit 1.68 changed its widgets' HTML, so the selectors in `theme.py` were rewritten, and `st.components.v1.html` (deprecated) became `st.html`.
- **Bug 28: results vanished** after any sidebar change or a visit to another page. **Fix:** the last search is kept in `st.session_state`.
- **Bug 29: Enter in a text box didn't search.** **Fix:** the boxes are in a form.
- **Bug 30: display problems.** Text boxes were cut off at the bottom, captions failed WCAG AA because of 60% opacity, card text touched the bottom edge, divider lines and the "?" icon disappeared when the app theme and the OS mode differed, chart value labels were cut off, and long reasons stopped in the middle of a word. **Fix:** all in `theme.py` and the two pages.
- **Bug 31: one- and two-letter titles matched random games** ("a" gave Pandemic). **Fix:** partial matches need 3 characters (`MIN_PARTIAL_CHARS`). Exact short names (Go, Ra, UNO) still work.
- **Bug 32: a trait typed in the wrong box was only called unknown.** **Fix:** `locate_trait()` names the right box. "co-op" and "coop" work under Mechanics.
- **Bug 33: boxes the chosen mode ignores looked usable.** **Fix:** they're disabled and keep their text. The search summary now lists families and publishers too.
- **Bug 34: the error log could contain what a visitor typed.** **Fix:** it records the error type and the code location only. The privacy policy now also says the search is kept for the session.
- **Bug 35: 02b and 05b didn't run on this laptop** (they forced offline mode with no model downloaded), and they reused a cache even if the texts had changed. **Fix:** offline mode is gone, and a `.sha256` file ties each cache to its texts. 60 fresh embeddings and 60 fresh sentiment scores match the shipped data.
- **Bug 36: re-running Notebook 05 or 06 would have overwritten the good data** with the 20-game version from Bugs 14 and 15. **Fix:** Notebook 05 saves `emb_topk_csr_20games.joblib`, and Notebook 06 stops and points to 02b.
- **Bug 37: `Requirements.txt` didn't match the environment** (numpy 2.3.5, a wrong `surprise` package, a Windows-only package with no marker), and the root `app.py` only worked from its own folder. **Fix:** both.

Improvements in the same pass: result cards with year, players, time, weight and a BGG link; a BGG link column in the table; headings that screen readers recognize; less memory (the engine and Analytics read only the columns they use, about 120 MB less for the game data); 60 fixed searches went from 59 s to 24 s, because reasons are written only for the games returned; and a GitHub Actions workflow that installs the Cloud packages and runs the tests (repo root, `.github/workflows/boardgames-analyzer.yml`).

## 2026-12-23 redesign (not committed yet)
Felix asked for better designs, right after the fix pass. All six pages got a new look (Impeccable, taste-skill and Emil Kowalski skills; rules under "Design rules" in Section 5). The engine, the rankings, the page URLs and what the app does with data didn't change, so the paper still holds.

What's new for a visitor: a board on Home with a real search on it, a score track above the results that shows how close the scores are, one search box instead of settings in the sidebar, reasons grouped by kind, and a sidebar with proper names and the open page marked.

Problems it fixed on the way:
- The sidebar called Home "app" and listed "Not Found" as a page.
- The app started in Light for everybody. It now starts in the visitor's own mode, which also makes the results table match.
- The mode, difficulty and number of results were lost after a visit to another page.
- On phones the optional Families box came before Mechanics.
- The highest-rated chart used bars on an axis that starts near 8, so 8.51 looked several times as big as 8.01. It uses dots now.
- Keyboard users got two "Skip to main content" links, ours and Streamlit's.
- At 320px, "Press Enter to submit form" covered the text in the box.

Checks: 34 tests; a contrast audit of five pages (Terms and Privacy share one layout) in all four theme and OS combinations, with the dropdown list and tooltip open; keyboard; reduced motion; 320, 375, 768, 1024 and 1920px; and a run from the repo root, the way Cloud starts the app. Not tried on a real phone, and Windows High Contrast wasn't tested.

---

# 10. Important rules for Claude Code

## ALWAYS DO

### Maintain project identity
Always preserve:
- Explainable recommendation logic
- Lightweight, discovery-oriented architecture
- Multi-mode design (title, trait, combined)

### Prioritize simplicity
Prefer readable, interpretable, modular solutions. Avoid unnecessary ML complexity.

### Preserve research coherence
Any modification must align with existing methodology, evaluation logic, and research claims. Do not introduce claims unsupported by the evaluation results.

### Keep recommendations explainable
Avoid black-box-only logic. The `make_reason()` method and matched field display must remain functional.

### Preserve the difficulty filter architecture
`difficulty_label` must remain a post-processing filter (`_apply_difficulty_filter`), NOT part of `has_trait`. Do not revert to the old pattern where it was included in `has_trait`.

### Keep App/ self-contained
`App/recommender.py` is a self-contained copy of the engine. Any changes to root `recommender.py` must also be applied to `App/recommender.py` (or vice versa). Always instantiate the engine with `base_path=str(PROJECT_ROOT)` using `Path(__file__)` resolution so it works from any working directory.

`App/requirements.txt` is the Streamlit Cloud deployment manifest. If new imports are added to `App/recommender.py` or any page file, update `App/requirements.txt` too, or the live app will break silently if a dependency is missing.

**Pinned versions (2026-10-24, extended 2026-12-23):** every package the app installs, direct or indirect, is pinned with `==` in `App/requirements.txt` to the version in the local `.venv` (Python 3.11.9): streamlit 1.68.0, pandas 2.3.3, numpy 1.26.4, scikit-learn 1.8.0, scipy 1.16.3, altair 6.0.0, joblib 1.5.3. `joblib` was added then because `recommender.py` imports it directly; before, it only arrived through scikit-learn. A `pip install --dry-run --only-binary=:all:` for Linux x86_64 resolves the set on Python 3.11 and 3.12, but **fails on 3.13** (numpy 1.26.4 has no 3.13 wheels), so the Cloud app must run Python 3.11 or 3.12. `pyarrow` stays at 25.0.1 for the same reason: 26 and later need numpy 2. When adding or upgrading a package, install it in the venv, test the app, then pin that exact version here, together with anything new it pulls in.

---

## NEVER DO

### Never turn this into Netflix-scale architecture
Do not introduce deep recommender architectures, massive collaborative filtering pipelines, or overcomplication.

### Never introduce unsupported research claims
Do not claim SOTA performance or superiority over industrial systems.

### Never break explainability
Explainability is a core contribution. Keep `make_reason()` and matched field outputs working.

### Never reintroduce the difficulty filter bug
Do not add `difficulty_label is not None` back to `has_trait` in `discover()`. The difficulty filter must be applied as a post-processing step on all three return paths.

### Never add random dependencies
Keep dependencies lightweight and justified.

---

# 11. Known research limitations

### All modes lose to popularity offline
Even under protocol v2 (random split, rating ≥ 7, only 24.3% of targets in the top 100), every mode is far below the popularity baseline (best mode Combined: Recall@10 0.071 vs 0.254), because almost every user likes some blockbusters. On long-tail targets the popularity baseline gets 0 while Combined gets 0.043. The paper reports this candidly. Don't reframe it as a win.

### Trait-Based recommendation weakness
Trait-based mode is positioned as an exploratory filtering tool, not a strong ranking model (Recall@10 0.058, lowest NDCG@10 and lowest diversity of the three modes). In the evaluation its traits come from the seeds, not from a real user. Acknowledged in the paper.

### Sentiment is sampled and adds little value
At most 10 comments per game are scored, so per-game values are noisy. Under protocol v2 removing sentiment lowers Title Recall@10 by 0.002 (CI 0.001–0.003): significant but small (Section 7).

### Name in the embedding text
`05b` embeds `name + description`, so similarly-named games get a small boost (Gloomhaven → "Fairytale Gloom"; catan → Catan editions). Embedding the description alone would remove it (≈25 min rebuild + NB09 re-run).

### No personalization
The system does not maintain user profiles, implement collaborative filtering, or learn long-term user preferences. This is intentional given the project scope.

### Offline only, no CF baseline
Since 2026-11-27 the evaluation has bootstrap CIs and paired tests over 2,000 users, so significance is covered. What's still missing: a user study (the paper's main claim is about discovery and explanations), a collaborative filtering baseline, and a cold-start test on games with few ratings. The split is random because the ratings carry no timestamps.

### Explainability trade-off
The project intentionally prioritizes transparency and interpretability over raw recommendation optimization. This means Recall@K scores are lower than a pure CF system would achieve.

---

# 12. Open items / notes for next session

## First thing to do
The 2026-12-23 fix pass is live: a search on https://boardgamediscovery.streamlit.app/ worked the same day. The redesign from that day isn't committed yet. After the push:
1. Open the live app and check that the text is in Rubik (round corners on the letters). If it isn't, the repo-root `.streamlit/config.toml` wasn't picked up; reboot the app from the Community Cloud dashboard.
2. Check that the "BoardGames Analyzer" run under the repo's Actions tab is green.

Known and left alone:
- The results table follows the visitor's OS theme, because Streamlit draws it on a canvas. The app starts in the same mode, so they only differ after someone uses the switch.
- Pillow 13.0.0 has one advisory with no fixed release yet (CVE-2026-137940). The app never opens an image from a visitor. Update Pillow when a fix is out.
- The app hasn't been tried on a real phone, only at phone widths in a desktop browser.

Carried over from the 2026-09-18 → 2026-09-29 work adding the 404 page, per-page meta tags, loading states, and legal pages. Nothing here is blocking. Read it before starting new work so it isn't re-litigated or silently forgotten.

## Legal pages need real info if this ever goes beyond a portfolio project
`App/pages/4_Terms_of_Use.py` and `App/pages/5_Privacy_Policy.py` (see Section 6, "Legal pages") currently say:
- No specific software license is published for this repo
- Contact is "via the project's GitHub repository" (`github.com/FullyMed/My_Projects`). There's no dedicated email, because none was provided and a personal email wasn't published to a public, search-indexable page without being asked first
- "Last updated" is a **hardcoded string** in both files (October 15, 2026 for the terms, December 23, 2026 for the privacy policy). Bump it manually if either page's content changes

If Felix ever wants a real license (MIT, etc.) or a dedicated contact email on those pages, both files need editing directly (search for "6. Source Code" / "8. Contact").

## `3_Not_Found.py`'s `?reason=` query param is unused
The page reads an optional `?reason=` query param to customize its message, but nothing in the app currently links to it with that param set, because no internal deep-linking feature exists yet to drive it. It's dormant, ready for a future feature (e.g. linking to it from a bad game-ID lookup), not broken.

## Root `app.py` intentionally lacks the newer UX features
The legacy single-page `app.py` / `recommender.py` at the project root do **not** have: the 404 page, `set_meta_description`, or loading-state spinners. Only `recommender.py`'s logic is required to stay synced with `App/recommender.py` (Section 10). If UI parity there is ever wanted, those three features would need to be ported manually; this was a deliberate scope decision each time, not an oversight.

## Image compression: considered and declined (2026-09-29)
The app's only image is its small tab icon, `App/static/icon.png` (every chart is drawn live, with Altair since 2026-10-20). The only PNGs in the repo are `Reports/images/architecture.png` (468K, no longer used since Fig. 1 became TikZ on 2026-11-27) and `performance_chart.png` (116K), used solely in the LaTeX paper build, together under 600K with zero effect on the deployed app. Don't re-suggest this unless static images are actually added to the app later.

## Suggested next improvements (offered to Felix 2026-10-01, not yet approved)
1. ~~Pin `App/requirements.txt`~~: **done 2026-10-24** (see "Pinned versions" in Section 10).
2. ~~Bootstrap confidence intervals~~: **done 2026-11-27** (protocol v2, Section 7).
3. ~~Trim publisher lists in explanations~~: **done 2026-12-23** on the result cards. The engine's own reasons still list every publisher, because the paper quotes them.
4. **Embed description only** in `05b` (removes the name-similarity boost).
5. ~~Require 3 or more characters for the substring title fallback~~: **done 2026-12-23** (Bug 31).
6. ~~A second, less popularity-biased protocol~~: **done 2026-11-27**; it replaced the old one rather than sitting beside it (Section 7).
7. **Delete the legacy root `app.py` / `recommender.py`?** Felix's call.

## Live app check (done 2026-10-26)
The live app is **https://boardgamediscovery.streamlit.app/** (the app itself is served at `/~/+/`, which is handy for reading the page without Cloud's outer frame). Checked on 2026-10-26 after the pinned `App/requirements.txt` was pushed (`4596885`):
- It starts, and Home shows the "21.5K games with review sentiment" stat. The pinned packages installed, so the Cloud app runs Python 3.11 or 3.12.
- Title mode works: Splendor + Azul returns Azul: Summer Pavilion, Azul: Queen's Garden, Sultaniya, Maharani and DuCo, so similar tile-laying games rather than blockbusters, with the series cap holding Azul to 2.
- Trait mode works: "Horror" expands to cooperative game and hidden movement and returns Nemesis, Arkham Horror: The Card Game, Mansions of Madness, Eldritch Horror and Horrified.
- Analytics draws 8 Altair charts with no errors, and the sentiment chart shows a real spread over 21,510 games (mean 0.584).
- **Streamlit's red accent was back on the live app** (fixed and confirmed live on 2026-10-26, pushed in `6dd3f3e`). The theme radio dot and the slider tracks are `rgb(255, 75, 75)` (Streamlit's default red); the slider thumbs are indigo only because `theme.py` styles them. Cause: on Community Cloud the working directory is always the repo root, and Cloud reads only `.streamlit/config.toml` at the repo root ([Streamlit docs, "File organization"](https://docs.streamlit.io/deploy/streamlit-community-cloud/deploy-your-app/file-organization)). This project's `.streamlit/config.toml` is in `Data_Science/BoardGames_Analyzer/`, so Cloud never sees it; locally it works because the app starts from the project folder. The same applies to its `[server]`/`[client]` settings, so the live app runs with Streamlit's defaults there (including `client.showErrorDetails`). Fix (Felix said yes on 2026-10-26): a copy now sits at the repo root's `.streamlit/config.toml`. No other Streamlit app is in the repo, so it only affects this one. Run from the repo root, the venv's Streamlit reads `theme.light.primaryColor = #4f46e5`, `theme.dark.primaryColor = #818cf8` and `client.showErrorDetails = False` from that file. **Confirmed live after the push** (no reboot was needed): with the OS in light mode the theme radio dot and the slider tracks are `rgb(79, 70, 229)` (`#4f46e5`), and with the OS in dark mode they're `rgb(129, 140, 248)` (`#818cf8`). If a later config change doesn't show up live, reboot the app from the Community Cloud dashboard.

---

# Final development philosophy

This project should remain:
- Explainable, modular, and lightweight
- Research-oriented and academically honest
- Discovery-focused, not precision-optimized

The goal is a coherent, interpretable, practically usable recommendation framework suitable for undergraduate research, portfolio presentation, and explainable discovery-oriented recommendation, not an imitation of industrial recommender systems.
