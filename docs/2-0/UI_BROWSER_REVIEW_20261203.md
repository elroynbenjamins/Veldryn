# Browser UI 2.0 review — 2026-12-03

Pinned source: consolidated UI candidate f32cf551490db193d4ee6d33fc4e8995d8b488ba (PR #2291). The browser catalogue defaults to the real GameShellV2Review fixture, with existing legacy screens available for comparison. No duplicate game mockup, App routing, account login, production credentials, or live gameplay settlement is added. Existing artwork and 2.0 components are reused as available; unfinished screens retain their existing preview limitations.

This branch alone may export and deploy to Cloudflare Pages preview branch ui-2-0 in the existing veldryn-review project. The main review URL is not replaced. Preview hosting is not an authentication boundary; do not enter credentials or real player data. The workflow retains typecheck and existing review tests and adds shell validation and an export artifact. A hosted URL must be verified by the workflow before reporting publication. Native QA and production release remain separate.
