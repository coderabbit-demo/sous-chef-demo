# Marketline Sales Desk

A runnable wholesale ordering desk for account reps. Browse seeded accounts, build a case-based order, find approved substitutes for out-of-stock items, and follow the order through a simulated ERP handoff.

## Run locally

```sh
python3 -m app.server --port 4178
```

Open `http://127.0.0.1:4178`. The app requires Python 3.12 or later. It uses a local SQLite ledger in `var/marketline.sqlite3`. The storefront preview and the Sales Desk share the seeded catalog.

When no substitutes qualify, the storefront dialog offers **Contact the Sales Desk**. The link opens an email draft with the SKU in the subject and uses the reserved demo address `sales@marketline.example`.

```sh
python3 -m unittest discover -s tests -v
node --check app/static/desk.js
node --test tests/storefront.test.mjs
```

`app/vendor/commerce_rules/` is the versioned policy snapshot from the sister `sous-chef-shared` repository. The receiving gateway and all accounts, inventory, prices, and order records are synthetic.

## Storefront support

When a storefront workflow has no available self-service next step, show a **Contact Sales Desk** option in the same view. For the demo, use the reserved address `sales@marketline.example` and identify it as a demo address. Open a message draft so shoppers can review what they share. Include a relevant public product SKU in the subject when available.
