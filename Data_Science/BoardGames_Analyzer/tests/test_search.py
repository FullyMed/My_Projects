"""Tests for the engine's input handling and the Recommendation page.

Run from the project folder: .venv\\Scripts\\python.exe -m unittest discover tests
They load the real data files, so they take about a minute.
"""
import sys
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT / "App"))

from recommender import BoardGameDiscoveryEngine  # noqa: E402
from streamlit.testing.v1 import AppTest  # noqa: E402

PAGE = str(PROJECT_ROOT / "App" / "pages" / "1_Recommendation.py")


class EngineInputTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = BoardGameDiscoveryEngine(base_path=str(PROJECT_ROOT))

    def first_match(self, title):
        matches = self.engine.search_titles(title)
        return matches["name"].iloc[0] if len(matches) else None

    def test_both_engine_copies_are_the_same(self):
        self.assertEqual(
            (PROJECT_ROOT / "App" / "recommender.py").read_bytes(),
            (PROJECT_ROOT / "recommender.py").read_bytes(),
        )

    def test_titles_match_without_accents_or_punctuation(self):
        for typed, expected in {
            "Catan": "Catan",
            "orleans": "Orléans",
            "ticket to ride europe": "Ticket to Ride: Europe",
            "Pandemic Legacy Season 1": "Pandemic Legacy: Season 1",
            "Brass Birmingham": "Brass: Birmingham",
            "Tzolkin": "Tzolk'in: The Mayan Calendar",
            "ticket": "Ticket to Ride",
        }.items():
            with self.subTest(typed=typed):
                self.assertEqual(self.first_match(typed), expected)

    def test_titles_match_bgg_alternate_names(self):
        for typed in ["The Settlers of Catan", "Settlers of Catan"]:
            with self.subTest(typed=typed):
                self.assertEqual(self.first_match(typed), "Catan")

    def test_no_match_for_nonsense_or_single_letters_inside_words(self):
        for typed in ["qqqxyz", "D&D", "", "   "]:
            with self.subTest(typed=typed):
                self.assertIsNone(self.first_match(typed))

    def test_commas_inside_known_names_do_not_split_them(self):
        e = self.engine
        self.assertEqual(
            e.split_traits("Deck, Bag, and Pool Building, Hand Management", e.MECH_COL),
            ["Deck, Bag, and Pool Building", "Hand Management"],
        )
        self.assertEqual(
            e.split_titles("Splendor, Hey, That's My Fish!, Azul"),
            ["Splendor", "Hey, That's My Fish!", "Azul"],
        )
        self.assertEqual(e.split_titles(" , Catan,, "), ["Catan"])

    def test_traits_get_bgg_spelling_and_unknown_ones_are_reported(self):
        e = self.engine
        found, unknown = e.resolve_traits(["strategy", "childrens game", "Fantsy"], e.THEME_COL)
        self.assertEqual((found, unknown), (["strategy", "Children's Game"], ["Fantsy"]))
        self.assertEqual(e.suggest_trait("Fantsy", e.THEME_COL), "Fantasy")
        self.assertEqual(e.suggest_trait("deck building", e.MECH_COL), "Deck, Bag, and Pool Building")
        self.assertEqual(e.suggest_title("carcasonne"), "Carcassonne")
        self.assertIsNone(e.suggest_title("qqqxyz"))

    def test_unknown_weight_is_not_light(self):
        self.assertEqual(int((self.engine.games["complexity"] == 0).sum()), 0)
        results = self.engine.discover(wanted_categories=["Party Game"], difficulty_label="low", top_n=2000)
        self.assertTrue(results["complexity"].between(1, 2).all())

    def test_searches_that_match_nothing_return_an_empty_table(self):
        for kwargs in [
            {"query_titles": ["qqqxyz"]},
            {"query_titles": ["qqqxyz"], "difficulty_label": "low"},
            {"wanted_categories": ["qqqxyz"]},
            {"query_titles": ["qqqxyz"], "wanted_categories": ["qqqxyz"]},
        ]:
            with self.subTest(**kwargs):
                self.assertEqual(len(self.engine.discover(**kwargs)), 0)


class RecommendationPageTests(unittest.TestCase):
    def setUp(self):
        self.page = AppTest.from_file(PAGE, default_timeout=120).run()

    def field(self, label):
        return next(w for w in self.page.text_input if w.label == label)

    def search(self, mode=None):
        if mode:
            next(s for s in self.page.selectbox if s.label == "Search by").set_value(mode).run()
        next(b for b in self.page.button if b.label == "Get recommendations").click().run()
        self.assertEqual([e.value for e in self.page.error], [])
        self.assertEqual(len(self.page.exception), 0)
        return " ".join(m.value for m in self.page.markdown)

    def warnings(self):
        return " ".join(w.value for w in self.page.warning)

    def test_every_edit_is_kept(self):
        for text in ["Catan", "Catan, Azul", "Splendor", "Root"]:
            self.field("Games you like").set_value(text).run()
            self.assertEqual(self.field("Games you like").value, text)

    def test_example_then_search(self):
        next(b for b in self.page.button if b.label == "Try an example").click().run()
        self.assertEqual(self.field("Games you like").value, "Splendor, Azul")
        self.assertIn("Top picks", self.search())
        self.field("Games you like").set_value("Catan").run()
        self.assertIn("Catan → Catan", self.search())

    def test_unknown_words_are_named(self):
        self.field("Games you like").set_value("Catan, carcasonne").run()
        self.field("Mechanics").set_value("deck building").run()
        self.assertIn("Top picks", self.search())
        self.assertIn('"carcasonne" (did you mean "Carcassonne"?)', self.warnings())
        self.assertIn('"deck building" (did you mean "Deck, Bag, and Pool Building"?)', self.warnings())

    def test_nothing_known_shows_no_matches(self):
        self.field("Categories").set_value("qqqxyz").run()
        for mode in ["Trait-Based", "Combined"]:
            self.assertIn("No matches", self.search(mode))
            self.assertIn('"qqqxyz"', self.warnings())
        self.field("Games you like").set_value("qqqxyz").run()
        self.assertIn("No matches", self.search("Title-Based"))

    def test_empty_search_asks_for_input(self):
        for mode in ["Combined", "Title-Based", "Trait-Based"]:
            self.search(mode)
            self.assertEqual(len(self.page.warning), 1)


if __name__ == "__main__":
    unittest.main()
