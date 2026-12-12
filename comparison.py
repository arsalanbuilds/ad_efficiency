"""Repeat the synthetic ad environment under comparable conditions."""

from random import Random
from statistics import mean

from environment import AD_TYPES, Action, AdAuctionEnvironment

RUNS = 30
BUDGET = 100
BID = 10
IMPRESSIONS = BUDGET // BID
AD_LABELS = dict(zip(AD_TYPES, ("Tech ad", "Shopping ad", "General ad")))

# Keep the visitors stable across submissions, and cover all three interest-rule choices.
PROFILES = {
    level: {
        "label": label,
        **AdAuctionEnvironment(level, rng=Random(seed)).user,
    }
    for level, label, seed in (
        ("easy", "Tech-focused visitor", 42),
        ("medium", "Mixed-interest visitor", 42),
        ("hard", "Shopping-focused visitor", 1),
    )
}


def compare_strategies(choices):
    """Return click counts per run and their click-rate summary for each strategy."""
    results = {
        "match": [],
        "random": [],
        "custom": [],
    }
    response_seeds = Random(9430)
    random_ads = Random(1781)

    for _ in range(RUNS):
        clicks = dict.fromkeys(results, 0)
        for level, profile in PROFILES.items():
            response_seed = response_seeds.getrandbits(64)
            visitor = {key: profile[key] for key in ("age", "tech", "shopping")}
            for strategy in results:
                # The same draw positions represent the same noise and chance roll.
                env = AdAuctionEnvironment(
                    level, IMPRESSIONS, rng=Random(response_seed), profile=visitor
                )
                for _ in range(IMPRESSIONS):
                    if strategy == "random":
                        ad = random_ads.choice(AD_TYPES)
                    elif strategy == "match":
                        ad = env._get_best_ad()
                    else:
                        ad = choices[level]
                    env.step(Action(selected_ad=ad, bid_amount=BID))
                clicks[strategy] += env.clicks
        for strategy, count in clicks.items():
            results[strategy].append(count)

    impressions_per_run = len(PROFILES) * IMPRESSIONS

    def rate(clicks):
        return clicks * 100 / impressions_per_run

    return {
        strategy: {
            "run_clicks": counts,
            "mean": rate(mean(counts)),
            "low": rate(min(counts)),
            "high": rate(max(counts)),
        }
        for strategy, counts in results.items()
    }
