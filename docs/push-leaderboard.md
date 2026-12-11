# Leaderboard overtake push ("Maya just passed you on the leaderboard.") - design

Status: implemented on the push-notifications branch, inert until merged, the cron
secrets exist, and APNs is configured. Nothing is deployed.

## Why it cannot be a local notification

A rank change is produced by OTHER people's study activity while the app is closed.
Unlike due counts or daily goals, no open-anchored schedule can know it happened.
It needs the server to notice the change and push, like cards-ready and friend-joined.

## What exists

- Rank order is computed in `getRanks` (src/lib/friends.functions.ts) from each
  person's study days this week (`studyDays`), friends only, plus the viewer.
- Push sending exists on this branch: `sendPushToUser` (src/lib/push.server.ts),
  inert until APNs env is configured.
- Per-user state lives in profiles.settings JSON (no schema changes).

## Design

A periodic job, hourly at most:

1. For every user who has at least one push token (settings.pushTokens non-empty)
   and at least one friend, compute the current friend-leaderboard order
   (same rule as getRanks).
2. Compare with the user's stored snapshot `settings.rankSnapshot`:
   `{ weekStart: string, aheadOfMe: string[] }` (friend ids ahead of me this week).
3. For each friend id in the current ahead list that was NOT in the stored ahead
   list, send exactly one push: "{Name} just passed you on the leaderboard."
   Name from profiles.display_name (fallback via auth metadata like `person()`).
4. Write the new snapshot.
5. First run for a user stores the baseline and sends nothing.

Rules:
- At most one overtake push per user per run, and per friend per week (the
  snapshot's ahead list doubles as the dedup record).
- Ties never notify (position computed strictly by the existing ordering).
- Week rollover (Monday local week boundary used by studyDays) resets the snapshot.
- Send window: 9:00-20:30, currently computed in America/Los_Angeles for everyone.
  Known limitation: no per-user timezone is stored server-side (the app only ever
  passes tz at request time), so a user outside PT could get an overtake push at
  an odd hour. If StudyLamb gains non-PT users, store a timezone at signup or
  first open and compute the window per user.
- Opt-in honored automatically: no token, no push.

Implementation: src/lib/leaderboard-push.server.ts (runLeaderboardPush),
scripts/leaderboard-push.ts (bun entry), .github/workflows/studylamb-leaderboard-push.yml
(hourly cron at :17 plus manual dispatch; scheduled runs start only after merge).

## Runner: scoped internal interface

The job runs INSIDE the existing deployed server, which already holds the
service-role key for its own work. The only new secret anywhere is
LEADERBOARD_JOB_SECRET: a single-purpose bearer token that can trigger this one
endpoint and nothing else. No database key and no APNs key is copied to GitHub.
Cost: one curl from an hourly ubuntu-latest run, under a minute, free on this
public repo (only larger runners bill). APNs has no per-push charge. Actual
sending stays doubly gated: the sender is inert without APNS_* env, and
APNS_ALLOWED_USER_IDS fails closed (unset or empty = nobody) until isolated
closed-app receipt is demonstrated and rollout is confirmed with "*".

## Verification (isolated, before any user sees it)

Two QA accounts friended, one QA device with the TestFlight build:
baseline run (no push), QA-B passes QA-A (a few reviews), run job once by hand,
expect exactly one lock-screen push on the QA device with the app fully closed,
and a second manual run sends nothing (dedup).
