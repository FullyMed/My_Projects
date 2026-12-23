"""Tests for the engine's input handling and the Recommendation page.

Run from the project folder: .venv\\Scripts\\python.exe -m unittest discover tests
They load the real data files, so they take about a minute.
"""
import re
import sys
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT / "App"))

from recommender import BoardGameDiscoveryEngine  # noqa: E402
from streamlit.testing.v1 import AppTest  # noqa: E402

HOME = str(PROJECT_ROOT / "App" / "app.py")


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
        self.assertIsNone(self.engine.suggest_title("D&D"))

    def test_one_or_two_characters_only_match_a_whole_name(self):
        for typed in ["(", "-", "a", "1", "5", "th"]:
            with self.subTest(typed=typed):
                self.assertIsNone(self.first_match(typed))
        for typed, expected in {"Go": "Go", "ra": "Ra", "UNO": "UNO"}.items():
            with self.subTest(typed=typed):
                self.assertEqual(self.first_match(typed), expected)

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

    def test_coop_is_understood_as_a_mechanic(self):
        e = self.engine
        for typed in ["co-op", "coop", "Co-Op"]:
            with self.subTest(typed=typed):
                self.assertEqual(e.resolve_traits([typed], e.MECH_COL), (["Cooperative Game"], []))

    def test_traits_typed_in_the_wrong_box_are_pointed_to_the_right_one(self):
        e = self.engine
        self.assertEqual(e.locate_trait("Cooperative Game", e.THEME_COL), ("Cooperative Game", e.MECH_COL))
        self.assertEqual(e.locate_trait("horror", e.MECH_COL), ("Horror", e.THEME_COL))
        self.assertEqual(e.locate_trait("asmodee", e.THEME_COL), ("Asmodee", e.PUB_COL))
        # A likely typo in the right box beats a term from another box
        self.assertEqual(e.locate_trait("Fantsy", e.THEME_COL), ("Fantasy", e.THEME_COL))
        self.assertEqual(e.locate_trait("deck building", e.THEME_COL), ("Deck, Bag, and Pool Building", e.MECH_COL))
        self.assertEqual(e.locate_trait("qqqxyz", e.THEME_COL), (None, None))

    def test_more_results_only_make_the_list_longer(self):
        # The page always asks for 20 and shows the first N, so N must not change the order
        for kwargs in [
            {"query_titles": ["Catan"]},
            {"query_titles": ["Catan"], "difficulty_label": "high"},
            {"wanted_categories": ["Horror"]},
            {"query_titles": ["Azul"], "wanted_categories": ["strategy"]},
        ]:
            with self.subTest(**kwargs):
                five = self.engine.discover(top_n=5, **kwargs)["id"].tolist()
                self.assertEqual(self.engine.discover(top_n=20, **kwargs)["id"].tolist()[:5], five)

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
        # Opened from Home, like a visitor does: the page's links only work inside the whole app
        home = AppTest.from_file(HOME, default_timeout=120).run()
        self.page = home.switch_page("pages/1_Recommendation.py").run()

    def field(self, label):
        return next(w for w in self.page.text_input if w.label == label)

    def search(self, mode=None, **typed):
        """Type into boxes (named by the first word of their label) and submit, like a visitor.

        The boxes are in a form, so what's typed only reaches the page when it's submitted.
        """
        if mode:
            next(r for r in self.page.radio if r.label == "Search by").set_value(mode).run()
        for box, text in typed.items():
            next(w for w in self.page.text_input if w.label.startswith(box)).set_value(text)
        next(b for b in self.page.button if b.label == "Get recommendations").click().run()
        self.assertEqual([e.value for e in self.page.error], [])
        self.assertEqual(len(self.page.exception), 0)
        return " ".join(m.value for m in self.page.markdown)

    def warnings(self):
        return " ".join(w.value for w in self.page.warning)

    def cards(self):
        text = " ".join(m.value for m in self.page.markdown)
        return re.findall(r'<article class="pick">.*?class="card-title"[^>]*>([^<]*)<', text)

    def test_results_stay_after_a_changed_setting(self):
        self.search(Games="Catan")
        before = self.cards()
        self.assertEqual(len(before), 5)
        next(r for r in self.page.radio if r.label == "Theme").set_value("Dark").run()
        self.assertEqual(self.cards(), before)
        next(s for s in self.page.slider if s.label == "Number of results").set_value(7).run()
        self.assertEqual(self.cards(), before)
        self.assertEqual(len(self.page.dataframe[0].value), 7)
        # The difficulty applies to the search on screen without pressing the button again
        next(s for s in self.page.selectbox if s.label == "Difficulty").set_value("high").run()
        self.assertEqual(len(self.cards()), 5)
        self.assertNotEqual(self.cards(), before)

    def test_boxes_the_mode_ignores_are_disabled(self):
        def disabled():
            return [w.label for w in self.page.text_input if w.disabled]
        self.assertEqual(disabled(), [])
        self.search(Games="Catan")
        next(r for r in self.page.radio if r.label == "Search by").set_value("Trait-Based").run()
        self.assertEqual(disabled(), ["Games you like"])
        self.assertEqual(self.field("Games you like").value, "Catan")
        next(r for r in self.page.radio if r.label == "Search by").set_value("Title-Based").run()
        self.assertEqual(
            disabled(), ["Categories", "Mechanics", "Families (optional)", "Publishers (optional)"]
        )

    def test_wrong_box_hint(self):
        self.search(Games="Catan", Categories="Cooperative Game")
        self.assertIn('"Cooperative Game" (try it under Mechanics)', self.warnings())

    def test_summary_names_every_trait_that_was_searched(self):
        text = self.search("Trait-Based", Publishers="asmodee", Families="Components: Miniatures")
        summary = re.search(r'<dl class="summary">(.*?)</dl>', text)[1]
        self.assertIn("Asmodee", summary)
        self.assertIn("Components: Miniatures", summary)

    def test_card_reasons_are_not_cut_off(self):
        text = self.search("Title-Based", Games="Catan, Ticket to Ride, Azul")
        reasons = re.findall(r"Why this game:</b>(.*?)</div>", text)
        self.assertEqual(len(reasons), 5)
        for reason in reasons:
            self.assertNotIn("...", reason)

    def test_every_edit_is_kept(self):
        for text in ["Catan", "Catan, Azul", "Splendor", "Root"]:
            self.search(Games=text)
            self.assertEqual(self.field("Games you like").value, text)

    def test_the_score_track_has_a_piece_for_every_result(self):
        text = self.search(Games="Catan")
        track = text[text.index('<div class="track"'):text.index('<div class="picks">')]
        self.assertEqual(len(re.findall(r'class="track-piece"', track)), 10)
        self.assertEqual(sorted(re.findall(r'class="piece piece-(\d)"', track)), list("12345"))

    def test_example_then_search(self):
        next(b for b in self.page.button if b.label == "Try an example").click().run()
        self.assertEqual(self.field("Games you like").value, "Splendor, Azul")
        self.assertIn("Top picks", self.search())
        self.assertIn("Catan → Catan", self.search(Games="Catan"))

    def test_unknown_words_are_named(self):
        self.assertIn("Top picks", self.search(Games="Catan, carcasonne", Mechanics="deck building"))
        self.assertIn('"carcasonne" (did you mean "Carcassonne"?)', self.warnings())
        self.assertIn('"deck building" (did you mean "Deck, Bag, and Pool Building"?)', self.warnings())

    def test_nothing_known_shows_no_matches(self):
        for mode in ["Trait-Based", "Combined"]:
            self.assertIn("No matches", self.search(mode, Categories="qqqxyz"))
            self.assertIn('"qqqxyz"', self.warnings())
        self.assertIn("No matches", self.search("Title-Based", Games="qqqxyz"))

    def test_empty_search_asks_for_input(self):
        for mode in ["Combined", "Title-Based", "Trait-Based"]:
            self.search(mode)
            self.assertEqual(len(self.page.warning), 1)


if __name__ == "__main__":
    unittest.main()
