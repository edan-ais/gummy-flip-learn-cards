# Cut StudyLamb's AI cost without losing quality, speed or customization

## What the last 30 days show

- AI used about 20 credits: about 14.5 on the text model and 5.7 on Professor Lamby's voice. Spoken notes used none.
- One text model does every job, and it is the most expensive tier offered.
- Reading one uploaded file with AI cost 4.8 and 5.3 credits in the two large reads recorded. Organizing one piece of text cost about 1.1 to 1.2 credits. A podcast script cost about 0.15. A voice clip cost 0.04 to 0.11.
- About 7.6 credits went on a prompt-saving surcharge that was almost never reused.

## Part 1: Changes with no quality risk

1. Read files without AI when the text is already inside them. PDFs with real text are read by a library: exact, instant and free. AI reads only scans, photos and handwriting, decided page by page, so a mixed PDF sends only its picture pages to AI. Word files already work this way.
2. Turn off the model's "thinking" step for copy-only jobs (reading a scan, reading a syllabus).
3. Stop the prompt-saving surcharge on calls that never reuse it.
4. Organize only new material. Adding a file to a class builds cards, questions and episodes for that file and keeps everything already there, including study history, finished sample exams and playable episodes. A full rebuild stays available as a deliberate choice.
5. Reuse a file's text when the same student uploads the same file again. No sharing between different students' accounts.
6. Reuse more voice clips by ignoring spacing and punctuation-only differences when matching a saved clip.
7. First free quiz: read the file with the library and use a small model, since nobody pays for it.
8. Charge BrainBucks for what actually happened: a file read by the library costs fewer BrainBucks than one read by AI, and the quote shown before the build matches.

## Part 2: Cheaper text models, proven first

- Build a small comparison set from real uploads already in the app (a textbook chapter, slides, a handwritten photo, messy student notes, a syllabus).
- Run each job on the current model and on cheaper candidates, and save the results side by side in a report for you: cards and questions, podcast script, syllabus reading, scan and handwriting reading.
- Checks: every fact traceable to the material, no missing key ideas, chapter-over-notes rule respected, kid-friendly wording, same number of cards, handwriting accuracy, and time taken.
- Switch a job only where you approve the comparison. Each job gets its own model setting so one can change without the others.

## Part 3: Cheaper Lamby voice, proven first

- Record the same ten lines with the current voice model and with the cheaper newer one, same voice setting.
- You listen and choose. Switch only if it sounds like the same Lamby. Saved clips keep playing as they are; only new clips use the new model.

## Part 4: Recheck BrainBucks prices

- Work out the real cost of each paid action from the request log, before and after Parts 1 to 3.
- Compare with what students pay per action after payment fees and overhead, using the existing rule that prices cover twice the worst-case AI cost.
- Update the price table and its test so the worst-case numbers are measured ones. Any price change is shown to you before it goes live. No hard size limits are added.

## Order of work

1. Part 1 items 1 to 3 and 7 (largest saving, smallest change).
2. Part 4 first pass, so the real cost per action is known.
3. Part 1 items 4 to 6 and 8.
4. Parts 2 and 3 comparisons, then your approval, then the switches.
5. Part 4 final pass and price update.

## What needs your decision along the way

- Approving each model switch and the voice switch after the comparisons.
- Any BrainBucks price change.
- Whether adding a file should always build on top of existing cards, or ask "add to this set" versus "rebuild everything".

## Technical details

- `src/lib/ai/gateway.server.ts`: replace the single `TEXT_MODEL` with per-task settings (`transcribe`, `organize`, `script`, `syllabus`, `quick`), each with its own model and reasoning options; remove `forceReasoning`, `reasoningSummary` and `include: ["reasoning.encrypted_content"]` from transcription calls; set `maxOutputTokens` per task. Verify the cache-write source from a request log entry before changing it, then confirm the `cache_write` line stops growing.
- PDF text: extract in the browser at upload time (alongside the existing `mammoth` path in `exams.new.tsx`, `NotesPanel.tsx`, `SyllabusUpload.tsx`, `onboarding.tsx`) and save it as `extracted_text`, so the server never opens the file. A page counts as text when its extracted characters pass a threshold; picture pages are rendered and sent to the AI reader. The library must be loaded only in the browser (SSR boundary).
- `processExam` in `src/lib/study.functions.ts`: organize only materials not yet organized (new column marking organized materials, added by migration); append sections, cards, questions and podcast rows instead of deleting them. This also resolves the stranded-review, missing sample-exam question and lost-episode risks of the current delete-and-replace path.
- Same-account reuse: look up `materials.file_hash` for the owner and copy `extracted_text`. Use one shared file preparation and hashing function for Add materials, the class upload and restored onboarding files, so the same photo matches on every route.
- Voice cache: normalize text before hashing in `speak`; keep the existing `tts/<hash>.wav` layout so old clips still match their old keys where the text is unchanged.
- `quickSession`: accept extracted text for PDFs, send images only when there is no text, use the small-model setting.
- Pricing: `src/lib/gems.ts` gains a separate price for library-read files; `processCost`, both upload quotes and `processExam` use one cost breakdown, with the after-reading organize charge shown separately. `AI_COST_USD` is replaced by measured values with the credit-to-dollar rate stated in one place; `gems.test.ts` keeps the 2x margin assertion. Spend-before-work and refund-on-failure stay as they are.
- Comparison harness: a script outside the app that runs the task prompts against candidate models through the gateway and writes a side-by-side report to Files. It reads only materials you pick for the test.
- Tests: page-level text-versus-picture decision, incremental build keeps existing card ids and review state, hash matches across upload routes, normalized voice key, cost breakdown equals server charge.
