# CMS staging release checkpoint — 2026-12-26

**State: blocked on private database connectivity, not on source CI.**

- Staging-only rollout authorized; production, Engine, real-user grants, network and security settings excluded. No additional resources provisioned.
- Reconfirmed candidate [#361](https://github.com/phongtran278/PlotFlow/pull/361) head `9940263a2e0bb6def7180078406c03ec961d64f5`, existing successful CMS/general CI, staging `2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa`, and production `9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9` before the attempt.
- Azure portal confirmed dedicated CMS staging database exists, server ready with private networking and TLS. The existing Cloud Shell had PostgreSQL client utilities. One targeted read-only connection to the CMS staging database timed out; no SQL was executed. Database role, migration state, recoverable backup, and Worker binding/flag remain unverified. No application, database, provider configuration, or production changes performed.
- Resume [release checklist](../tasks/PF-CMS-06B-RELEASE-01.md) only using an existing authorized private-network PostgreSQL session with scoped migrator access and a secure persistent CMS-only backup destination. No firewall changes or new resources as a workaround. Apply only missing 005–008 after verifying backup and schema; then merge the exact compatible candidate, monitor staging deploy, enable flag, and run synthetic acceptance. Do not infer live readiness from CI alone.

This record intentionally omits provider account, network addresses, resource identifiers and credentials.
