"""Wholesale catalog and account seed data."""

from dataclasses import asdict, dataclass


@dataclass(frozen=True, slots=True)
class Product:
    sku: str
    name: str
    family: str
    origin: str
    pack_size: int
    price_cents: int
    stock: int
    allergens: tuple[str, ...] = ()


PRODUCTS = (
    Product("PR-1042", "Heirloom tomatoes", "Produce", "California", 6, 2890, 0),
    Product("PR-1088", "Vine-ripened tomatoes", "Produce", "California", 6, 2475, 38),
    Product("PR-1124", "Campari tomatoes", "Produce", "Ontario", 6, 2650, 21),
    Product("PR-1201", "Baby arugula", "Greens", "California", 4, 1990, 14),
    Product("PR-1238", "Baby spinach", "Greens", "California", 4, 1840, 29),
    Product("DA-2010", "Cultured butter", "Dairy", "Vermont", 12, 4690, 16, ("milk",)),
    Product("DA-2033", "Fresh burrata", "Cheese", "Wisconsin", 8, 5450, 9, ("milk",)),
    Product("DA-2061", "Ricotta salata", "Cheese", "New York", 8, 3950, 0, ("milk",)),
    Product("DA-2065", "Sheep’s milk feta", "Cheese", "New York", 8, 4210, 32, ("milk",)),
    Product("PN-3072", "Chickpea flour", "Specialty flours", "Italy", 6, 3910, 0),
    Product("PA-3022", "Extra virgin olive oil", "Pantry", "Spain", 6, 7850, 24),
    Product("PA-3040", "Carnaroli rice", "Rice", "Italy", 6, 6375, 7),
    Product("PA-3082", "Champagne vinegar", "Pantry", "France", 12, 4650, 18),
    Product("SE-4057", "Steelhead trout fillet", "Seafood", "Idaho", 5, 8790, 12, ("fish",)),
    Product("ME-5024", "Dry-aged strip loin", "Protein", "Nebraska", 4, 12490, 5),
    Product("ME-5051", "Farm-raised duck breast", "Protein", "New York", 4, 7250, 27),
)

ACCOUNTS = (
    {"id": "AC-201", "name": "Juniper Kitchen", "contact": "Marisol Vega", "territory": "Hudson Valley", "tier": "Preferred", "delivery": "Monday · Wednesday · Friday", "discount_bps": 500, "market": "NY North"},
    {"id": "AC-208", "name": "Alder & Ash", "contact": "Theo Bennett", "territory": "Brooklyn", "tier": "Standard", "delivery": "Tuesday · Thursday · Saturday", "discount_bps": 0, "market": "Metro East"},
    {"id": "AC-217", "name": "The Fern Room", "contact": "Imani Cole", "territory": "Manhattan", "tier": "Preferred", "delivery": "Monday · Thursday", "discount_bps": 300, "market": "Metro West"},
)

REP_ACCOUNTS = frozenset(account["id"] for account in ACCOUNTS)


def products_for_storefront():
    return [asdict(product) for product in PRODUCTS]


def find_account(account_id):
    return next((account for account in ACCOUNTS if account["id"] == account_id), None)
