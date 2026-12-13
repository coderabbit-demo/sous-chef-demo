"""Product availability insights for the account dashboard."""


def availability_insights(catalog):
    unavailable = [item for item in catalog if item["stock"] == 0]
    return [
        {"product": item, "alternatives": suggested_replacements(item, catalog)}
        for item in unavailable
    ]


def suggested_replacements(product, catalog):
    same_category = [
        item for item in catalog
        if item["family"] == product["family"] and item["stock"] > 0
    ]
    return sorted(same_category, key=lambda item: item["price_cents"])[:2]
