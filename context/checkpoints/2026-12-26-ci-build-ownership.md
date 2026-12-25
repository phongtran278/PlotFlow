# 2026-12-26 — CI build ownership

Recorded 2026-12-25T17:27:15.552Z UTC. Public GitHub source refs and successful jobs are captured in [CI ownership](../../docs/operations/CI_BUILD_OWNERSHIP.md). GitHub is the build/test/release owner for UI and isolated staging services; Cloudflare is the runtime. Retain legacy production State API deployment route until dedicated replacement validated and approved. Other Pages targets require independent review. PR contains only public-safe documentation; external provider configuration and actual current deployment are separately verified via authorized dashboard, not Git history. No source or database changes, new release, or resource provisioning in this review PR.

Task [PF-CI-001](../tasks/PF-CI-001.md). Source refs: main 25f5ba8b324fd920f7a70ffd94a0cee4751e8d36; staging 2d1d4bfb96bb46fb2bbcabeea7b1d29aec1fcefa; release 9c1808c7c3b7fb98fdaa02a0fb939f6ee5e038f9.
