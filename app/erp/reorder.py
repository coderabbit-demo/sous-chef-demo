"""Build a reorder from a prior Sales Desk order in the demo ledger."""

from datetime import date
import uuid


def queue_reorder(ledger, previous_order_id):
    previous = next((order for order in ledger.orders() if order["order_id"] == previous_order_id), None)
    if previous is None:
        return None
    previous_id = int(previous_order_id.removeprefix("SO-")) - 4100
    with ledger.connect() as connection:
        copied = connection.execute(
            """INSERT INTO orders (account_id, request_id, request_json, delivery_date,
                                   status, total_cents, lines_json)
               SELECT account_id, ?, request_json, ?, 'Queued', total_cents, lines_json
               FROM orders WHERE id = ?""",
            (f"reorder-{uuid.uuid4()}", date.today().isoformat(), previous_id),
        )
    return {"order_id": f"SO-{4100 + copied.lastrowid}", "status": "Queued"}
