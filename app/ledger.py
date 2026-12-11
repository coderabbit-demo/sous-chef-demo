"""SQLite order and inventory ledger for the simulated ERP."""

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from .catalog import PRODUCTS

SCHEMA = """
CREATE TABLE IF NOT EXISTS inventory (
    sku TEXT PRIMARY KEY,
    available INTEGER NOT NULL CHECK(available >= 0)
);
CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id TEXT NOT NULL,
    request_id TEXT NOT NULL UNIQUE,
    request_json TEXT NOT NULL,
    delivery_date TEXT NOT NULL,
    status TEXT NOT NULL,
    erp_reference TEXT,
    total_cents INTEGER NOT NULL,
    lines_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    action TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
"""


class Ledger:
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)

    @contextmanager
    def connect(self):
        connection = sqlite3.connect(self.path, timeout=5)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    def initialize(self):
        with self.connect() as connection:
            connection.execute("PRAGMA journal_mode = WAL")
            connection.executescript(SCHEMA)
            connection.executemany("INSERT OR IGNORE INTO inventory VALUES (?, ?)", (
                (product.sku, product.stock) for product in PRODUCTS
            ))

    def stock(self):
        with self.connect() as connection:
            return dict(connection.execute("SELECT sku, available FROM inventory"))

    def orders(self):
        with self.connect() as connection:
            rows = connection.execute("SELECT * FROM orders ORDER BY id DESC").fetchall()
            return [public_order(row) for row in rows]


def public_order(record):
    return {
        "order_id": f"SO-{4100 + record['id']}",
        "account_id": record["account_id"],
        "delivery_date": record["delivery_date"],
        "status": record["status"],
        "erp_reference": record["erp_reference"],
        "total_cents": record["total_cents"],
        "lines": json.loads(record["lines_json"]),
        "created_at": record["created_at"],
    }
