---
id: api-compatibility
name: Preserve existing API contracts
paths:
  - 'app/**'
mode: error
report: coderabbit
---

Check whether the PR removes or renames an API route or changes an existing request, response, status code, or field meaning in a way that breaks an existing caller. Pass when contracts are unchanged or the change preserves compatibility. Fail only when you can point to a caller affected by an incompatible change. Name the caller and the mismatch.
