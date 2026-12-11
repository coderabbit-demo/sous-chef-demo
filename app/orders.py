"""Validate, reserve, and send orders through the demonstration ERP boundary."""

import json
from collections import Counter
from datetime import date

from .catalog import PRODUCTS, find_account
from .ledger import public_order


class OrderError(ValueError):
    """An invalid order request that the contributor can correct."""


def validated_order(request, allowed_accounts):
    if not isinstance(request, dict):
        raise OrderError("Enter an order with account, delivery date, and items.")
    account_id = request.get("account_id")
    if not isinstance(account_id, str) or account_id not in allowed_accounts:
        raise OrderError("Choose one of your assigned accounts.")
    account = find_account(account_id)
    if account is None:
        raise OrderError("Choose a valid account.")
    try:
        delivery_date = date.fromisoformat(request.get("delivery_date", ""))
    except (TypeError, ValueError) as error:
        raise OrderError("Choose a delivery date.") from error
    if delivery_date < date.today():
        raise OrderError("Choose today or a future delivery date.")
    items = request.get("items")
    if not isinstance(items, list) or not 1 <= len(items) <= 30:
        raise OrderError("Add between 1 and 30 order lines.")
    quantities = Counter()
    for item in items:
        if not isinstance(item, dict) or not isinstance(item.get("sku"), str):
            raise OrderError("Each order line needs a product SKU.")
        quantity = item.get("cases")
        if isinstance(quantity, str):
            quantity = quantity.strip()
            if quantity.isascii() and quantity.isdecimal():
                quantity = int(quantity)
        if type(quantity) is not int or not 1 <= quantity <= 100:
            raise OrderError("Enter between 1 and 100 whole cases per product.")
        quantities[item["sku"]] += quantity
        if quantities[item["sku"]] > 100:
            raise OrderError("Enter no more than 100 cases of one product.")
    return account, delivery_date.isoformat(), quantities


class OrderGateway:
    def __init__(self, ledger):
        self.ledger = ledger
        self.catalog = {product.sku: product for product in PRODUCTS}

    def submit(self, request, allowed_accounts, request_id):
        account, delivery_date, quantities = validated_order(request, allowed_accounts)
        if not isinstance(request_id, str) or not 8 <= len(request_id) <= 128:
            raise OrderError("The request needs an order reference. Try submitting again.")
        fingerprint = json.dumps([account["id"], delivery_date, sorted(quantities.items())])
        with self.ledger.connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            previous = connection.execute("SELECT * FROM orders WHERE request_id = ?", (request_id,)).fetchone()
            if previous is not None:
                if previous["request_json"] != fingerprint:
                    raise OrderError("This request reference already belongs to a different order.")
                return public_order(previous)

            lines = []
            for sku, cases in quantities.items():
                product = self.catalog.get(sku)
                if product is None:
                    raise OrderError(f"Unknown catalog SKU {sku}.")
                reserved = connection.execute(
                    "UPDATE inventory SET available = available - ? WHERE sku = ? AND available >= ?",
                    (cases, sku, cases),
                )
                if reserved.rowcount != 1:
                    raise OrderError(f"{product.name} has insufficient stock. Choose an alternative or reduce cases.")
                case_price = (product.price_cents * (10_000 - account["discount_bps"]) + 5_000) // 10_000
                lines.append({"sku": sku, "name": product.name, "cases": cases,
                              "case_price_cents": case_price, "line_total_cents": case_price * cases})

            order_id = connection.execute(
                """INSERT INTO orders (account_id, request_id, request_json, delivery_date, status, total_cents, lines_json)
                    VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (account["id"], request_id, fingerprint, delivery_date, "Synced",
                 sum(line["line_total_cents"] for line in lines), json.dumps(lines)),
            ).lastrowid
            connection.execute("UPDATE orders SET erp_reference = ? WHERE id = ?", (f"ML-{90000 + order_id}", order_id))
            connection.execute("INSERT INTO audit (order_id, action) VALUES (?, ?)", (order_id, "Order accepted by demo gateway"))
            return public_order(connection.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone())
