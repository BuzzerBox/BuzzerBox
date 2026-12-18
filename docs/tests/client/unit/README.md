# Client unit tests

Karma runs the Jasmine specs in Chrome.

[All test areas](../../README.md) · [Running the tests](../../../development.md#tests-and-lint)

This catalog is partial. Existing tests are being added incrementally.

## Test cases

| ID | Summary |
| --- | --- |
| [CU0002](CU0002.md) | Subscribers see the current connection state and no extra loss events during retries. |
| [CU0003](CU0003.md) | A screen follows the initial master status and updates, including games from older servers. |
| [CU0004](CU0004.md) | Every new interruption must last three seconds before the screen displays its notice. |
| [CU0005](CU0005.md) | Switching between a missing master and a local outage preserves the original notice delay. |
| [CU0006](CU0006.md) | The master locks immediately on local connection loss and ignores the screen’s master status. |
| [CU0007](CU0007.md) | Destroying the play view releases the modal and cancels its pending message. |
