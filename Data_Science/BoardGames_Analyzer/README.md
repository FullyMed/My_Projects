# BoardGames Analyzer

A board game recommender that tells you why it picked each game. I built it as an undergraduate data science research project, with a Streamlit app and an IEEE-style paper.

You can start from games you already like, from traits you want (co-op, tile placement, horror), or from both. Each suggestion lists the categories, mechanics, families and publishers it shares with what you asked for.

---

## What's in the app

- Three ways to search: Title-Based, Trait-Based and Combined.
- A reason on every result, plus the component scores. The page also shows how far apart the scores are, and which catalog game each typed title matched, so a typo can't quietly pick the wrong seed.
- A review-sentiment signal: DistilBERT SST-2 scored up to 10 random review comments per game.
- A Data charts page with interactive Altair charts of the data (ratings, complexity, top games, common mechanics and categories, releases per year). They stay readable on a phone and show details on hover.
- Light and dark themes (it starts in your computer's own mode), a layout that works on phones, tablets and desktops, and loading spinners for the slow steps.
- Keyboard friendly: a skip link on every page and a visible outline on every control. Every page passes a WCAG AA contrast check in both themes, whether your computer is in light or dark mode.
- A themed 404 page, a distinct title and meta description on every page, and Terms of use and Privacy policy pages linked from the sidebar.

---

## How well it works

| Mode | Signal | Recall@10 | NDCG@10 | Recall@10, long tail | Catalog coverage |
|---|---|---|---|---|---|
| **Title-Based** | TF-IDF + MiniLM embeddings + sentiment + popularity | 0.056 | 0.067 | 0.037 | 24.1% |
| **Trait-Based** | Category / mechanic / family / publisher overlap | 0.058 | 0.061 | 0.033 | 15.2% |
| **Combined** | Title similarity + trait filtering (hybrid) | **0.071** | **0.081** | **0.043** | 22.9% |
| *Popularity baseline* | Most-rated games, ignoring the seeds | *0.254* | *0.264* | *0.000* | *0.06% (13 games)* |
| *Content-only baseline* | Title mode without sentiment and popularity | *0.042* | *0.053* | *0.034* | *25.2%* |
| *Title-Based, no sentiment* | Ablation | *0.054* | *0.066* | *0.036* | *24.5%* |

Notebook 09 picks 2,000 BoardGameGeek users at random. For each one, three games they rated 7 or higher are the query, and every other game they rated 7 or higher counts as a hit. Each number comes with a 95% bootstrap confidence interval, and model comparisons are paired tests.

The popularity baseline still wins on accuracy by a wide margin. Only about a quarter of the liked games are top-100 hits, but almost everyone likes a few of them, so the same ten popular games score for most users. Combined is the best of the three modes, and its lead over the other two is statistically significant.

The long-tail column counts only liked games outside the top 100. There, popularity scores zero and the three modes find some. Across all 2,000 users the modes recommend thousands of different games, mostly outside the top 100, while the popularity baseline shows the same 13. That fits what the app is for: explainable discovery beyond the obvious picks. Sentiment adds a small, statistically detectable gain.

The full tables (all cut-offs, intervals, novelty and diversity) are in `CLAUDE.md` Section 7 and in the paper. Older versions of this README showed other numbers from earlier protocols and a data bug; they're withdrawn.

---

## Project structure

```
BoardGames_Analyzer/
│
├── App/                            ← Multi-page Streamlit app (main)
│   ├── app.py                      ← Home / landing page
│   ├── recommender.py              ← BoardGameDiscoveryEngine class
│   ├── theme.py                    ← The look: colors, CSS, sidebar, score track, chart colors
│   ├── static/                     ← Rubik font files with their license, tab icon
│   └── pages/
│       ├── 1_Recommendation.py     ← Recommendation page
│       ├── 2_Analytics.py         ← Data charts
│       ├── 3_Not_Found.py         ← Themed "not found" page
│       ├── 4_Terms_of_Use.py      ← Terms of use
│       └── 5_Privacy_Policy.py    ← Privacy policy
│
├── Notebooks/
│   ├── 01_Data_Inspection.ipynb
│   ├── 02_Preprocessing.ipynb
│   ├── 02b_sentiment_full_coverage.py   ← Builds sentiment_summary.csv
│   ├── 03_EDA.ipynb
│   ├── 04_Modeling_CF.ipynb
│   ├── 05_Modeling_Content_NLP.ipynb
│   ├── 05b_embeddings_full_coverage.py  ← Builds emb_topk_csr.joblib
│   ├── 06_Hybrid_Model.ipynb
│   ├── 07_Evaluation_Metrics.ipynb
│   ├── 08_Discovery_Engine.ipynb
│   └── 09_Evaluation.ipynb
│
├── Dataset/
│   ├── Raw/                        ← games_detailed_info.csv, reviews, ratings
│   └── Processed/                  ← Precomputed similarity matrices, sentiment
│
├── Reports/
│   ├── paper.tex                   ← IEEE research paper
│   ├── paper.pdf
│   ├── references.bib
│   └── images/
│
├── tests/                          ← Engine, page and project checks (unittest)
├── app.py                          ← Original single-page app (root)
├── recommender.py                  ← Original engine (root)
└── Requirements.txt
```

---

## Getting started

### What you need

- Python 3.11 or 3.12. The pinned numpy (1.26.4) has no build for 3.13 or newer, and the pinned scipy needs 3.11 or newer.
- For development: everything in `Requirements.txt`
- For the Streamlit Cloud deployment: `App/requirements.txt`, the packages the app needs (streamlit, pandas, numpy, scikit-learn, scipy, altair, joblib) and everything they pull in, each pinned to the version the app was tested with

### Install

```bash
# Clone the repository
git clone <repo-url>
cd BoardGames_Analyzer

# Create and activate a virtual environment
python -m venv .venv

# Windows
.\.venv\Scripts\activate

# macOS / Linux
source .venv/bin/activate

# Install dependencies
pip install -r Requirements.txt
```

### Run

```bash
# Multi-page app (recommended)
streamlit run App/app.py

# Original single-page app
streamlit run app.py
```

Then open `http://localhost:8501` in your browser.

### Test

```bash
python -m unittest discover tests
```

There are 34 tests. They load the real data files and take about 30 seconds. They cover the search box handling, every page of the app, the example on Home (it has to match what the engine returns), and a few project rules: both engine copies are the same, both config files match, the font files are there, and every app package is pinned.

GitHub Actions runs the same tests on Linux after every push that touches this project (`.github/workflows/boardgames-analyzer.yml` in the repository root). It installs only `App/requirements.txt`, the way Streamlit Cloud does, so a package that breaks the app fails there too.

---

## Deployment

The live app is at https://boardgamediscovery.streamlit.app/. It runs on Streamlit Community Cloud from `App/app.py` in this repository.

Cloud starts the app from the root of the repository, so it only reads a `.streamlit/config.toml` placed there. That's why the repository root has a copy of this project's `.streamlit/config.toml` (the colors, the font and the security settings). The copy in this folder is for local runs. The two files need to stay the same, so change both together.

Streamlit Cloud installs the packages in `App/requirements.txt`. Every package is pinned to an exact version, including the ones that other packages pull in, so a rebuild installs the same set every time. That matters: until December 23, 2026 only the main seven were pinned. Cloud rebuilt the app with a newer pyarrow that needs numpy 2, and every search on the live app failed. The pinned numpy (1.26.4) doesn't support Python 3.13, so the app needs Python 3.11 or 3.12 on Cloud. The three precomputed similarity matrices (`desc_topk_csr.joblib`, `content_topk_csr.joblib`, `emb_topk_csr.joblib`) are in the repository, and the app loads them at startup, so there's no build step.

---

## Dataset

All data comes from public [BoardGameGeek (BGG)](https://boardgamegeek.com/) datasets.

| Dataset | Details |
|---|---|
| Game metadata | 21,631 board games with descriptions, mechanics, categories, complexity |
| User ratings | 18.7 million ratings on those games |
| User reviews | ~26 million ratings with optional comments; the sentiment step samples up to 10 comments per game |

### Precomputed files

The app needs these files from `Dataset/Processed/`:

| File | Description |
|---|---|
| `desc_topk_csr.joblib` | TF-IDF description similarity (sparse CSR matrix) |
| `content_topk_csr.joblib` | Mechanic / theme / subcategory similarity (sparse CSR matrix) |
| `emb_topk_csr.joblib` | MiniLM (all-MiniLM-L6-v2) name + description embedding similarity (sparse CSR matrix), built by `Notebooks/05b_embeddings_full_coverage.py` |
| `sentiment_summary.csv` | Per-game mean probability that a review is positive (DistilBERT SST-2), built by `Notebooks/02b_sentiment_full_coverage.py` |

---

## How it works

### The scores

Each mode has its own fixed weights. Every signal is min-max normalized to 0–1 first.

```
Title-Based:  0.35 × keyword similarity (TF-IDF description + mechanics/themes, averaged)
            + 0.35 × semantic similarity (MiniLM embeddings)
            + 0.10 × sentiment
            + 0.20 × popularity (number of ratings)

Trait score:  0.40 × category overlap + 0.35 × mechanic overlap
            + 0.15 × family overlap   + 0.10 × publisher overlap
Trait-Based:  0.70 × trait score + 0.15 × rating + 0.10 × log(votes) + 0.05 × sentiment

Combined:     0.65 × Title-Based score + 0.35 × trait score
            + 0.08 × rating + 0.04 × log(votes) + 0.03 × sentiment
```

For keyword and semantic similarity, the engine stores each game's 50 nearest neighbours in three spaces: description TF-IDF, mechanic/theme/subcategory vectors, and all-MiniLM-L6-v2 embeddings of the game's name and description.

Trait overlap is the share of your requested categories, mechanics, families and publishers that a game has. Broad words expand into related BGG terms, so "strategy" also searches categories like Economic and mechanics like Hand Management.

Sentiment is the average chance that a review is positive, over up to 10 random comments per game. Games with fewer than 3 scored comments get the overall average.

Popularity is the min-max normalized number of user ratings. The Trait-Based and Combined modes also add the Bayes average rating.

### After ranking

Two rules run after the scores, so neither one changes a score.

The difficulty filter keeps games in the band you choose:

| Level | BGG average weight |
|---|---|
| Light | ≤ 2.0 |
| Medium | 2.0 – 3.0 |
| Heavy | > 3.0 |

The same-series cap allows at most 2 results from any BGG series a seed game belongs to. Without it, Ticket to Ride returns six Ticket to Ride editions. The explanation names the shared series.

---

## App pages

### Home
A board with a real search on it: two games you might like, and the three best matches standing on a score track. Below it are the parts of a score and the size of the dataset.

### Find games
Pick how to search (Combined, Title-Based or Trait-Based) and a difficulty, then type one or more games (comma-separated), traits, or both. Accents and punctuation don't matter ("orleans", "brass birmingham"), and BGG's alternate names work too. Boxes the chosen mode doesn't use are grayed out and keep their text. Press Enter or "Get recommendations" to search.

The page shows which game each typed title matched and warns you about titles or traits it couldn't find, with the closest match. If a trait is in the wrong box, the page tells you which box to try.

The score track shows every result as a piece on the square of its match score, so you can see if the first pick is far ahead or the top five are nearly tied. Below it are the top 5 with the year, players, playing time, weight, the traits they share with your search and a BoardGameGeek link, and then a ranked table. Your search and settings are still there after you visit another page. A search with no results shows a "No matches" message with ideas for widening it.

### Data charts
Charts of the dataset, with controls for the minimum number of ratings, the years shown and the rows per chart:

- Rating and complexity distributions
- Top N highest-rated and most-rated games
- The most common mechanics and categories
- Games released per year
- How positive the reviews sound, per game

### Not found
A themed 404 page with links back to the other pages. Streamlit's router still shows its own "Page not found" banner for unknown URLs before it falls back to Home, and the app can't change that. This page covers "not found" states inside the app.

### Terms of use and privacy policy
Plain-language pages about what the app does with your input: no accounts, and what you type is kept only for your current session. They also say the project has no connection to BGG. The sidebar links to both.

---

## Notebooks

| Notebook | Purpose |
|---|---|
| `01_Data_Inspection` | First look at the data and its schema |
| `02_Preprocessing` | Cleaning, filtering, feature extraction (its sentiment step was a 20-game pilot, replaced by `02b`) |
| `02b_sentiment_full_coverage.py` | Review sentiment for every game (script) |
| `03_EDA` | Exploratory analysis and charts |
| `04_Modeling_CF` | Collaborative filtering experiments |
| `05_Modeling_Content_NLP` | TF-IDF and attribute similarity (its embedding step covered only 20 games, replaced by `05b`) |
| `05b_embeddings_full_coverage.py` | MiniLM embedding similarity for every game (script) |
| `06_Hybrid_Model` | Builds the hybrid score |
| `07_Evaluation_Metrics` | Early metric experiments (superseded by `09`) |
| `08_Discovery_Engine` | Full recommendation engine |
| `09_Evaluation` | Recall@K / NDCG@K with confidence intervals, coverage, novelty and diversity of the deployed engine, baselines and a no-sentiment ablation |

---

## Tech stack

| Category | Libraries |
|---|---|
| Data processing | pandas, numpy |
| Machine learning | scikit-learn, scipy |
| NLP & embeddings | sentence-transformers (MiniLM-L6), transformers (DistilBERT SST-2), torch |
| Similarity storage | scipy sparse CSR matrices, joblib |
| Visualization | Altair (app charts), matplotlib and seaborn (notebooks, paper figures) |
| App framework | Streamlit 1.68 |
| Notebooks | Jupyter |
| Paper | LaTeX (IEEE format) |

---

## Research paper

The full paper is at `Reports/paper.tex`, compiled to `Reports/paper.pdf`.

**Title:** *An Explainable Multi-Mode Board Game Recommendation System Using Content Similarity, Sentiment Analysis, and Popularity Signals*

The paper describes the three modes and how each one scores games, then tests them against popularity and content-only baselines on 2,000 BoardGameGeek users with Recall@K and NDCG@K, bootstrap confidence intervals, and measures of coverage, novelty and diversity. It reports the result as it came out: popularity wins on accuracy, the modes reach liked games beyond the top 100 that popularity never does and cover far more of the catalog, and sentiment adds only a small gain.

---

## Limitations

- The system doesn't learn from you. There are no user profiles and no collaborative filtering.
- Trait-Based mode is for exploring, not precise retrieval, and its scores show it.
- Sentiment comes from at most 10 comments per game, so a single game's value is noisy.
- Every mode loses to the popularity baseline offline. Showing that the discovery side helps people would take a user study.
- Game names are part of the embedded text, so games with similar names get a small boost.
- The evaluation is offline, with a random split (the ratings have no dates) and no collaborative filtering baseline.

---

## Open items

- The legal pages list the GitHub repo as the only contact and say there's no published software license. Both pages need updating if a license or a contact email is added.
- The paper and the code matched up again on 2026-10-01: real per-mode formulas, baselines, an ablation, a long-tail analysis, and the system's own explanations.
- The paper's Figure 1 is now drawn in TikZ (`Reports/images/architecture.tex`), and the paper cites both Kaggle datasets and has a data and code availability section.
- The evaluation was redone on 2026-11-27: 2,000 random users, liked games (rated 7+) as hits, confidence intervals, and coverage, novelty and diversity.
- The results table keeps your computer's light or dark mode when you use the app's theme switch. Streamlit draws it on a canvas, so the app's styles can't reach it.
- Suggested next steps, not yet approved: embed descriptions only, and add a user study or a collaborative filtering baseline. See `CLAUDE.md` Section 12.
- The root single-page app (`app.py` / `recommender.py`) is a reference copy. It doesn't have the 404 page, meta tags or loading spinners that `App/` has.
- Image compression was considered and skipped: the app's only image is its small tab icon, since every chart is drawn live. See `CLAUDE.md`.

---

## Purpose

An undergraduate recommender-systems project that covers the whole pipeline: raw BoardGameGeek dumps, a recommender that explains each suggestion, a deployed app, and an evaluation against baselines that reports the result as it came out, including where the baseline wins.

---

*Built with Python and Streamlit · Data from BoardGameGeek · Set in [Rubik](https://github.com/googlefonts/rubik) (SIL Open Font License)*
