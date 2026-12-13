---
id: regression-coverage
name: Regression coverage for behavior changes
paths:
  - 'app/**'
mode: warning
report: coderabbit
---

For a new or changed application behavior, look for a test that exercises the affected path and asserts its expected result. An existing test can satisfy the check if it covers the new behavior. Pass for changes that affect only copy or styling. If coverage is missing, identify one behavior and the expected assertion. Use Inconclusive if the available files do not establish what is covered.
