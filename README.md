# pscan-bounded

A bounded TCP port scanner for a single host. It probes an explicit port range
with a fixed worker pool, so the run stays predictable on shared networks and
never fans out past the cap you set.

The scanner uses Node 22 built-ins only: `node:net` for sockets, `node:util`
for argument parsing, `node:test` for the suite. No build step, no packages.

## Quick start

```
git clone https://github.com/evgen5sf/pscan-bounded
cd pscan-bounded
node --experimental-strip-types src/cli.ts 127.0.0.1 --ports 8000-8100 --concurrency 32
```

## Flags

| flag | default | bounds | notes |
| --- | --- | --- | --- |
| `--ports` | `1-1024` | 1..65535 | one port, an inclusive range, or a comma list |
| `--concurrency` | `32` | 1..256 | sockets in flight at once |
| `--timeout` | `750` | 50..10000 | per-socket timeout in milliseconds |
| `--json` | off | | print one JSON document instead of lines |

The host is a positional argument and exactly one host is scanned per run.

Exit codes: `0` when the scan completes, `1` when the arguments are rejected.

## Sample run

```
$ node --experimental-strip-types src/cli.ts 127.0.0.1 --ports 8000-8003
8000 open 0.412
8001 closed 0.208
8002 closed 0.191
8003 open 0.377
2 open of 4 probed in 12.4 ms
```

`--json` returns `{"host": ..., "summary": {...}, "results": [...]}` with the
same per-port fields, which is handy when the output feeds another script.

## Tests

```
node --experimental-strip-types --test tests/
```

The suite starts throwaway listeners on loopback, then checks range parsing,
state mapping, summary counts, and argument validation.
