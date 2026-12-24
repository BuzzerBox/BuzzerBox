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
| [SU0016](SU0016.md) | A mixed draft preserves the last playable version even before its first game. |
| [SU0017](SU0017.md) | Loading and resuming a played format 4 game leaves its original definition untouched. |
| [SU0018](SU0018.md) | Invalid boards, duplicate IDs and unknown modes or formats fail validation. |
| [SU0019](SU0019.md) | Archive and question transfers include protected media from pools and reserves. |
| [SU0020](SU0020.md) | Round transitions block buzzers and reject invalid, duplicate and delayed commands. |
| [SU0021](SU0021.md) | The server checks the stored version before accepting a shortened setup. |
| [SU0022](SU0022.md) | Mixed archives and JSON preserve stable progress when the local version number changes. |
| [SU0023](SU0023.md) | Replacing the master during asynchronous validation prevents the previous setup from starting. |
| [SU0024](SU0024.md) | The server validates every pool member and rejects inconsistent saved tile references. |
| [SU0025](SU0025.md) | Only an eligible current attempt can change scores or consume a tile. |
| [SU0026](SU0026.md) | Radio eligibility and serial release preserve the per-tile exclusion list. |
| [SU0027](SU0027.md) | Screen packets withhold private pool data and disclose answers only on request. |
| [SU0028](SU0028.md) | A stored draw precedes activation and a failed initial save blocks startup. |
| [SU0029](SU0029.md) | An archive retains draws across rounds and a changed roster drops an orphaned buzz. |
