import sys
import html
import traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import pandas as pd
import streamlit as st
from recommender import BoardGameDiscoveryEngine
import theme

INPUT_MAX_CHARS = 200
MAX_RESULTS = 20

st.set_page_config(
    page_title="Recommendations · Board Game Discovery Engine",
    page_icon="🎲",
    layout="wide",
)
theme.set_meta_description(
    "Tell us games you like or traits you want, and get board game suggestions "
    "with the reason behind each one."
)

# Sidebar
st.sidebar.title("Settings")
selected_theme = theme.sidebar_theme()
theme.apply_theme(selected_theme)

mode = st.sidebar.selectbox(
    "Search by",
    ["Combined", "Title-Based", "Trait-Based"],
)

top_n = st.sidebar.slider("Number of results", min_value=5, max_value=MAX_RESULTS, value=10, step=1)

# The values are what the engine expects; format_func only changes what the user reads
DIFFICULTY_LABELS = {
    "Any": "Any",
    "low": "Light (BGG weight up to 2)",
    "medium": "Medium (2 to 3)",
    "high": "Heavy (over 3)",
}
difficulty_label = st.sidebar.selectbox(
    "Difficulty",
    list(DIFFICULTY_LABELS),
    format_func=DIFFICULTY_LABELS.get,
)
if difficulty_label == "Any":
    difficulty_label = None

st.sidebar.markdown("---")
st.sidebar.caption("Board Game Discovery Engine, a student research project.")

# Engine
PROJECT_ROOT = Path(__file__).parent.parent.parent


@st.cache_resource(show_spinner="Loading the recommender. The first load takes a few seconds...")
def load_engine():
    return BoardGameDiscoveryEngine(base_path=str(PROJECT_ROOT))


engine = load_engine()


# Helpers
TRAIT_BOXES = {
    engine.THEME_COL: "Categories",
    engine.MECH_COL: "Mechanics",
    engine.FAMILY_COL: "Families",
    engine.PUB_COL: "Publishers",
}


def remembered_text_input(key, label, placeholder, disabled=False):
    """A text input that keeps its text when the visitor opens another page and comes back.

    Streamlit forgets a widget's value once its page is left, so the text is also kept under
    `key`. Don't pass value= instead: a changing value= makes Streamlit build a new widget,
    which threw away every second edit.
    """
    widget_key = f"{key}_widget"
    if widget_key not in st.session_state:
        st.session_state[widget_key] = st.session_state[key]
    text = st.text_input(
        label, key=widget_key, placeholder=placeholder, max_chars=INPUT_MAX_CHARS, disabled=disabled
    )
    st.session_state[key] = text
    return text


def quote_title(typed):
    close = engine.suggest_title(typed)
    return f'"{typed}" (did you mean "{close}"?)' if close else f'"{typed}"'


def quote_trait(typed, col):
    """An unknown trait with a hint: a likely spelling, or the box it belongs in."""
    term, found_in = engine.locate_trait(typed, col)
    if term is None:
        return f'"{typed}"'
    if found_in == col:
        return f'"{typed}" (did you mean "{term}"?)'
    if engine.fold_text(term) == engine.fold_text(typed):
        return f'"{typed}" (try it under {TRAIT_BOXES[found_in]})'
    return f'"{typed}" (try "{term}" under {TRAIT_BOXES[found_in]})'


def match_titles(titles):
    """Pair each typed title with the catalog game it resolved to (None if nothing matched).

    Title lookup falls back to substring matching, so showing the resolved game keeps the
    seed choice as transparent as the recommendations themselves.
    """
    _, candidates_info = engine.resolve_titles_to_ids(titles)
    return [
        (typed, engine.df_meta_clean.loc[ids[0], "name"] if ids else None)
        for typed, ids in candidates_info
    ]


def run_search(typed, mode, difficulty_label):
    """Read what the visitor typed and ask the engine for games.

    `results` is None when there was nothing to search for; `message` then says what to add.
    """
    titles = engine.split_titles(typed["title_input"]) if mode != "Trait-Based" else []
    wanted = {col: [] for col in TRAIT_BOXES}
    unknown = []
    if mode != "Title-Based":
        for col, key in zip(TRAIT_BOXES, TRAIT_KEYS):
            wanted[col], not_found = engine.resolve_traits(engine.split_traits(typed[key], col), col)
            unknown.extend(quote_trait(value, col) for value in not_found)

    search = {
        "seed_matches": match_titles(titles),
        "unknown_traits": unknown,
        "wanted": wanted,
        "results": None,
        "message": None,
    }
    if titles or any(wanted.values()):
        search["results"] = engine.discover(
            query_titles=titles,
            wanted_categories=wanted[engine.THEME_COL],
            wanted_mechanics=wanted[engine.MECH_COL],
            wanted_families=wanted[engine.FAMILY_COL],
            wanted_publishers=wanted[engine.PUB_COL],
            difficulty_label=difficulty_label,
            top_n=MAX_RESULTS,
        )
        # Broad words like "strategy" stand for several BGG terms; show the ones that were used
        wanted[engine.THEME_COL], wanted[engine.MECH_COL] = engine.expand_traits(
            wanted[engine.THEME_COL], wanted[engine.MECH_COL]
        )
    elif unknown:
        search["results"] = pd.DataFrame()  # every word was unknown: "No matches"
    else:
        search["message"] = {
            "Title-Based": "Type at least one game you like.",
            "Trait-Based": "Add at least one category, mechanic, family or publisher.",
            "Combined": "Type a game you like or add at least one trait.",
        }[mode]
    return search


def number_range(low, high, unit):
    """"2 to 4 players", "1 player", or None when BGG has no value (it stores 0)."""
    low, high = (int(v) if pd.notna(v) and v > 0 else 0 for v in (low, high))
    low, high = low or high, max(low, high)
    if not high:
        return None
    if low == high:
        return f"{high:,} {unit}" + ("s" if unit == "player" and high != 1 else "")
    return f"{low:,} to {high:,} {unit}" + ("s" if unit == "player" else "")


def game_facts(gid):
    """Year, players, time and weight in one line, leaving out whatever BGG doesn't know."""
    game = engine.df_meta_clean.loc[gid]
    year = game["yearpublished"]
    weight = game["complexity"]
    shortest = game["minplaytime"] or game["playingtime"]
    longest = game["maxplaytime"] or game["playingtime"]
    facts = [
        str(int(year)) if pd.notna(year) and year > 0 else None,
        number_range(game["minplayers"], game["maxplayers"], "player"),
        number_range(shortest, longest, "min"),
        f"Weight {weight:.1f} of 5" if pd.notna(weight) else None,
    ]
    return " · ".join(f for f in facts if f)


def card_reason(row):
    """The engine's reason, with a long publisher list cut to two names plus a count."""
    row = row.copy()
    publishers = row["matched_publishers"]
    if len(publishers) > 3:
        row["matched_publishers"] = publishers[:2] + [f"and {len(publishers) - 2} more"]
    return engine.make_reason(row)


def bgg_url(gid):
    return f"https://boardgamegeek.com/boardgame/{int(gid)}"


def info_box(title, body_html):
    st.markdown(f'<div class="info-box"><b>{title}</b><br>{body_html}</div>', unsafe_allow_html=True)


def show_summary(search, difficulty_label):
    """What the search understood, so a wrong match is easy to spot."""
    def listed(col):
        return html.escape(", ".join(search["wanted"][col])) or "—"

    st.markdown("---")
    st.markdown('<div class="section-title" role="heading" aria-level="2">What we searched for</div>', unsafe_allow_html=True)
    seed_lines = "<br>".join(
        f'{html.escape(typed)} → {html.escape(name) if name else "<i>no match</i>"}'
        for typed, name in search["seed_matches"]
    )
    c1, c2 = st.columns(2)
    with c1:
        info_box("Your games (what you typed → what we matched):", seed_lines or "—")
    with c2:
        info_box("Difficulty:", html.escape(DIFFICULTY_LABELS[difficulty_label or "Any"]))
    c3, c4 = st.columns(2)
    with c3:
        info_box("Categories we searched (broad words expand to related BGG terms):", listed(engine.THEME_COL))
    with c4:
        info_box("Mechanics we searched:", listed(engine.MECH_COL))
    if search["wanted"][engine.FAMILY_COL] or search["wanted"][engine.PUB_COL]:
        c5, c6 = st.columns(2)
        with c5:
            info_box("Families we searched:", listed(engine.FAMILY_COL))
        with c6:
            info_box("Publishers we searched:", listed(engine.PUB_COL))


def show_card(rank, row):
    # Each st.markdown call is its own element, so an opening/closing <div> pair
    # can't wrap widgets; a keyed container can (theme.py styles .st-key-result_card_*)
    with st.container(key=f"result_card_{rank}"):
        st.markdown(
            f'<div class="card-title" role="heading" aria-level="3">{html.escape(str(row["name"]))}</div>'
            f'<div class="card-facts">{html.escape(game_facts(row["id"]))}</div>',
            unsafe_allow_html=True,
        )

        # 3 equal columns — on mobile the CSS stacks them vertically
        mc1, mc2, mc3 = st.columns(3)
        with mc1:
            st.metric("Match score", f'{row["final_score"]:.3f}')
        with mc2:
            rating = row["avg_rating"]  # BGG stores 0 for games it hasn't ranked
            st.metric("BGG rating", f"{rating:.2f}" if pd.notna(rating) and rating > 0 else "—")
        with mc3:
            votes = row["num_votes"]
            st.metric("Ratings", f"{int(votes):,}" if pd.notna(votes) and votes > 0 else "—")

        st.markdown(
            f'<div class="card-reason"><b>Why this game:</b> {html.escape(card_reason(row))}</div>'
            f'<div class="card-link"><a href="{bgg_url(row["id"])}" target="_blank" rel="noopener noreferrer">'
            f'See {html.escape(str(row["name"]))} on BoardGameGeek</a></div>',
            unsafe_allow_html=True,
        )


def show_table(results):
    # Plain column names (the engine's names are for code)
    table = engine.format_results(results).rename(columns={
        "name": "Game",
        "final_score": "Match score",
        "score_like": "Title score",
        "score_trait": "Trait score",
        "avg_rating": "BGG rating",
        "num_votes": "Ratings",
        "reason": "Why",
    })
    table["BGG page"] = [bgg_url(gid) for gid in results["id"]]
    st.dataframe(
        table,
        width='stretch',
        hide_index=True,
        height=min(400, max(120, 40 + 35 * len(table))),
        column_config={
            "Match score": st.column_config.NumberColumn(format="%.3f"),
            "Title score": st.column_config.NumberColumn(format="%.3f"),
            "Trait score": st.column_config.NumberColumn(format="%.3f"),
            "BGG rating": st.column_config.NumberColumn(format="%.2f"),
            "Ratings": st.column_config.NumberColumn(format="localized"),
            "Why": st.column_config.TextColumn(width="large"),
            "BGG page": st.column_config.LinkColumn(display_text="Open"),
        },
    )


# Session state defaults
TRAIT_KEYS = ["category_input", "mechanic_input", "family_input", "publisher_input"]  # same order as TRAIT_BOXES
INPUT_KEYS = ["title_input", *TRAIT_KEYS]
for key in INPUT_KEYS:
    if key not in st.session_state:
        st.session_state[key] = ""

# Header
st.markdown('<div class="main-title" role="heading" aria-level="1">Find your next game</div>', unsafe_allow_html=True)
st.markdown(
    '<div class="subtitle">Start from games you already like, from traits you want, or from both.</div>',
    unsafe_allow_html=True,
)

# Mode description
mode_descriptions = {
    "Title-Based": "Name a few games you like. You'll get games with similar descriptions, mechanics and themes, nudged toward titles lots of people have rated.",
    "Trait-Based": "No favorites in mind? Pick categories, mechanics, families or publishers, and the games that match the most of them come first.",
    "Combined": "Give both: games you like and traits you want. Games that are similar to your picks and match your traits rank highest.",
}
st.markdown(
    f'<div class="info-box">{mode_descriptions[mode]}</div>',
    unsafe_allow_html=True,
)

# Example button
ex_col, caption_col = st.columns([1, 3], vertical_alignment="center")
with ex_col:
    if st.button("Try an example", key="try_example"):
        example = {"title_input": "Splendor, Azul", "category_input": "Strategy, Family"}
        for key in INPUT_KEYS:
            st.session_state[key] = st.session_state[f"{key}_widget"] = example.get(key, "")
        st.session_state.pop("last_search", None)  # those results don't belong to the new text
with caption_col:
    st.caption("Fills in Splendor and Azul with Strategy and Family so you can see how it works.")

# Input fields: a form, so pressing Enter in any box searches too. Boxes the chosen mode
# doesn't use are disabled; they keep their text for when the mode changes back.
no_titles = mode == "Trait-Based"
no_traits = mode == "Title-Based"
with st.form("search_form", border=False):
    col1, col2 = st.columns(2)
    with col1:
        remembered_text_input("title_input", "Games you like", "e.g. Splendor, Azul", no_titles)
    with col2:
        remembered_text_input("category_input", "Categories", "e.g. Strategy, Family, Horror", no_traits)

    col3, col4 = st.columns(2)
    with col3:
        remembered_text_input("mechanic_input", "Mechanics", "e.g. Cooperative Game, Tile Placement", no_traits)
    with col4:
        # Families are exact BGG family names ("Group: Name"), so the example must be a real one
        remembered_text_input(
            "family_input", "Families (optional)", "e.g. Components: Miniatures, Crowdfunding: Kickstarter", no_traits
        )

    remembered_text_input(
        "publisher_input", "Publishers (optional)", "e.g. Asmodee, CMON Global Limited", no_traits
    )

    st.markdown("---")
    if st.form_submit_button("Get recommendations", width='stretch'):
        st.session_state["last_search"] = {key: st.session_state[key] for key in INPUT_KEYS}

# Results. They belong to the last search, not to the button press: every sidebar change reruns
# this page, and results drawn only on the press disappeared each time.
if "last_search" in st.session_state:
    try:
        typed = st.session_state["last_search"]
        # Kept in this visitor's own session (never in st.cache_data, which all visitors share),
        # so a theme change or a visit to another page doesn't run the search again
        search_key = (*typed.values(), mode, difficulty_label)
        if st.session_state.get("search_key") != search_key:
            with st.spinner("Finding games..."):
                st.session_state["search"] = run_search(typed, mode, difficulty_label)
            st.session_state["search_key"] = search_key
        search = st.session_state["search"]

        if search["message"]:
            st.warning(search["message"])

        unmatched = [quote_title(title) for title, name in search["seed_matches"] if name is None]
        if unmatched:
            st.warning(
                f"We couldn't find {', '.join(unmatched)}. "
                "Check the spelling or try the full title. We left it out of this search."
            )
        if search["unknown_traits"]:
            st.warning(
                f"BoardGameGeek has no {', '.join(search['unknown_traits'])}. We left it out of this search."
            )

        results = search["results"]
        if results is not None and len(results) > 0:
            results = results.head(top_n)
            show_summary(search, difficulty_label)

            st.markdown("---")
            st.markdown('<div class="section-title" role="heading" aria-level="2">Top picks</div>', unsafe_allow_html=True)
            for rank, (_, row) in enumerate(results.head(5).iterrows()):
                show_card(rank, row)

            st.markdown("---")
            st.markdown('<div class="section-title" role="heading" aria-level="2">All results</div>', unsafe_allow_html=True)
            show_table(results)

        elif results is not None:
            theme.render_not_found(
                title="No matches",
                message="Nothing matched that search. Try fewer traits, a different difficulty, or another game title.",
                icon="search",
            )

    except Exception as e:
        # The steps and the error type, not the message: it could quote what the visitor typed,
        # and the privacy policy says that isn't logged
        print(
            f"[1_Recommendation] {type(e).__name__}\n{''.join(traceback.format_tb(e.__traceback__))}",
            file=sys.stderr,
        )
        st.session_state.pop("last_search", None)
        st.error("Something went wrong on our side. Try a different search.")

st.markdown("---")
st.caption("BoardGames Analyzer · board game recommendations with reasons · built with Streamlit")
