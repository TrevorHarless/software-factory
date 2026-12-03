# PlantPal: a software factory pilot

PlantPal is a small, fake plant-watering API. It exists so we can pilot an **AI software factory**: a maintainer labels an issue, agents plan and build it, CI checks it and classifies its risk, and only **zero-risk** changes merge to `staging` without a person.

```
issue + `factory` label
   │  factory-intake.yml
   ▼
orchestrator (Claude Code in Actions, factory/ORCHESTRATOR.md)
   ├─ planner     → plan posted on the issue
   ├─ implementer ┐
   ├─ verifier    ├─ revision loop, max 4 rounds
   └─ reviewer    ┘
   │  opens PR → staging
   ▼
ci.yml           lint, typecheck, tests              (required)
risk-gate.yml    risk tier + blast radius comment    (required)
ai-review.yml    AI code review comments             (advisory, on demand: `ai-review` label)
   ▼
ZERO risk → gate approves, auto-merges once CI is green
anything else → a person approves and merges
   │  `@claude …` on the PR sends it back for another round (factory-revise.yml)
```

## Risk tiers

Defined in [`factory/risk-rules.yml`](factory/risk-rules.yml). A PR's tier is its riskiest file; files no rule names are **medium** (fail closed).

| Tier | Examples | Merge |
|---|---|---|
| 🟢 zero | `docs/**`, `*.md`, `src/copy/strings.json` | Auto |
| 🟡 low | `src/plants/**`, `tests/**` | Person |
| 🟠 medium | `src/reminders/**`, `src/app.ts`, unknown files | Person |
| 🔴 high | auth, billing, migrations, dependencies, and the factory itself (`factory/`, `.github/`, `.claude/`, `CLAUDE.md`) | Person |

The blast radius comes from [`factory/journeys.yml`](factory/journeys.yml), which maps customer journeys (sign in, manage plants, reminders, upgrade) to code paths.

## Why the gate can be trusted

- **The agent never decides its own risk.** The risk gate runs in CI from the *base* branch's copy of the rules, through `pull_request_target`. It reads the PR's file list but never runs the PR's code, so a PR cannot loosen the rules that judge it.
- **Changes to the factory are HIGH risk**, so the factory cannot quietly edit its own gate, prompts or workflows.
- **Labels are output, not input.** Adding `risk:zero` by hand does nothing. The gate approves or doesn't.
- **Auto-merge needs every condition:** zero risk, same-repo branch (never a fork), not a draft, CI green. A later push that raises the risk dismisses the gate's approval and turns auto-merge off.
- **Starting a run costs a label.** Only people with triage or write access can label, so outsiders can open issues but can't spend tokens. Read an outsider's issue before you label it: its text becomes the agent's task.

## Setup

1. Push `main` and `staging` (`staging` is where the factory merges, `main` is production).
2. Run the settings script (repo admin):
   ```bash
   bash factory/setup/configure-repo.sh TrevorHarless/software-factory
   ```
3. Install the Claude GitHub App on the repo: <https://github.com/apps/claude>.
4. Create a subscription token and store it as a secret (paste the token when asked):
   ```bash
   claude setup-token
   gh secret set CLAUDE_CODE_OAUTH_TOKEN --repo TrevorHarless/software-factory
   ```
   Runs then use your Claude plan's usage limits. For a shared team setup, use an API key instead: store it as `ANTHROPIC_API_KEY` and change `claude_code_oauth_token` to `anthropic_api_key` in the three Claude workflows.

## Try it

Open an issue with the **Factory task** template, then add the `factory` label. Good first runs, one per tier:

| Issue | Expected tier |
|---|---|
| Add aloe vera (every 14 days) to the watering guide | 🟢 zero → auto-merges |
| Reword the free-plan limit message to mention the price | 🟢 zero (strings.json) |
| Let a plant be renamed: `PATCH /plants/:id` | 🟡 low |
| Snooze a reminder for one day | 🟠 medium |
| Raise the free plan limit to 5 plants | 🔴 high (billing) |

## Run the app

```bash
npm ci
npm test
PLANTPAL_WEBHOOK_SECRET=dev npm start
```

See [`docs/api.md`](docs/api.md) for the routes.

## Known gaps in the pilot

- Risk is path-based only. A model-judged middle band (for example, "is this `src/plants` change really LOW?") is a next step.
- Blast radius uses the path map, not an import graph.
- One repo. `factory/registry.yml` is where multi-repo routing would start.
- AI review only runs when someone adds the `ai-review` label, to save usage. To re-run it, remove the label and add it again.
- `enforce_admins` is off, so repo admins can still bypass the gate.
