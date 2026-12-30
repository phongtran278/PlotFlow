# ISP direct Detail UI — staging merge checkpoint

Date: 2026-12-29 (Asia/Saigon).
- PR #417 exact head 121e0b613a1aff0178d2ecdf3b9460ef0bed1e8f passed full regression run 52537652817.
- Squash merged into qa/direct-staging-deploy only: 6d84cce73fbd179ec044b5af9129469b0b63a2c5.
- Post-merge push workflow 52538552680 started. At checkpoint, deploy outcome not yet verified. Do not claim live deployment until deploy-staging success and direct route confirmed.
- Direct route: https://plotflow-ui-staging.phongtran7076.workers.dev/admin?workspace=1913626a-9827-4f0e-bf36-53c54033b24b&team=b568beb3-7c11-4ae2-8abf-46325270ac38&lang=vi&view=detail-design
- No production actions; main was not targeted. Main observed after merge: 4bfdbc6bdcc1b6b1fc4296f3f908f57584d8438f (unrelated changes not attributable to this task). 
- Next: monitor run, verify deploy-staging success / deploy-production skipped; use authenticated browser to open route and check A.07.01 sample, price count, tab controls. Save final checkpoint.
