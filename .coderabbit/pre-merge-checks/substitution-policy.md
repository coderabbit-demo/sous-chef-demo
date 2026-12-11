---
id: shared-substitution-policy
name: Shared substitution model
paths:
  - 'app/account_insights.py'
  - 'app/server.py'
  - 'app/static/**'
mode: error
report: platform
---

Examine the changed code for new or modified logic that chooses, ranks, or infers replacements for out-of-stock products. The canonical policy is `commerce_rules/substitutions.py` in `coderabbit-demo/sous-chef-shared`. The app imports its versioned copy as `app.vendor.commerce_rules.substitutions.rank_substitutes`.

Pass when changed code calls the canonical function directly or uses the existing `/api/substitutions` endpoint. Also pass when there are no changes to replacement eligibility or ranking, or when a change only decides which unavailable products to display.

Fail when a page or route selects replacement candidates, applies its own compatibility rules, or ranks alternatives using a new implementation. Give the filename and function, link the canonical source when available, and explain how to reuse it. Use Inconclusive when the changed behavior cannot be determined from the accessible evidence.
