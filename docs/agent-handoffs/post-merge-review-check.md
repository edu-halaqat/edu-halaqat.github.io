# Post-merge staging verification — #124

This documentation-only PR is a coordination probe created by Omar, not an Antigravity implementation. It starts from the owner-authorized staging merge `00710c007c981f4d41a3dd264fd3ba395cb8a8d8` (#121). The prior reviewed head was `ca988f248523d56d6fea2e441aba1a453b25cb8e`, with 11 successful CI workflows and a Codex receipt with no findings.

## Acceptance

- Run the unchanged GitHub Actions gate on a PR to `agents/staging`; the expected result is success including T02 and T06. Actual results must be read from CI, not assumed here.
- Observe whether the native Codex bot starts a review on opening this ready-for-review PR, without a manual mention. If it does not, record that automatic review remains unverified; use a manual trigger only after recording the result.
- No app, tests, workflow, permissions, or AGENTS.md changes. No live data, credentials, production access, main changes, deployment, or merge of this probe without separate owner approval.
- Rollback: close this probe and delete its isolated branch. No runtime changes.

Tracking: #124. Prior connection-check draft #123 remains separate.
