"""Export the rep's visible accounts for route planning."""

import csv
from io import StringIO


def account_list_csv(accounts):
    buffer = StringIO(newline="")
    writer = csv.DictWriter(buffer, fieldnames=["id", "name", "territory", "delivery"], extrasaction="ignore")
    writer.writeheader()
    writer.writerows(accounts)
    return buffer.getvalue()
