# ISP Detail UI staging release candidate

Date: 2026-12-29 Asia/Saigon. User asked to replace technical config experience with direct Detail screen and deploy staging.

- Existing saved ISP configuration v2: project 1913626a-9827-4f0e-bf36-53c54033b24b, team b568beb3-7c11-4ae2-8abf-46325270ac38.
- Isolated release branch task/PF-ISP-DETAIL-STAGING-01 from qa/direct-staging-deploy 272f880f6034a587e59c8a447204155c3cebf9db; PR #417 to qa/direct-staging-deploy only, head 121e0b613a1aff0178d2ecdf3b9460ef0bed1e8f.
- Direct URL (not verified deployed at this checkpoint): https://plotflow-ui-staging.phongtran7076.workers.dev/admin?workspace=1913626a-9827-4f0e-bf36-53c54033b24b&team=b568beb3-7c11-4ae2-8abf-46325270ac38&lang=vi&view=detail-design
- Implementation: authenticated existing configured workspace loader; explicit view param + high-rise detail module; three-pane responsive editor, CSV inventory selection, ISP reference-only sample, 1–6 price count, typography, eight local asset slots with no upload, fixed assets retained when switching units; unit-specific assets cleared. Normal workspace still accessible; no new public project or production update.
- 3 Node unit tests passed locally (6 layouts, strict exact VND string grouping, sample isolation and no invented view). CSS and JSX visual smoke pending; existing app full regression CI run 52537652817 in progress. 
- Limitations: draft edits are session-only; no persistent template/asset changes, exact floor highlight, multi-price Excel mapping, or export. No production action. Do not tell user staging is deployed until verified deploy job success and direct URL visual smoke.
