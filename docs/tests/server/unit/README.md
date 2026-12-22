# Server unit tests

[Back to catalog](../../README.md)

Run `npm test` from `server`. Theme tests use temporary directories. Registration and lockout tests simulate hardware without opening sockets.

| ID | Summary |
| --- | --- |
| [SU0001](SU0001.md) | A theme archive creates a separate template with the original settings and images. |
| [SU0002](SU0002.md) | Copied images survive a missing source while linked images follow the current template. |
| [SU0003](SU0003.md) | Invalid requests and writes to a read-only location leave the saved design unchanged. |
| [SU0004](SU0004.md) | Malformed archives and unexpected archive members cannot create a template. |
| [SU0005](SU0005.md) | An image write failure preserves the previous manifest and readable logo. |
| [SU0006](SU0006.md) | Only the current master controls the registration phase. |
| [SU0007](SU0007.md) | Physical setup presses release the controller once per byte. |
| [SU0008](SU0008.md) | Wireless presses are ordered and deduplicated within each registration window. |
| [SU0009](SU0009.md) | A wrong grade deducts once and broadcasts the same exclusion to master and screen. |
| [SU0010](SU0010.md) | Only the current master can lift exclusions for the current revision. |
| [SU0011](SU0011.md) | Manual releases preserve exclusions and unlocking cannot reopen a graded buzz. |
| [SU0012](SU0012.md) | Radio input skips excluded teams in timestamp order and expires on navigation. |
| [SU0013](SU0013.md) | A rename keeps exclusions while a replacement team starts eligible with zero points. |
| [SU0014](SU0014.md) | Setup deduplicates saved exclusions and clears them for games with the rule off. |
| [SU0015](SU0015.md) | Serial input filtering, echo handling and resynchronization preserve the active buzz. |
