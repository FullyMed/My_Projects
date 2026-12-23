import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import streamlit as st
import theme

st.set_page_config(
    page_title="Board Game Discovery Engine",
    page_icon=theme.FAVICON,
    layout="wide",
)
theme.set_meta_description(
    "Find board games like the ones you already love. BoardGames Analyzer suggests games "
    "from 21,000+ BoardGameGeek titles and tells you why it picked each one."
)
theme.sidebar("Home")

# A real Title-Based search: names, scores and shared traits are what the engine returns
# (tests/test_project.py runs it again and compares)
EXAMPLE_LIKED = ["Splendor", "Azul"]
EXAMPLE_PICKS = [
    ("Azul: Summer Pavilion", 0.774, "Tile Placement, Set Collection and Pattern Building"),
    ("Azul: Queen's Garden", 0.674, "Abstract Strategy, Tile Placement and End Game Bonuses"),
    ("Sultaniya", 0.597, "Puzzle, Tile Placement and Pattern Building"),
]

# The Title-Based weights, one cube per 5% (the order is the order of the pieces' colors)
SCORE_PARTS = [
    (7, "Words and parts", "We compare game descriptions word by word (TF-IDF), and check which BGG mechanics "
                           "and themes the games share."),
    (7, "Meaning", "MiniLM embeddings compare what the descriptions mean, even when they use different words."),
    (4, "Popularity", "Games with more ratings get a boost, so well-known titles aren't buried. "
                      "The trade-off: big hits show up more often than hidden gems."),
    (2, "Review sentiment", "A DistilBERT model read up to 10 user reviews per game and scored how positive they sound."),
]

intro, board = st.columns([5, 7], gap="large", vertical_alignment="center")
with intro:
    theme.page_title(
        "Board Game Discovery Engine",
        "Find board games like the ones you love, and see why each one was picked.",
    )
    with st.container(horizontal=True, key="home_links"):
        with st.container(key="cta_main", width="content"):
            st.page_link("pages/1_Recommendation.py", label="Find games", icon=":material/casino:")
        with st.container(key="cta_more", width="content"):
            st.page_link("pages/2_Analytics.py", label="See the charts", icon=":material/bar_chart:")
with board:
    theme.score_board(EXAMPLE_LIKED, EXAMPLE_PICKS)

theme.section_title(
    "What goes into a score",
    "Type a few games you like, and every other game gets a match score. Each cube is 5% of it. "
    "Searches by trait, or by both, use their own weights.",
)
rows = "".join(
    f'''<div class="score-row"><div class="cubes" aria-hidden="true">{f'<i class="piece-{n}"></i>' * cubes}</div>
    <b>{name}, {cubes * 5}%</b><span class="lead">{text}</span></div>'''
    for n, (cubes, name, text) in enumerate(SCORE_PARTS, 1)
)
theme.block(f'<div class="score-rows">{rows}</div>')

theme.section_title(
    "The data behind it",
    "21,631 BoardGameGeek games, 18.7 million user ratings, and review comments for 21,510 of those games. "
    "The charts show ratings, complexity, the most common mechanics, and how many games came out each year.",
)

theme.footer()
