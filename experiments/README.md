# Experiments

Agent-agnostic experiment workspaces for this monorepo.

- Problem-first: Organize by experiment (problem/project), not by agent (tool).
- Isolated from consolidated code: Experiments live here (`/experiments/`), not
  in `bun-one/` or `deno-one/`, etc
- Isolated from legacy root: Separate from the unorganized project pile.
- Temporary by design: Experiments are for evaluation, not permanent homes.

## Status

Three seeds were built, 12 times in all, and the seeds record the winners. The
implementations were removed on 2026-12-31. To see them:

```bash
git ls-tree --name-only 9306282ac experiments/
```

## Terms

- Agent (Runner): The program hosting the AI session (Codex CLI, OpenCode,
  Claude Desktop, Kilo, etc.).
- Harness (Workflow/Loop): Repeatable process layered on an agent (agentic-cli's
  `/ticket → /commit` flow, oh-my-opencode, etc.).
- Experiment: Time-boxed project evaluating a code idea and/or agent/harness.

## Directory Structure

Each experiment is a seed and a subdirectory:

- `seeds/<slug>.md`: reusable idea specs (1 seed → many experiments)
- `<slug>-<variant>/` (recommended naming; not enforced)
  - variant examples: `opencode-gpt-53`, `claude-opus-46`
  - `README.md`: required
  - Harness artifact: `AGENTS.md`, `CLAUDE.md`, `thoughts/`, ... not proscribed
    (yet)

### Recommended Artifacts

- `AGENTS.md`: Per-experiment workflow and tooling rules (might depend on
  harness).
- `PLAN.md`: A living plan doc with these sections: harness, goal, milestones
  (checkbox list), decisions/notes, and Session Audit Trail.

## Shared Reference Docs

Cross-experiment implementation notes that seeds can reuse:

- `BUN_TANSTACK.md` - Bun + TanStack Start bootstrap and runtime notes
- `ELIXIR.md` - Phoenix + Ash + LiveView + SQLite notes
- `STYLING.md` - reusable theming, dark mode, and UI styling guidance

### README Recommendations

- Name: Title matches directory name.
- Harness/workflow goal: What process is being evaluated.
- Problem/code goal: What the experiment builds or tests.
