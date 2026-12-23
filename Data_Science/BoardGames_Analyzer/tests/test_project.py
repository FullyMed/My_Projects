"""Tests for the pages, the pinned packages and the files that must stay in step.

Run from the project folder: .venv\\Scripts\\python.exe -m unittest discover tests
"""
import html
import re
import sys
import tomllib
import unittest
from importlib.metadata import version
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT / "App"))

from streamlit.testing.v1 import AppTest  # noqa: E402

import theme  # noqa: E402
from recommender import BoardGameDiscoveryEngine  # noqa: E402


def pins(path):
    """{package: version} from a requirements file."""
    found = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.split("#")[0].split(";")[0].strip()
        if line:
            name, _, pinned = line.partition("==")
            found[re.sub(r"[-_.]+", "-", name).lower()] = pinned
    return found


class RequirementsTests(unittest.TestCase):
    app = pins(PROJECT_ROOT / "App" / "requirements.txt")

    def test_every_package_the_app_needs_is_pinned(self):
        # An unpinned pyarrow broke the live app: the newest one stopped working with our numpy
        self.assertTrue(all(self.app.values()), self.app)
        for name in ["streamlit", "pandas", "numpy", "scipy", "pyarrow", "pillow", "altair"]:
            self.assertIn(name, self.app)

    def test_installed_versions_match_the_pins(self):
        installed = {name: version(name) for name in self.app}
        self.assertEqual(installed, self.app)

    def test_both_requirements_files_agree(self):
        full = pins(PROJECT_ROOT / "Requirements.txt")
        self.assertEqual({n: full.get(n) for n in self.app}, self.app)


class ConfigTests(unittest.TestCase):
    def test_both_streamlit_configs_are_the_same(self):
        root_copy = PROJECT_ROOT.parent.parent / ".streamlit" / "config.toml"
        own = tomllib.loads((PROJECT_ROOT / ".streamlit" / "config.toml").read_text(encoding="utf-8"))
        self.assertEqual(tomllib.loads(root_copy.read_text(encoding="utf-8")), own)

    def test_the_font_and_icon_files_exist(self):
        config = tomllib.loads((PROJECT_ROOT / ".streamlit" / "config.toml").read_text(encoding="utf-8"))
        self.assertTrue(config["server"]["enableStaticServing"])  # without it the font files are 404s
        for face in config["theme"]["fontFaces"]:
            self.assertTrue((PROJECT_ROOT / "App" / face["url"].replace("app/static/", "static/")).is_file(), face["url"])
        self.assertTrue(Path(theme.FAVICON).is_file())


class ScoreTrackTests(unittest.TestCase):
    def test_every_score_has_a_square(self):
        for scores in [[0.7, 0.3], [0.5], [1.0, 0.0], [0.29, 0.30], [0.577, 0.575, 0.574], [0.9, 0.1, 0.05], [0.0], [1.0]]:
            with self.subTest(scores=scores):
                size, first, count = theme.track_squares(scores)
                squares = [int(round(s / size, 6)) for s in scores]
                self.assertGreaterEqual(min(squares), first)
                self.assertLess(max(squares), first + count)
                self.assertGreaterEqual(first, 0)
                self.assertTrue(theme.MIN_SQUARES <= count <= theme.MAX_SQUARES, count)


class PageTests(unittest.TestCase):
    def open_app(self):
        return AppTest.from_file(str(PROJECT_ROOT / "App" / "app.py"), default_timeout=120).run()

    def test_every_page_opens_in_both_themes(self):
        for page in sorted((PROJECT_ROOT / "App" / "pages").glob("*.py")):
            with self.subTest(page=page.name):
                app = self.open_app().switch_page(f"pages/{page.name}").run()
                for theme in ["Dark", "Light"]:
                    next(r for r in app.radio if r.label == "Theme").set_value(theme).run()
                    self.assertEqual(len(app.exception), 0, app.exception)
                    self.assertEqual(len(app.error), 0)

    def test_home_shows_a_real_search(self):
        """The example on Home is fixed text, so the page opens without loading the engine."""
        home = self.open_app()
        shown = " ".join(m.value for m in home.markdown)
        engine = BoardGameDiscoveryEngine(base_path=str(PROJECT_ROOT))
        results = engine.discover(query_titles=["Splendor", "Azul"], top_n=3)
        found = re.findall(r'<b>([^<]*)</b><span class="num">([^<]*)</span><span class="why">Shares ([^<]*)</span>', shown)
        self.assertEqual(len(found), 3)
        for (name, score, shares), (_, row) in zip(found, results.iterrows()):
            self.assertEqual(html.unescape(name), row["name"])
            self.assertEqual(score, f"{row['final_score']:.3f}")
            shared = engine.to_list_safe(row["matched_categories"]) + engine.to_list_safe(row["matched_mechanics"])
            for trait in re.split(r", | and ", html.unescape(shares)):
                self.assertIn(trait, shared)

    def test_choices_are_kept_after_visiting_another_page(self):
        app = self.open_app().switch_page("pages/1_Recommendation.py").run()
        next(r for r in app.radio if r.label == "Search by").set_value("Trait-Based").run()
        next(s for s in app.selectbox if s.label == "Difficulty").set_value("medium").run()
        app.switch_page("pages/4_Terms_of_Use.py").run()
        app.switch_page("pages/1_Recommendation.py").run()
        self.assertEqual(next(r for r in app.radio if r.label == "Search by").value, "Trait-Based")
        self.assertEqual(next(s for s in app.selectbox if s.label == "Difficulty").value, "medium")

    def test_a_search_is_still_there_after_visiting_another_page(self):
        app = self.open_app().switch_page("pages/1_Recommendation.py").run()
        next(b for b in app.button if b.label == "Try an example").click().run()
        next(b for b in app.button if b.label == "Get recommendations").click().run()
        self.assertEqual(len(app.dataframe), 1)
        app.switch_page("pages/4_Terms_of_Use.py").run()
        app.switch_page("pages/1_Recommendation.py").run()
        self.assertEqual(app.text_input[0].value, "Splendor, Azul")
        self.assertEqual(len(app.dataframe), 1)

    def test_the_first_version_of_the_app_still_works(self):
        app = AppTest.from_file(str(PROJECT_ROOT / "app.py"), default_timeout=120).run()
        next(b for b in app.button if b.label == "Try Example").click().run()
        next(b for b in app.button if b.label == "Get Recommendations").click().run()
        self.assertEqual(len(app.exception) + len(app.error), 0)
        self.assertEqual(len(app.dataframe), 1)


if __name__ == "__main__":
    unittest.main()
