<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- Gems: every AI server function charges via the `spend_gems` RPC before doing work and refunds via `credit_gems` (service role) on failure; prices live in `src/lib/gems.ts` with a margin test; there are no hard size caps — cost scales with `UNITS` steps (characters, file bytes, clips, recording length) and servers top up mid-task when work runs longer than quoted, and prices must cover 2x worst-case AI after payment fees and overhead share. Why: users must never get paid AI work for free, and failed work is never billed.
- `lessonPlan` (`src/lib/pacing.ts`) feeds study pages, home numbers, reminders and the streak calendar. Why: one plan everywhere.
- Scripts use a dedicated material MIME marker and literal passage cards; script and class Memorize share one screen, controls, on-card input and saved DrawLayer strokes, with strict progressive scoring selected by material type. Script Listen preserves passage order. Why: identical interactions must not drift into separate exercises or paraphrase scripts. Memorize looks like Flashcards but never flips; keys come from the window or the touch-only in-app keyboard; no passage labels.
- Section colors come from `html[data-section]` set in `__root.tsx` (learn vs quiz). Why: same color means the same thing on every screen.
- Brand artwork is rendered through the shared BrandLogo component and asset pointer; StudySplash handles route loading. Why: welcome, courses and loading screens stay consistent without duplicating artwork references.
- Exam layouts reserve shared header space and expose distinct overview and study tabs. Why: mobile headings stay visible and home never doubles as flashcards.
- All read-aloud uses the shared podcast TTS narrator through flashcard-speech and speak, with cached clips, spend checks and refunds; flashcards auto-play on side/card changes and estimate highlighting from playback time. Why: keep Professor Lamby's voice consistent and prevent stale audio or unapproved spending.
- Flashcards measure the full question to set their minimum height and allow vertical page scrolling when player space is tight. Why: podcast controls must never truncate study text.
- Laptop (>=1024px): signed-in pages keep the phone-style floating bottom tab bar (larger, centered) under a sticky AppTopBar offset by `--banner-h`, with content centered above it; no sidebar; WebTopBar shows only on signed-out pages; the "Laptop shell v2" block at the end of styles.css owns this, plus smooth scroll and view transitions that keep the shell still. `.web-only` elements are hidden on phones. Why: the user wants web to mirror the mobile experience, just roomier.
- Onboarding upload handoff persists File objects in IndexedDB until processing succeeds. Why: sign-in navigation and page reloads must not lose selected notes.
- Podcast creation atomically claims the episode before charging, saves audio before signing URLs, and never prefetches paid resolvers; player requests coalesce and replay cached audio. Why: selecting or retrying an episode must not cause duplicate or unsolicited charges.
- Daily goal progress counts all user reviews and celebrates once per user/day through the shared StudyDialog. Why: effort across classes contributes to one daily target.
- Server function middleware fills missing public Cloud configuration from build-time public values without replacing runtime bindings. Why: hosted uploads must authenticate even when public values are supplied only at build time.
- Delete actions use the shared in-app DeleteDialog and report completion with Sonner; class and exam edit/delete commands live in overflow menus. Why: destructive actions stay consistent and controls stay uncluttered.
- Route queries share a short freshness window and intent preloading; sign-in warms main-tab data, every class tile image (CLASS_ART) and the featured exam's bundle and route, and screens cross-fade with view transitions instead of fading in from blank. Why: navigating cached study pages should not refetch, and art must never pop in after the screen appears.
- HUBLNet Bridge (org Helping Unite Businesses) lives in src/lib/hubl.ts + hubl.functions.ts: every call sends x-org-id; auth emails go through render_and_send_email with studylamb_auth_* templates and server-built links; BrainBucks are credited server-side only after charge_card confirms success, keyed by transaction id. Why: browser data can't be trusted to grant paid credit.
- Classes use shared ClassArtwork and a user-scoped local last-opened exam hint for Continue, falling back to an available class; exam management expands in place. Why: prioritize returning to study without changing study data or rules.
- Render AppTopBar from the exam layout with its cached daily-review count, and from the authenticated shell elsewhere; both tab bars share dimensions. Why: keep live progress in one header without duplicate balance controls or extra reads.
- Website front pages (`/` web landing, `/download`) share `src/components/web/Marketing.tsx` (CSS, nav, footer, store badges, Lamby clips) and store links live in `src/lib/stores.ts`; these styles are scoped to `.web-landing` and never load in the installed apps or signed-in screens. Why: the website look can change without touching the app.
- `/courses` tiles link straight into a class; class/exam add, rename and delete live in `ClassManager` inside the class. Why: one tap opens a class.
- Date inputs use `DateField` (native on touch, calendar popover with a mouse); the app banner renders only on `/` and `/download`. Why: web polish without touching the tool.
- `/auth/confirm` spends the emailed token only on button press; Lamby's snack per day is stored via `withSnack` and shown on the streak calendar. Why: mail scanners must not use up links; the calendar never guesses.
- Class home is the Today card for Q&A and Memorization sets. Why: uncluttered home.
- Read-along, topic and word jumps use `clipTexts`/`topics`/`locateWord` (chunk-text.ts) + player `part`/`seekPart`; numbers use `NumberTicker`; `--accent-foreground` stays light. Why: words match the clip; no dropdowns; readable hover.

- Study material additions use study-build.server.ts with owner-claimed study_builds, idempotent charges and atomic append/mark/refund RPCs; extracted text is not an organized marker. Why: retries preserve IDs, history and saved episodes without duplicate billing.
- Mixed PDF reading uses browser-only pdf-lib page copies and pdf_pages order alongside original uploads; narration and transcription use the AI Gateway SDK. Why: retain original page quality and safe model-specific requests.
- Study builds run server-side: processExam only claims and calls dispatch_study_build (pg_net -> /api/study-build), a heartbeat plus the watch_study_builds cron restarts or refunds quiet builds, and BuildProgress is the one loading screen. Why: closing the app must never kill or strand a paid build.
- The website sells no BrainBucks and has no card checkout; only the store apps sell them. Why: owner removed web checkout.
