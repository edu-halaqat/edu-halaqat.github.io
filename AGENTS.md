# Sanabil al-Wahy — agent collaboration protocol

Scope: the Sanabil application in this repository. Do not edit unrelated Tallam applications.

## Roles and branches
- Antigravity is the implementation agent. Fetch the latest `agents/staging`, create a unique `agents/antigravity/<task>` branch from it, implement a narrow task and open a pull request **to agents/staging only**. It must include a reproducible test report, exact head SHA, risks and rollback notes.
- Codex is an independent reviewer, not the author or merger. Review the exact PR diff and head SHA against the staging base, run the acceptance gate independently, and report actionable findings with severity and file/line. A new commit invalidates the earlier review.
- Human owner decides whether to merge into staging, and explicitly authorizes any separate release PR to main after staging verification. No agent may merge, approve on the owner's behalf, enable auto-merge, push to main, deploy, or use live database credentials.
- Use only synthetic records or authorized sterile local fixtures. No live student data, credentials, production mutations, or deployment operations; no secrets in commits or PRs.

## Review invariants
- An older operation must never overwrite a later grade, note, metric or draft or mark it server-confirmed prematurely; retry and queued acknowledgement must preserve latest user edits.
- Outcomes must remain isolated by student, account, circle and date. Do not regress role authorization, guarded RPCs, offline sync, or duplicate submission protection.
- Saving an outcome twice must not consume curriculum twice; prior completed plans and holidays must remain unchanged. For SQL changes, add synthetic isolated PostgreSQL tests and report what really ran.
- Keep tests honest: never weaken or skip an assertion to obtain a pass. Existing failure must be reported, never silently waived. Use `bash tests/agent-review-gate.sh` for the shared gate and `node tests/verify-agent-save-race.cjs` for the known concurrency acceptance suite.
- Protect this protocol and the CI gate from unrelated agent edits. Changes to permissions, CI, or this file require a separate owner-approved task.

## Review report format
PR URL and exact head SHA; test command and result; findings ordered critical/high/medium/low; data safety and scope; recommendation READY or CHANGES REQUIRED. No fabricated execution or approval.
