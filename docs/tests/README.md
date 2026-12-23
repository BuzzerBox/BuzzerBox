# Test catalog

Browse documented test cases by area. Each ID links to a procedure, expected results and the source test.
Each test definition has one entry. A parameterized test may produce multiple results under the same ID.

| Area | ID prefix | What the tests exercise |
| --- | --- | --- |
| [Client unit](client/unit/README.md) | CU | Angular components, services and helpers |
| [Client end-to-end](client/e2e/README.md) | CE | Browser sessions interacting through the game server |
| [Server unit](server/unit/README.md) | SU | Game and theme storage, archive transfers, scoring, buzzers and round transitions |
| [Firmware unit](firmware/unit/README.md) | FU | Wireless buzzer logic on a host computer |

Search for the ID in test names or reports.
For test commands see [Development setup](../development.md#tests-and-lint).

Use [the documentation skill](../../.agents/skills/document-tests/SKILL.md) to add or update entries.
From the repository root, run `node .agents/skills/document-tests/scripts/validate-tests.mjs` to check the catalog.
