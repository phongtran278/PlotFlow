# ISP Detail staging deploy retry

- PR #417 passed run 52537652817, merged only into staging at 6d84cce73fbd179ec044b5af9129469b0b63a2c5.
- Push run 52538552680 first attempt failed at Browser raster and navigation regression; job 162550052040 logs show page.waitForFunction timeout 10000 ms, app/tools/browser-smoke-memory.mjs:989, existing legacy pen shape undo/redo assertion for AS83-32. No evidence the new route was involved; cause not yet established. Unit tests, build, asset audit passed. Deploy-staging and deploy-production both skipped.
- Requested rerun of failed jobs on the same exact commit, success response; new media job 162553585471 queued. Do not bypass regression or claim deployment.
- Direct intended route: https://plotflow-ui-staging.phongtran7076.workers.dev/admin?workspace=1913626a-9827-4f0e-bf36-53c54033b24b&team=b568beb3-7c11-4ae2-8abf-46325270ac38&lang=vi&view=detail-design
- After successful retry, verify deploy-staging success, deploy-production skipped, then open and exercise ISP route in authenticated browser. If timeout repeats, investigate legacy regression and isolate genuine fix before deployment. No production changes.
