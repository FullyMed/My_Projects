import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import streamlit as st
import theme

st.set_page_config(
    page_title="Page not found · Board Game Discovery Engine",
    page_icon=theme.FAVICON,
    layout="wide",
)
theme.set_meta_description(
    "We couldn't find that page. Head back to the BoardGames Analyzer home page, "
    "or go straight to recommendations or the data charts."
)

theme.sidebar()

theme.page_title("404: page not found", "We couldn't find what you were looking for.")

# Optional ?reason=... query param lets internal links explain what went missing
reason = st.query_params.get("reason", "").strip()[:200]  # rendered escaped by render_not_found
message = reason if reason else "The link may be wrong, or the page moved. Try one of these instead."

theme.render_not_found(
    title="Nothing here",
    message=message,
    show_links=True,
)

theme.footer()
