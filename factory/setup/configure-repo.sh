#!/usr/bin/env bash
# One-time GitHub settings for the factory. Run after `main` and `staging` are pushed:
#
#   bash factory/setup/configure-repo.sh OWNER/REPO
#
# Needs `gh` signed in as a repo admin. Safe to re-run.
set -euo pipefail

REPO="${1:?usage: configure-repo.sh OWNER/REPO}"

echo "→ Default branch: staging. Squash-only merges, auto-merge on, delete merged branches"
gh api -X PATCH "repos/${REPO}" \
  -f default_branch=staging \
  -F allow_auto_merge=true \
  -F allow_squash_merge=true \
  -F allow_merge_commit=false \
  -F allow_rebase_merge=false \
  -F delete_branch_on_merge=true > /dev/null

echo "→ Let workflows approve PRs (the risk gate approves ZERO-risk PRs); keep the default token read-only"
gh api -X PUT "repos/${REPO}/actions/permissions/workflow" \
  -f default_workflow_permissions=read \
  -F can_approve_pull_request_reviews=true > /dev/null

# GitHub blocks pull_request_target on public repos by default. The risk gate
# needs it and never runs PR code, so allow it for that one workflow only.
echo "→ Allow pull_request_target for risk-gate.yml only"
POLICY_NAME="Allow pull_request_target for the risk gate only"
if ! gh api -H "X-GitHub-Api-Version: 2026-03-10" "repos/${REPO}/actions/policies" \
    --jq '.policies[].name' | grep -qxF "$POLICY_NAME"; then
  gh api -X POST -H "X-GitHub-Api-Version: 2026-03-10" "repos/${REPO}/actions/policies" --input - > /dev/null <<JSON
{
  "name": "${POLICY_NAME}",
  "enforcement": "active",
  "conditions": { "workflow_path": { "include": [".github/workflows/risk-gate.yml"], "exclude": [] } },
  "rules": [ { "type": "restrict_action_events", "parameters": { "allowed_events": ["pull_request_target"] } } ]
}
JSON
fi

echo "→ Protect staging: CI + risk gate must pass, 1 approval, stale approvals dismissed on push"
gh api -X PUT "repos/${REPO}/branches/staging/protection" --input - > /dev/null <<'JSON'
{
  "required_status_checks": { "strict": false, "contexts": ["lint-typecheck-test", "risk-gate"] },
  "enforce_admins": false,
  "required_pull_request_reviews": {
    "required_approving_review_count": 1,
    "dismiss_stale_reviews": true,
    "require_last_push_approval": false
  },
  "restrictions": null,
  "required_linear_history": true,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON

echo "→ Protect main (production): PR + 1 human approval + CI"
gh api -X PUT "repos/${REPO}/branches/main/protection" --input - > /dev/null <<'JSON'
{
  "required_status_checks": { "strict": false, "contexts": ["lint-typecheck-test"] },
  "enforce_admins": false,
  "required_pull_request_reviews": { "required_approving_review_count": 1, "dismiss_stale_reviews": true },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON

echo "→ Labels"
gh label create factory --repo "$REPO" --color 5319e7 --description "Send this issue to the software factory" --force
gh label create ai-review --repo "$REPO" --color 1d76db --description "Run the AI code review on this PR" --force

echo
echo "Done. Still to do by hand:"
echo "  1. Install the Claude GitHub App on ${REPO}:  https://github.com/apps/claude"
echo "  2. Make a subscription token with: claude setup-token"
echo "     then store it:                 gh secret set CLAUDE_CODE_OAUTH_TOKEN --repo ${REPO}"
