# Server unit tests

[Back to catalog](../../README.md)

Run `npm test` from `server`. Each test uses its own temporary directory.

| ID | Summary |
| --- | --- |
| [SU0001](SU0001.md) | A theme archive creates a separate template with the original settings and images. |
| [SU0002](SU0002.md) | Copied images survive a missing source while linked images follow the current template. |
| [SU0003](SU0003.md) | Invalid requests and writes to a read-only location leave the saved design unchanged. |
| [SU0004](SU0004.md) | Malformed archives and unexpected archive members cannot create a template. |
| [SU0005](SU0005.md) | An image write failure preserves the previous manifest and readable logo. |
