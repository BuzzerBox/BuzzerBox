---
name: document-tests
description: Maintain BuzzerBox test IDs and English Markdown catalogs when adding, modifying, moving or removing automated tests, or when asked to document or audit tests. Running tests alone does not require edits.
---

# Document tests

Work from the repository root. For audits report findings without edits. For implementation, cover only affected definitions or the requested backlog. Read the actual assertions, setup, shared helpers and fixtures before describing behavior.

## Identify cases

Use one ID per Jasmine `it`, Playwright `test` or Unity test function registered with `RUN_TEST`. Keep loops, data variants, assertions and Playwright steps on that page. Treat Angular component and service specs as client unit tests. Use these directories under `docs/tests/` and prefixes:

| Area | Unit | E2E |
| --- | --- | --- |
| client | CU | CE |
| server | SU | SE |
| firmware | FU | FE |
| shared | SHU | — |

For each new case use the next number above all active and retired IDs in the area, padded to at least four digits. Check source and catalog including local changes. Preserve IDs on rename or move within the area. When changing areas retire the old ID and assign a new one. Before integration compare with the available target branch for concurrent allocations. Renumber only the new conflicting case and update all its references.

Prefix JS/TS titles with `[CU0001] ` or the appropriate ID. In Unity use `test_FU0001_description` in the function and registration. Check exact-name filters and references. Preserve test behavior. Do not assign IDs to steps or suites.

## Maintain the catalog

- Follow [the overview](assets/overview-template.md) and [the detail page](assets/test-template.md). Add a category only with its first test and link it from the catalog root. Keep partial coverage explicit until verified.
- Place `<ID>.md` beside its `README.md`. Link relatively to the source file, include the exact title or function in backticks and the suite where applicable. For generated cases use the literal title template and describe all variants.
- Write one short English sentence without Markdown table delimiters and copy it exactly into both summaries. Sort active rows by ID. Describe relevant preconditions, numbered actions and observable assertions, matching step numbers for long scenarios. Keep runtime results out of the catalog.
- On removal delete the detail page and active row, then record the ID and former summary as a bullet (`- CU0001 – Previous summary`) under `## Retired IDs` in the overview. Never recycle it.
- Run `node .agents/skills/document-tests/scripts/validate-tests.mjs`. Resolve errors and review uncovered cases in the changed files. The checker recognizes conventional single-line declarations in the current suites. Inspect unusual syntax manually and extend discovery when introducing new runners. Check the affected tests when renaming them and report any unverified results.
