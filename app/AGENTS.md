# App-specific implementation rules

The repository root `AGENTS.md` and `docs/product/keyword-system.md` remain normative. This app stays mock/dry-run until explicit owner approval and all cost, rights, capability and account gates pass. Do not relax the literal safe flags in `src/config.ts` to enable live providers without implementing and testing their full guard paths. The existing n8n and PostgreSQL containers are outside this Compose project.

Run `corepack pnpm check` and the isolated integration script before marking a task done. Record actual outcomes in `work/implementation-log.md` at the repository root. Never mark an inactive n8n workflow as functionally complete merely because it imported.
