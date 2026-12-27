<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Performance profile
- Tier: S+ / early M  (decided 2026-12-27)
- Expected users (6 months): 100–1,000 (small/medium construction companies)
- Biggest growing tables: BoqItem, CostLedger, AuditLog, StockMove, DailyReport, SupplierOffer, DocumentAttachment (~10k–100k rows/year)
- Freshness needs: Real-time for finance & inventory (CostLedger, StockMove); within ~1 minute for everything else
- Images: Heavy daily site photo galleries and large PDF/DWG drawings (DocumentAttachment)
- Infra budget: Existing stack (PostgreSQL 16, Redis 7 for rate limiting, S3/MinIO or external mount); no extra paid services required yet
- Always use the `speed-engineer` skill when touching DB queries/schema, lists, data fetching, images or loading states.

## Testing policy
- All automated tests for `ERPsys` live in a single consolidated file: `tests/all.test.ts`.
- Always append new tests inside a labeled section block in `tests/all.test.ts`.
- Never create new `*.test.ts` or `*.spec.ts` files.
