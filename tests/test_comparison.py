import random
import unittest
from collections import Counter
from unittest.mock import patch

import app as dashboard
from comparison import AD_LABELS, BID, BUDGET, IMPRESSIONS, PROFILES, RUNS, compare_strategies
from environment import AdAuctionEnvironment


class ComparisonTests(unittest.TestCase):
    def setUp(self):
        self.choices = dict(zip(PROFILES, ("tech_ad", "general_ad", "shopping_ad")))

    def test_pairing_budget_and_variability(self):
        episodes = []
        original_step = AdAuctionEnvironment.step

        def record_step(env, action):
            if not env.step_number:
                episodes.append((env.user.copy(), env.budget, env.rng.getstate(), []))
            episodes[-1][3].append((action.selected_ad, action.bid_amount))
            return original_step(env, action)

        random_before = random.getstate()
        with patch.object(AdAuctionEnvironment, "step", record_step):
            results = compare_strategies(self.choices)
        self.assertEqual(random.getstate(), random_before)
        self.assertEqual(len(episodes), RUNS * len(PROFILES) * 3)
        random_choices = Counter()
        for offset in range(0, len(episodes), 3):
            matching, randomized, custom = episodes[offset:offset + 3]
            self.assertEqual(matching[:3], randomized[:3])
            self.assertEqual(matching[:3], custom[:3])
            self.assertEqual(matching[3], custom[3])
            self.assertEqual(matching[1], BUDGET)
            for _, budget, _, steps in (matching, randomized, custom):
                self.assertEqual(len(steps), IMPRESSIONS)
                self.assertTrue(all(bid == BID for _, bid in steps))
                self.assertEqual(sum(bid for _, bid in steps), budget)
            random_choices.update(ad for ad, _ in randomized[3])
        self.assertEqual(set(random_choices), set(AD_LABELS))

        self.assertEqual(results["match"], results["custom"])
        self.assertEqual(results, compare_strategies(self.choices))
        self.assertNotEqual(results["random"]["run_clicks"], results["match"]["run_clicks"])
        for result in results.values():
            self.assertEqual(len(result["run_clicks"]), RUNS)
            self.assertLess(result["low"], result["mean"])
            self.assertLess(result["mean"], result["high"])
        changed = compare_strategies(dict.fromkeys(PROFILES, "general_ad"))
        self.assertNotEqual(changed["custom"], results["custom"])
        self.assertEqual(changed["random"], results["random"])
        self.assertEqual(changed["match"], results["match"])

    def test_route_validates_choices_and_preserves_story_session(self):
        client = dashboard.app.test_client()
        client.post("/reset", json={"session_id": "compare-isolation"})
        state_url = "/state?session_id=compare-isolation"
        before = client.get(state_url).get_json()
        start = client.get("/compare", query_string=self.choices)
        self.assertEqual(start.status_code, 200)
        self.assertNotIn(b'id="comparison-results"', start.data)
        for bad in ({}, {**self.choices, "easy": "unknown"}, {**self.choices, "easy": ["tech_ad", "general_ad"]}):
            response = client.post("/compare", data=bad)
            self.assertEqual(response.status_code, 400)
            self.assertIn(b"Choose a valid ad", response.data)
            self.assertNotIn(b'id="comparison-results"', response.data)
        response = client.post("/compare", data=self.choices)
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"Click rates across 30 runs", response.data)
        self.assertEqual(response.data.count(b"Observed range"), 3)
        self.assertEqual(client.get(state_url).get_json(), before)
