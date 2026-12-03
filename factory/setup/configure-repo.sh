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
