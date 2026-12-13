---
id: shared-substitution-policy
name: Reuse existing business rules
paths:
  - 'app/**'
mode: error
report: coderabbit
---

When a change introduces or modifies a business rule, look for an existing implementation in this repository or a linked repository. Compare observable behavior such as eligibility, validation, selection, or state transitions. Different names and call sites can implement the same rule.

Pass when the change reuses the existing rule, implements a materially different requirement, or leaves business rules unchanged. Presentation-only changes are fine.

Fail only when you can point to both the new implementation and an existing rule that serves the same purpose. Cite the relevant files or symbols, explain where the behavior could drift, and suggest a way to reuse the rule. Use Inconclusive if the available evidence cannot establish whether the implementations serve the same purpose.
