# Firmware unit tests

PlatformIO runs Unity tests of the wireless buzzer core without physical hardware.

[All test areas](../../README.md) · [Running the tests](../../../development.md#wireless-buzzer-firmware)

## Test cases

| ID | Summary |
| --- | --- |
| [FU0001](FU0001.md) | The buzzer stays awake while it receives regular active-game updates. |
| [FU0002](FU0002.md) | Clock synchronization uses the round-trip midpoint. |
| [FU0003](FU0003.md) | The shortest clock sample determines the offset. |
| [FU0004](FU0004.md) | Only the first matching clock reply counts. |
| [FU0005](FU0005.md) | New samples evict an old low-latency result. |
| [FU0006](FU0006.md) | A slow response preserves the earlier clock estimate. |
| [FU0007](FU0007.md) | A server restart resets clock synchronization. |
| [FU0008](FU0008.md) | An unreachable server eventually allows sleep. |
| [FU0009](FU0009.md) | Idle sleep begins only after the timeout. |
| [FU0010](FU0010.md) | Ending a game restarts the idle countdown. |
| [FU0011](FU0011.md) | Losing the server eventually ends an active game. |
| [FU0012](FU0012.md) | Sleep deadlines survive timer rollover. |
| [FU0013](FU0013.md) | A slightly future event counts as recent. |
| [FU0014](FU0014.md) | External power keeps an idle buzzer awake. |
| [FU0015](FU0015.md) | A powered buzzer stays awake after losing contact. |
| [FU0016](FU0016.md) | Heartbeats carry device and diagnostic data. |
| [FU0017](FU0017.md) | Heartbeats omit an empty case color. |
| [FU0018](FU0018.md) | Heartbeat charge is capped at 100 percent. |
| [FU0019](FU0019.md) | Only synchronized presses carry server time. |
| [FU0020](FU0020.md) | An undersized heartbeat buffer reports failure. |
| [FU0021](FU0021.md) | State parsing recovers game flags and acknowledgements. |
| [FU0022](FU0022.md) | Older state packets have safe defaults. |
| [FU0023](FU0023.md) | The state parser rejects unrelated and broken packets. |
| [FU0024](FU0024.md) | WiFi status omits the passphrase. |
| [FU0025](FU0025.md) | WiFi parsing preserves escaped values. |
| [FU0026](FU0026.md) | An explicit empty color clears a saved value. |
| [FU0027](FU0027.md) | Invalid case colors preserve existing settings. |
| [FU0028](FU0028.md) | Malformed WiFi settings preserve the SSID. |
| [FU0029](FU0029.md) | USB mode requires a response from the box. |
| [FU0030](FU0030.md) | USB mode falls back to WiFi after missed replies. |
| [FU0031](FU0031.md) | Unplugging immediately ends USB mode. |
| [FU0032](FU0032.md) | USB link tracking survives timer rollover. |
| [FU0033](FU0033.md) | Unanswered USB presses fall back to WiFi. |
