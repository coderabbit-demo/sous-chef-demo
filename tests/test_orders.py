from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from app.catalog import REP_ACCOUNTS, products_for_storefront
from app.ledger import Ledger
from app.orders import OrderError, OrderGateway
from app.vendor.commerce_rules.substitutions import rank_substitutes


class OrdersTests(TestCase):
    def setUp(self):
        directory = self.enterContext(TemporaryDirectory())
        self.ledger = Ledger(Path(directory) / "test.sqlite3")
        self.ledger.initialize()
        self.gateway = OrderGateway(self.ledger)
        self.order = {
            "account_id": "AC-201",
            "delivery_date": (date.today() + timedelta(days=1)).isoformat(),
            "items": [{"sku": "DA-2010", "cases": 2}],
        }

    def test_order_reserves_stock_and_uses_account_pricing(self):
        before = self.ledger.stock()["DA-2010"]
        result = self.gateway.submit(self.order, REP_ACCOUNTS, "order-test-1")
        self.assertEqual(result["status"], "Synced")
        self.assertTrue(result["erp_reference"].startswith("ML-"))
        self.assertEqual(result["lines"][0]["case_price_cents"], 4456)
        self.assertEqual(self.ledger.stock()["DA-2010"], before - 2)
        self.assertEqual(self.ledger.orders(), [result])

    def test_imported_case_count_ignores_surrounding_spaces(self):
        self.order["items"][0]["cases"] = " 3 "
        result = self.gateway.submit(self.order, REP_ACCOUNTS, "order-csv-qty-1")
        self.assertEqual(result["lines"][0]["cases"], 3)

    def test_imported_case_count_rejects_partial_cases(self):
        self.order["items"][0]["cases"] = "2.5"
        with self.assertRaisesRegex(OrderError, "whole cases"):
            self.gateway.submit(self.order, REP_ACCOUNTS, "order-csv-qty-2")

    def test_retry_returns_the_original_order(self):
        first = self.gateway.submit(self.order, REP_ACCOUNTS, "order-test-2")
        retry = self.gateway.submit(self.order, REP_ACCOUNTS, "order-test-2")
        self.assertEqual(first, retry)
        self.assertEqual(len(self.ledger.orders()), 1)

    def test_idempotency_key_cannot_be_reused_for_changed_items(self):
        self.gateway.submit(self.order, REP_ACCOUNTS, "order-test-3")
        self.order["items"][0]["cases"] = 3
        with self.assertRaisesRegex(OrderError, "different order"):
            self.gateway.submit(self.order, REP_ACCOUNTS, "order-test-3")

    def test_failed_line_rolls_back_all_reservations(self):
        stock = self.ledger.stock()
        self.order["items"].append({"sku": "PR-1042", "cases": 1})
        with self.assertRaisesRegex(OrderError, "insufficient stock"):
            self.gateway.submit(self.order, REP_ACCOUNTS, "order-test-4")
        self.assertEqual(self.ledger.stock(), stock)
        self.assertEqual(self.ledger.orders(), [])

    def test_authorization_stays_inside_order_gateway(self):
        with self.assertRaisesRegex(OrderError, "assigned accounts"):
            self.gateway.submit(self.order, {"AC-208"}, "order-test-5")
        self.assertEqual(self.ledger.orders(), [])


class SubstitutionTests(TestCase):
    def test_prefers_same_origin_and_filters_unchanged_or_incompatible_items(self):
        catalog = products_for_storefront()
        tomatoes = next(item for item in catalog if item["sku"] == "PR-1042")
        extra_allergen = dict(tomatoes, sku="test-allergy", stock=42, allergens=("milk",))
        case_size = dict(tomatoes, sku="test-size", stock=42, pack_size=5)
        result = rank_substitutes(tomatoes, catalog + [extra_allergen, case_size])
        self.assertEqual([item["sku"] for item in result], ["PR-1088", "PR-1124"])

    def test_returns_an_empty_result_when_no_alternative_is_eligible(self):
        catalog = products_for_storefront()
        flour = next(item for item in catalog if item["sku"] == "PN-3072")
        self.assertEqual(rank_substitutes(flour, catalog), [])
