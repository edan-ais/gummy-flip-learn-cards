# Roadmap

## Multiple-choice Practice (Dec 30)
- [x] Replace self-grading with a question-count choice, one multiple-choice question at a time, automatic checking and missed-only retry rounds until all selected questions are correct.
- [x] Verify scoring/retries in tests and the signed-in phone/laptop Practice flow without altering real study progress. Six rule tests pass; a five-question test with repeated misses and a ten-question phone test pass with review writes blocked.

## Lower AI cost (approved plan, Dec 28)
- [x] PDFs that already hold their words are read on the device, not by AI (whole-file decision); AI still reads scans and photos. Verified with a real signed-in upload.
- [x] Prompt-saving surcharge switched off on every text job (measured: 5,482 saved tokens before, 0 after).
- [x] Free first quiz reads PDFs on the device and uses a small model; answer order is mixed.
- [x] One shared file preparation step on every upload screen; a scan or photo the same student uploaded before reuses its text.
- [x] Saved voice clips match through spacing and quote-style differences.
- [x] Mixed PDFs keep original files and page order; only picture/scan pages go to AI. Verified a real two-page mixed upload, text and scanned content retained.
- [x] Always add on top: pending-input markers, owner claims, trusted-server idempotent charges and atomic append/refund. Real upload checks kept card IDs, review progress, finished sample-exam questions and saved episode audio; repeated file skipped.
- [x] Side-by-side text report saved in Files using only Edan’s readable script: cards/questions and podcast script, measured timing/cost. Broader class-note/scan/syllabus quality is unverified because suitable uploads are not available in that account.
- [ ] Paid text-model switch waits on the Text model card; current models remain unchanged.
- [x] Approved voice C (Gemini 3.8 Flash-Lite, Kore) now handles new narration; shared saved keys untouched. New episode and saved replay checked through Listen, including after another file was added.
- [x] Price recheck saved in Files: measured action spend, revenue/overhead math and scan-unit risk. No prices changed.
- [ ] Price-table changes wait on verified workspace-credit funding conversion, actual payment/store proceeds and representative scan costs, then owner approval; current estimates do not prove margins.
- Note: the "thinking" step cannot be turned off on the current text model, and the logs show it was not being billed, so there was nothing to save there.

- [x] Lesson plan driven by due date, kind and daily count (ring, due, known, order, reminders, due-day encouragement); Listen cleanup; tappable streak calendar with due dates; snacks in the Feed Lamby row; Memorize rebuilt on the flashcard look with in-app keyboard, typed-word audio and flip to next; Materials rename; Q&A / Memorization choice; new Add menu. Verified signed-in on phone and laptop sizes.
- [ ] Listening check of typed-word audio on a real phone, and reminder delivery in the installed app (cannot be exercised in the browser).

- [x] Simplify class headers, unify navigation size with Classes first, and show daily progress plus one BrainBucks balance in the shared header; signed-in phone and laptop verified.

- [x] Build Continue-first classes with circular artwork, collapsible exams and tucked-away management; signed-in phone and laptop navigation, resume and new-class form verified.

- [x] Unify script and class Memorize on-card typing, controls, feedback and drawing; exact scoring tests pass; signed-in script advances all three rounds, drawing persists, phone/laptop checked and temporary test removed.

- [x] Restore progressive script recall and saved passage drawing; seven scoring tests pass; signed-in laptop flow verifies all three rounds and drawings survive reload; phone width checked.

- [x] Add exact-word scripts with saved text, ordered Listen tracks, and strict Memorize practice; verified create, all three recall rounds, edit/reload, phone and laptop layout. Paid narration still needs a listening check.

- [x] In-app delete confirmations; non-overlapping podcasts; no automatic flashcard-audio spend at zero BrainBucks; faster transitions; condensed class controls and equal row heights; review actual AI usage (real margins not proven; pricing estimates exclude shared overhead)

- [x] Smooth content transitions; matching BrainBucks popups; cached and locked podcasts; flashcards back button; practice Review label; daily Lamby celebration; default read-aloud; fix syllabus configuration; clarify font choices

- [x] Finish laptop onboarding and verify selected notes reach the exam upload screen
- [ ] Verify onboarding study-set generation end-to-end (test account has 0 BrainBucks; checkout not connected)

- [x] Restore phone-only welcome swipes with laptop buttons
- [x] Preserve full flashcard questions while podcast player is open
- [x] Use the podcast narrator for read-aloud and automatically read flips and next cards

- [x] Laptop-width layouts preserving the existing StudyLamb look and mobile screens
- [x] Remove Google sign-in from the page and disable its provider

- [x] Mobile fixes: date width, no sideways drift or typing zoom, unclipped chapter pills and page headings
- [x] Separate home tab, Listen first, dismissible podcast mini-player
- [x] Flashcard-specific audio toggle with spoken-word highlight and bouncing ball (device speech needs final listening check on iPhone)

- [x] StudyLamb branding: supplied Professor Lamby logo on welcome, homepage, route-loading splash and app icon; renamed app throughout

- [x] Email/password sign-in and per-user saved progress; Google and Lovable sign-in removed as requested
- [x] Courses & exams home: open, create courses and exams; psych course kept as sample
- [x] Upload materials (PDF, photos, Word/text, paste) -> AI parses into sections, cards, practice questions
- [x] Cards page fits one mobile screen without scrolling
- [x] Podcast page uses app colors; Q&A mode (all Q&A read aloud) and Abstract mode (memorable episodes)
- [x] Notes: exactly what was uploaded + personal typed or spoken notes
- [x] Spaced repetition everywhere: weak items return more often, known items are review
- [x] Sample exams with score; retake only the wrong answers
- [x] Settings: dyslexia (structured literacy), read-aloud toggle, ADHD mode, spaced repetition, fonts/spacing/speed, timers off by default
- [x] New color scheme (blue learn / red quiz / green correct), Lexend everywhere
- [x] App wording: specific, effort-based, "Not yet", no "wrong/failed", no timers/streak guilt
- [x] Due dates for tests/exams/homework + pacing (cram vs early with review sets)
- [ ] Gems (done except checkout; user will connect payments later): every AI action costs gems; buy gems (payments); price above AI cost
- [x] Memorize: instant missed-word feedback, keyboard shake, correct word in red
- [x] Drawing on cards semi-transparent
- [x] Materials upload/camera append new pages while preserving the existing study set
- [x] Source of truth: chapter material beats student notes; contradictions dropped; repeated notes prioritized
- [x] Gems renamed BrainBucks (dollar-bill icon); low-balance + 95%-spend warnings; -3 grace buffer then pause; duplicate uploads skipped
- [x] Powered by waiwiser on signup + settings; Home is first tab; back button on new exam page
- [x] Courses renamed Classes; rename/delete for classes and exams; syllabus upload builds classes + exams; final-review picker combines classes; sections list removed from exam Home
- [x] Sample class rethemed to StudyLamb 101 (welcome-tour exam, 46 cards + 29 questions about using the app, three new narrated episodes)
- [x] Class home rebuilt as the "Today card" look (Lamby + today ring + Start, three stats, round tools for due date, notes and more)
- [x] Practice: chapter selector removed; AI writes wrong answer choices once per question, saved and reused (1 BrainBuck per 10 new questions)
