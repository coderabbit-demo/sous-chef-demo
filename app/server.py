"""Run the Marketline demo on a local HTTP server."""

import argparse
import json
from datetime import date, timedelta
from functools import partial
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from .catalog import ACCOUNTS, REP_ACCOUNTS, products_for_storefront
from .erp.reorder import queue_reorder
from .ledger import Ledger
from .orders import OrderError, OrderGateway
from .vendor.commerce_rules.substitutions import rank_substitutes

STATIC = Path(__file__).parent / "static"
ASSETS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/desk.js": ("desk.js", "text/javascript; charset=utf-8"),
    "/desk.css": ("desk.css", "text/css; charset=utf-8"),
}


def initialize_demo(ledger, gateway):
    ledger.initialize()
    if ledger.orders():
        return
    seed_orders = (
        ("AC-201", ("DA-2010", "PA-3022"), 2),
        ("AC-208", ("ME-5024", "PR-1201"), 1),
        ("AC-217", ("PR-1088", "DA-2033"), 3),
    )
    for index, (account_id, skus, lead_days) in enumerate(seed_orders, start=1):
        gateway.submit({"account_id": account_id,
                        "delivery_date": (date.today() + timedelta(days=lead_days)).isoformat(),
                        "items": [{"sku": sku, "cases": 2} for sku in skus]},
                       REP_ACCOUNTS, f"marketline-seed-{index}")


class SalesDeskHandler(BaseHTTPRequestHandler):
    def __init__(self, *args, ledger, gateway, **kwargs):
        self.ledger = ledger
        self.gateway = gateway
        super().__init__(*args, **kwargs)

    def respond(self, status, body, content_type):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def respond_json(self, status, body):
        self.respond(status, json.dumps(body).encode(), "application/json; charset=utf-8")

    def catalog(self):
        stock = self.ledger.stock()
        return [dict(product, stock=stock.get(product["sku"], 0)) for product in products_for_storefront()]

    def do_GET(self):
        route = urlsplit(self.path)
        if route.path in ASSETS:
            name, content_type = ASSETS[route.path]
            self.respond(HTTPStatus.OK, (STATIC / name).read_bytes(), content_type)
        elif route.path == "/api/desk":
            self.respond_json(HTTPStatus.OK, {"accounts": ACCOUNTS, "catalog": self.catalog(),
                                              "orders": self.ledger.orders(), "today": date.today().isoformat()})
        elif route.path == "/api/substitutions":
            sku = parse_qs(route.query).get("sku", [""])[0]
            products = self.catalog()
            product = next((item for item in products if item["sku"] == sku), None)
            if product is None:
                self.respond_json(HTTPStatus.NOT_FOUND, {"error": "That product is unavailable."})
                return
            alternatives = rank_substitutes(product, products)
            self.respond_json(HTTPStatus.OK, {"product": product, "alternatives": alternatives})
        else:
            self.respond_json(HTTPStatus.NOT_FOUND, {"error": "Page not found."})

    def do_POST(self):
        route = urlsplit(self.path)
        if route.path == "/api/erp/reorders":
            order_id = parse_qs(route.query).get("order_id", [""])[0]
            result = queue_reorder(self.ledger, order_id)
            if result is None:
                self.respond_json(HTTPStatus.NOT_FOUND, {"error": "Order not found."})
                return
            self.respond_json(HTTPStatus.CREATED, result)
            return
        if route.path != "/api/orders":
            self.respond_json(HTTPStatus.NOT_FOUND, {"error": "Page not found."})
            return
        if self.headers.get_content_type() != "application/json":
            self.respond_json(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, {"error": "Send the order as JSON."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 1 <= length <= 32768:
                raise OrderError("The order request is empty or too large.")
            request = json.loads(self.rfile.read(length))
            result = self.gateway.submit(request, REP_ACCOUNTS, self.headers.get("Idempotency-Key"))
        except OrderError as error:
            self.respond_json(HTTPStatus.UNPROCESSABLE_ENTITY, {"error": str(error)})
            return
        except (ValueError, UnicodeDecodeError):
            self.respond_json(HTTPStatus.BAD_REQUEST, {"error": "The order could not be read."})
            return
        self.respond_json(HTTPStatus.CREATED, result)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=4178)
    parser.add_argument("--database", default="var/marketline.sqlite3")
    args = parser.parse_args()
    ledger = Ledger(args.database)
    gateway = OrderGateway(ledger)
    initialize_demo(ledger, gateway)
    handler = partial(SalesDeskHandler, ledger=ledger, gateway=gateway)
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        print(f"Marketline Sales Desk running at http://127.0.0.1:{server.server_port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
