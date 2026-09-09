# Post-course checklist: what to reconsider re-adding

The pre-course config lives in `~/agent-config-backup-2026-08-31/` (see
[`RESTORE-CONFIG.md`](./RESTORE-CONFIG.md) for the mechanical steps). This
file is the judgment-call side: after finishing the crash course, decide item
by item whether each thing is still worth having, rather than restoring the
whole archive wholesale.

- [ ] **`context7` MCP** (`npx -y @upstash/context7-mcp`) - docs lookup.
      Low-risk, no state, easy to re-add anytime. Also documented in
      [`../../MCP.md`](../../MCP.md).
- [ ] **`playwright` MCP** (`npx -y @playwright/mcp@latest`) - browser
      automation. Same story: low-risk, easy to re-add.
- [ ] **`herdr-agent-state.sh` hook** - don't restore the archived copy, it's
      stale. Herdr (the terminal workspace manager, `~/.config/herdr/`) can
      reinstall it directly and will write a newer version than the archive
      has: `herdr integration install claude`. Verify after with
      `herdr integration status`. Codex and opencode's herdr hooks were never
      removed - they just show "outdated" and can be refreshed the same way
      (`herdr integration install codex` / `opencode`).
- [ ] **`gopls-lsp` plugin** (+ `claude-plugins-official` marketplace clone,
      454 files) - same "who set this up and why" question before restoring.
- [ ] **`settings.json` extras** worth a second look once the course habits
      are settled: `effortLevel: medium`, `skipDangerousModePermissionPrompt`,
      `voiceEnabled`, `tui: fullscreen` - decide which still make sense vs.
      what the course taught you to prefer instead.
