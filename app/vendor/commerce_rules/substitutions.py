"""Canonical substitution rules shared by Sales Desk and Storefront."""


def rank_substitutes(product, candidates, limit=3):
    """Return available, compatible substitutes in preference order."""
    eligible = [
        item for item in candidates
        if item["sku"] != product["sku"]
        and item["family"] == product["family"]
        and item["stock"] > 0
        and item["pack_size"] == product["pack_size"]
        and set(item["allergens"]).issubset(product["allergens"])
    ]
    return sorted(eligible, key=lambda item: (
        item["origin"] != product["origin"],
        abs(item["price_cents"] - product["price_cents"]),
        -item["stock"],
        item["sku"],
    ))[:limit]
