# Hood Dokku Doctor

Read-only diagnostics for Dokku applications. Spot missing domains, disabled proxies, unusual listener ports and stopped apps without changing server configuration.

Built by Michel Brotherhood. Node.js 22+, no runtime dependencies. This is an independent tool, not an official Dokku project.

## Try it without a VPS

```sh
npm test
npm run demo
node src/cli.js --fixture examples/healthy.json --json
```

The sample uses invented names and contains no customer data.

## Run on your Dokku host

Copy or clone the project to the server, then use an account already allowed to run Dokku:

```sh
node src/cli.js --app my-app
node src/cli.js --app my-app --json
```

The tool does not elevate privileges, connect through SSH, change configuration, restart containers or inspect environment variables. It runs only:

```
dokku domains:report my-app
dokku ports:report my-app
dokku proxy:report my-app
dokku ps:report my-app
```

Each command has a 15-second timeout and a 1 MiB output limit. Raw command errors are omitted from the report. JSON output includes findings and the app name, not raw report output. Keep operational reports private.

## Read the result

| Status | Meaning |
|---|---|
| PASS | The reported value satisfies this limited check |
| WARN | Review the configuration; intentional worker/custom-port setups can warn |
| UNKNOWN | Report unavailable, missing field or unsupported format |

Exit codes: `0` all checks pass, `1` warnings or unknown checks, `2` invalid arguments/input.

A nonstandard HTTPS listener such as `https:5000:5000` raises a warning. It does not prove traffic is routed to the wrong app. Worker applications may intentionally have no domains or proxy.

The parser uses documented text report fields. Dokku/plugin output can change; unknown formats stay UNKNOWN. Validation so far uses fixtures and an injected command runner, not a live Dokku server. Node 24 was tested locally; CI is configured for Node 22 and 24.

## Find duplicate domains offline

```sh
node src/cli.js --inventory examples/duplicate-domains.json --json
```

An inventory is `{ "schemaVersion": 1, "apps": [snapshotA, snapshotB] }`, where each entry follows `examples/healthy.json`. Only enabled app domain assignments participate. Domains are normalized for case, a final dot and IDN/Punycode. Repetition within one app is deduplicated. The same hostname assigned to distinct apps produces a warning with the affected app names.

Wildcard overlap is not evaluated: `*.example.com` and `shop.example.com` are different entries. Identical wildcard assignments are reported. Missing reports remain UNKNOWN, even when no duplicates were found. Input inventories can contain private domains and should stay local.

## What this version does not verify

DNS resolution, HTTP availability, TLS expiry, wildcard routing precedence, database backups and restore integrity. A passing process report does not prove application health. These checks require separate evidence.

## Development

Tests use Node's built-in runner. No installation is needed. CI runs tests and the offline demonstration.

Future changes should include a reproducible failure, fixtures, implementation and validation in one useful pull request. Suggested next milestones:

1. Live collection of multi-app inventories, with explicit app selection.
2. Opt-in DNS/HTTP/TLS probes with timeouts and redirect limits.
3. Backup evidence: last successful export and restore test, rather than guessing from a cron entry.

## References

- https://dokku.com/docs/configuration/domains/
- https://dokku.com/docs/networking/port-management/
- https://dokku.com/docs/networking/proxy-management/
- https://dokku.com/docs/processes/process-management/

## License

MIT, copyright Michel Brotherhood. See LICENSE.
