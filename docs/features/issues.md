# Issues: canonical grouping, review state, categories, feedback text, deletion

How the Dashboard presents and manages Issues: canonical Issues by default with an audit toggle, the five Admin grouping operations, review states as the only training-eligibility signal (never the legacy `confirmed`), the Company-scoped category catalog with advisory Ollama suggestions, and the Admin-editable feedback text. The Issue text in two languages is in `languages.md`.

Related: the API side of this feature is in [../../../PRECOG_API/docs/features/issues.md](../../../PRECOG_API/docs/features/issues.md).

The text below was moved verbatim from `CLAUDE.md` (Dashboard) on 2026-11-19; dates and "superseded" notes are the original ones. Keep this file up to date with every change to the feature.

### Canonical Issues

```mermaid
flowchart TB
    Standalone["Standalone Issue\ncanonicalIssueId = null\n(canonical for itself)"]
    Canon["Canonical Issue\ncanonicalIssueId = null"]
    M1["Member Issue\ncanonicalIssueId -> Canon"]
    M2["Member Issue\ncanonicalIssueId -> Canon"]
    Canon --- M1
    Canon --- M2
    Default["Default list/count/similar-Issue results:\ncanonical only"]
    Audit["includeMembers=true / Group view:\ncanonical + all members"]
    Canon -.-> Default
    M1 -.->|"direct lookup still works -\nisCanonical:false, canonicalIssueId set,\nnever a 404"| Audit
```

Every qualified Issue is retained forever — a member is never deleted, only
its `canonicalIssueId` reference changes. `IssueListPage.tsx` shows
canonical Issues by default (`includeMembers=false`); the explicit toggle
switches to the audit/history view. `IssueDetailPage.tsx`'s Group card shows
the canonical Issue's preserved members with drill-down.

Grouping is **explicit and Admin-controlled** — never inferred from score,
timestamp, aggregation level, similarity, or `GetElbow` (backend `AGENTS.md`:
"Do not infer canonical selection or importance from... any derived
representative-level rule"). Reader may read the Group view for a Device
it's granted; only Admin can group/ungroup/move/reassign. DevicePrincipal
cannot touch Issue management at all.

All five grouping operations have UI: **Group** is Admin-only multi-select
on `IssueListPage.tsx` (checkbox several Issues → a `ConfirmDialog`-based
dialog to pick which one becomes canonical); **Ungroup**, **Move-Group**
("move to another group"), and **Reassign-Canonical** ("make canonical")
live on `IssueDetailPage.tsx`'s Group card, per member, via
`GroupMemberRow`. Move-Group's target is chosen through
`MoveToCanonicalDialog.tsx` — a bounded, searchable Fluent `Combobox`
backed by `Issue_GetIssues` with the current Device and the default
`includeMembers=false`, which returns exactly the canonical-only candidate
set a valid target must be drawn from (the member itself and its current
canonical are excluded client-side). No native `window.prompt` remains
anywhere in this codebase.

### Review states

`PendingReview | ReviewedFault | ReviewedFalsePositive` is the sole
authoritative source of training eligibility (`IssueDto.reviewState`) — the
legacy `confirmed`/`isAnomaly` booleans still exist on the DTO but are an
explicitly lossy derived projection (`ReviewedFalsePositive` and
`PendingReview` both collapse to `confirmed: false`), so this frontend never
reads `confirmed` for anything; every review-state display and every
review-state mutation goes through `reviewState` directly
(`IssueDetailPage.tsx`'s review buttons call `POST /Review` with an explicit
`reviewState`, never the legacy `PUT` path).

Only a human Company Admin may set the review state; Reader is read-only.
Both `ReviewedFault` and `ReviewedFalsePositive` are valid, distinctly
labeled training examples; `PendingReview` is always excluded from training.
A review-state change is an eligibility-changing event — it advances the
Device's (and any actively-sharing target Device's) training generation and
schedules a coalesced retraining request, asynchronously, never
synchronously inside the review HTTP call.

### Categories

Category and review verdict are **separate concepts** — assigning a category
never changes `reviewState`, and vice versa. Categories are a Company-scoped,
extensible catalog (`CategoriesPage.tsx`), never a fixed enum; retiring a
category preserves history rather than deleting it (`useSetIssueCategoryEnabled`,
never a delete endpoint — there isn't one). Ollama may propose one advisory
2–3 word suggestion (`IssueCategorySuggestionDto`); only an Admin's
`accept`/`reject` decision (`useDecideCategorySuggestion`) is ever effective
— requesting or viewing a suggestion never itself triggers retraining
(backend `AGENTS.md`: "Creating, viewing, or regenerating an automatic
category suggestion does not trigger retraining"). Only a human Admin's
*confirmed* category assignment or review-verdict override triggers the
coalesced retraining generation advance.

## Issue feedback text (editable)

The Issue detail page's first card has an Admin-only **Feedback** box (`IssueFeedbackEditor` in `IssueDetailPage.tsx`): the Issue's message, editable independent of the Confirm fault / Mark false positive buttons - before, with or after a review. **Save feedback** sends `PUT /api/Issue/{id}` with **only** `{ message }` (`useUpdateIssue`): it never changes the review state, never touches training eligibility, schedules no retraining, and the legacy `confirmed` / `isAnomaly` fields are never sent. Limit 440 characters (the Issue.Message column; the API does not validate it, so the box refuses longer text and shows a counter). A Reader sees the text read-only. Behaviour worth knowing: while an Issue is **not reviewed** a new automatic analysis may replace the message with a system-generated one; once a verdict is recorded the text is kept (the API skips reviewed Issues when re-analysing). The message is also what the Device shows as the latest Issue text. The box says this itself. Tests: `IssueFeedbackEditor.test.tsx` (PUT carries only the message, Revert, the 440 limit, the hint before/after review).

## Issue list rows name the Sensor (2026-11-19)

A row of the Issues list (`IssueListPage.tsx`) starts with the name of the Sensor the Issue was raised for (`primarySensorId`, resolved through `useSensors`; the external id when the Sensor has no name) before the from - to span: `Vibration X · 2026-11-19 10:00 → 2026-11-19 10:05`. An Issue that is not attributable to one Sensor shows only the span. The same text is in the radio list of the "Group Issues" dialog. The Issue detail chart marks anomalous points larger (yellow warning, red critical, `smart-analytics.md`). Test: `IssueListPage.test.tsx`.

## E-mail sent mark (2026-11-19)

An Issue whose e-mail notification reached at least one person (the API's Issue e-mail, `PRECOG_API/docs/features/issue-email.md`) shows an **E-mail sent** badge with a mail icon (`EmailSentPill`, `src/components/StatusPill.tsx`; icon + text, never color alone) in its row of the Issues list, next to the review state, and in the first card of the Issue detail page. The list has one row layout for every width, so the badge shows on desktop and phone alike. The tooltip, and on the detail page a line under the badges, say when and to how many people: "E-mail sent 2026-11-19 10:06 to 3 recipient(s)" (`emailSentText`, `src/lib/issueEmail.ts`; without the count when the API does not know it). An Issue with no e-mail (switched off, nobody subscribed, every attempt failed, found in the past, or still waiting for its summary) shows nothing.

- Data: `IssueDto.notificationSentAt` (UTC, null = no e-mail) and `IssueDto.emailRecipientCount`, both straight from the API, which reads them with one query per list page. Nothing is worked out in the browser. A "0 recipient(s)" record (nobody to notify) is not a sent e-mail, and the API already returns null for it.
- `emailRecipientCount` is not in `schema.generated.ts` yet (the local API was not running when this was built). `IssueEmailFields` in `src/api/domainTypes.ts` types it until the next `npm run gen:api`.
- Texts in English and Hungarian (`translations.status.ts`): "E-mail sent" / "E-mail elküldve".
- Tests: `IssueListPage.test.tsx` (the mailed Issue has the badge, an unmailed one does not), `src/lib/issueEmail.test.ts` (the sentence in both languages, with and without the count, empty when none was sent).

## Issues are anomaly runs that reach MinIssueScore (2026-11-19, API)

The API's raw-level Issue rule changed (API `docs/features/issues.md` "Raw-level Issues: one anomaly run, its own score"): an Issue's score is the score of ONE anomaly run (it ends after 5 readings without a new anomaly), an Issue is created only when that score reaches the raw policy's MinIssueScore, and it spans the run up to its last positive anomaly. No Dashboard change was needed: the Issue list and detail show what the API stores. Two old defects made Issues that should not exist (a one-point run ending on a batch boundary; separate runs glued into one Issue spanning days); a Recalc removes them and rebuilds the unreviewed Issues with the new rule. The Recalc dialog now says the values are evaluated "in time order, in batches" (the API evaluates a Recalc in the live analysis's batches since the same day), and the progress line's phase texts are translated ("evaluating the values in batches").

## The Issue detail chart opens large (2026-11-20)

The Telemetry chart of the Issue detail page (`IssueDetailPage.tsx`) is an `EnlargeableTelemetryChart`, like the Smart Analytics charts: clicking the chart (not its legend) or its Enlarge button (the keyboard route) opens it in a large modal window with a full date-time axis, an enlarged hover marker and, when the Sensor has a description, the "?" description panel. The window's title is the Sensor's name. Anomalous points are drawn large (yellow warning, red critical) on both charts. Test: `IssueDetailPage.test.tsx`.

## Issue score under the chart (2026-11-20)

The Issue detail page writes the **Issue score** under its Telemetry chart (`issue.score`, test id `issue-score`): the sum of the anomaly values (1 warning, 2 critical) the analysis stored for the Issue's Sensor inside the Issue's measured range - the number the Sensor's Min issue score is compared with when an Issue qualifies. The API calculates it when it reads one Issue (`GET /api/Issue/{issueId}` only; `IssueDto.score`, `Services/IssueScore.cs`, nothing stored, so it works for existing Issues); lists and the group read leave it null, and so does an Issue without a Sensor or of a periodic Sensor - then the line is not shown. The Dashboard only displays it, it never adds anomaly values up itself. Test: `IssueDetailPage.test.tsx`.

## An Issue of an aggregation level shows that level's values (2026-11-20)

`IssueDto.sourceAggregationPolicyId` (API, added 2026-11-20) names the aggregation level that raised an Issue (null = the raw readings or created by hand). The Issue detail chart (`IssueDetailPage.tsx`) used to draw the raw readings of the Issue's period for every Issue, so a daily-level Issue showed something else than what triggered it. Now, when the policy is a level the Sensor still has (`levelsOfSensor` of the Device-wide policy list), the chart draws THAT level's buckets (`useAggregatedPoints`, from 30 buckets before the Issue to 7 after it, up to now - context around it), with the level in the series label, the level's warm-up on the maintenance markers and the note "Raised by the aggregation level ...". The raw read (`useTelemetryPeriodRange(enabled: false)`) is skipped. Anomalous buckets are marked yellow / red like raw readings (`bucketToPoint`). The Issue **score** of such an Issue is the sum of the anomaly values of the level's buckets in its range. If the level was deleted or switched off, the chart falls back to the raw readings. Tests: `IssueDetailPage.test.tsx`.

## The Issue chart draws the full reference set (2026-11-20)

The Telemetry chart of the Issue detail page (and its enlarged window) uses `detailedLimits`, like Smart Analytics and the enlarged Live chart: Target and Tolerance (where the API has a setpoint) plus UCL3 / UCL2 / LCL2 / LCL3 with the two shaded bands, for a raw Issue and for the buckets of a level's Issue alike. Before it drew only UCL3 / LCL3. Test: `IssueDetailPage.test.tsx`.

## The Issue chart names the aggregation it shows (2026-11-20)

Under "Telemetry" the Issue detail page always writes **Aggregation shown: ...** (test id `issue-chart-level`): the level that raised the Issue (e.g. "1 day · 95th percentile", with a note that the chart shows that level's values) or "Raw readings". It appears only once the level is known, so it never says "Raw readings" while the policy list is still loading. Test: `IssueDetailPage.test.tsx`.

## Automatic grouping of aggregation levels (2026-11-27)

The API groups the earlier, not yet reviewed Issues of a Sensor's lower aggregation levels under the Issue of a higher level (see the API's `aggregation.md`, "The highest level wins"). The list shows the one canonical Issue; its detail page shows the group, where an Admin can ungroup a member. No Dashboard change.

**The "Target and tolerance" switch in every large chart window (2026-11-28).** The same one-button switch as on the Smart Analytics toolbar (`TargetToleranceToggle`, `src/components/charts/`: eye icon, a Tab stop, Enter / Space press it) sits at the top right of the large window, in the title row, as the LEFTMOST of the buttons there (before the aggregation select, the refresh button and the close button). On by default. It hides / shows the Target and Tolerance lines of the chart in the window. The arrow keys do nothing to it: Up / Down keep moving to the previous / next Sensor (also with the switch focused) and Left / Right are not used; the state is kept by the page, so it stays while the arrow keys change the Sensor.

- Issue detail: the chart's window has the switch too (the Issue chart keeps the state itself, `EnlargeableTelemetryChart` without `onShowTargetToleranceChange`: it then applies to the Issue chart on the page as well). Test: `IssueDetailPage.test.tsx` ("the large window has the Target and tolerance switch at its top right ...").

## The analysis behind an Issue of a level (2026-12-06)

The Issue page has a card **"Analysis behind this Issue"** (`IssueAnalysisCard`, between the Telemetry card and the group members) for an Issue that an aggregation level raised: `GET /api/Issue/{id}` `analysis` (see the API's `issues.md`) - the last bucket's value, the recent average ± deviation (and how many buckets), the distance from the average in the unit, in percent and in sigmas, the 2 / 3 sigma control limits, Target / Tolerance and how far the value is from the Target, and the rules that found a problem in words (Target = critical, control limits = warning, trend, stability). When **only the statistics** raised the alert, the card says so and tells to raise the indicator's Tolerance if such a deviation is normal. Before, an Issue without an Ollama summary showed no number at all. Texts in both languages (`translations.analysis.ts`). Tests: `IssueAnalysisCard.test.tsx`.

## What the three machines need: levels, Target and Tolerance from the stored data (2026-12-06)

Done on request overnight, read-only, from the stored data of AHU1, KS4 and KS5 (the tools and the method: the API repository's `tools/indicator_tuning`, `docs/features/aggregation.md`); the proposal files (setpoints and aggregation sheets per Device, the readable table) were handed over in `Downloads/PRECOG_javaslat_2026-12-06`; nothing was imported.

- **Valid data.** The order energies, bands, velocity and displacement changed their meaning with the speed tracking (AHU1 and KS5 from 2026-11-29, KS4 from 2026-12-01 because of its BASEBAND step and a velocity change of 11-30); acceleration RMS, kurtosis, crest factor, spectrum energy and temperature did not (full history). The setpoint's `ValidFrom` is the first valid day, so the older buckets are simply not analysed.
- **The current Targets.** Against the largest value seen in the valid window: 259 of 599 are sensible (1.3 - 3 x), 164 late (3 - 10 x), 54 never alarm (>= 10 x), 67 are tighter than 1.05 x (false alarms), 55 are 1.05 - 1.3 x.
- **Why Issues appeared where they should not:** 33 of 36 level Issues were statistics-only warnings far below the Target (details in the API's `aggregation.md`); the rule now needs the Tolerance as the minimum deviation. 67 indicators (51 AHU1, 16 KS) vary less than 1 % a day, which is why a 1.6 % change used to be "3 sigma"; they are judged with the 10 % minimum Tolerance, and only 2 literally constant ones (< 0.2 %) get their daily level proposed off.
- **Levels** (what the data says): a sustained +50 % change is found by the hourly average level in about 12 hours (75 - 100 % of the indicators), by the daily level in about 72 hours (40 - 84 %); a +25 % change only by the hourly level and only for steady indicators; a drift of 3 % a day is hardly found within two weeks (the weekly levels need six valid weeks); a short burst (2 hours a day) is not found at all (an hourly maximum level would be needed and it raises false Issues for the spiky order energies even at MinIssueScore 48).
- **Checks** (all on the real data): in-sample 0 false Issues over the proposal's levels (except the two temperatures of AHU1 point 1, which really rose from 21 to 30 degC on 12-02..05); leave-one-day-out (Target and Tolerance fitted without the day) 0 false Issues in 9,754 sensor-day-levels; the replay of the first week with the current settings gives the 33 Issues.

## An Issue is never without a text: what the analysis found, and the automatic summary (2026-12-06)

**Why.** Most Issues have no feedback text (`message`): a level's Issue gets one only when the model recognises a reviewed fault, or when somebody writes one. The Issue page then showed nothing, although the API had stored the sentence of the calculation and the automatic Ollama summary that the notification e-mail carries. The API now returns both (`IssueDto.sysMessage`, and `summaryText` on the single-Issue read).

- **"What the analysis found"** (`data-testid="issue-system-message"`): shown when the Issue has no feedback text and has a `sysMessage`. The text is built by `localizedSystemMessage` (`src/lib/issueMessage.ts`): `systemMessageSentences` splits the `sysMessage` into the calculation's fixed sentences (`SYSTEM_MESSAGE_SENTENCES`: "Critical alert:", "Warning alert:" and the four rule sentences) and each goes through `t()`, so the text is Hungarian in Hungarian (`translations.analysis.ts`). A part that matches no known sentence is shown as it came (a newer calculation's sentence is never lost). A hint under it says it is the calculation's own sentence and that a feedback text replaces it.
- **"Automatic summary"** (`data-testid="issue-automatic-summary"`, in the Ollama summary card): the `summaryText`, as plain pre-wrapped text (never markup), labelled as written by Ollama and sent with the notification e-mail. In the language the job wrote it in; it is not translated.
- A Reader sees both (read-only texts); nothing new can be edited.

Tests: `issueMessage.test.ts` (the sentences are split in order, an unknown part is kept, the Hungarian text), `IssueDetailPage.test.tsx` (the analysis text is shown without a feedback text and hidden with one, in Hungarian, and the automatic summary).

## What a change of the indicator can point to (2026-12-06)

While an Issue has no text of its own (nobody wrote one and no known fault matched), the Issue page shows, under "What the analysis found", the field **"What a change of this indicator can point to"** with the hint "From the indicator's description: possibilities to check, not findings.". Its content is the Sensor's stored description in the chosen language (English when there is none in that language) from the heading "Can point to" / "Mire utalhat" to the end of that part of the description, so "Evaluate together with" and "Limitations" of the description templates come along (`suspicionSection`, `src/lib/descriptionSection.ts`); a description without such a heading is shown whole. It is read with `useSensorDescriptions` only while the Issue has no text; a Sensor without a description shows nothing. The whole description is still beside the enlarged chart.

The API's automatic summary of such an Issue names the same possibilities (see the API's `issues.md`, "An Issue that resembles no stored fault").

Tests: `descriptionSection.test.ts`, `IssueDetailPage.test.tsx` (the part from "Can point to" is shown, Hungarian in Hungarian, not read while the Issue has its own text).

## The system's base feedback (2026-12-06)

The user's rule: an Issue nobody has given feedback on must not have an empty Feedback - the system gives a base feedback. The API makes it from stored data when the Issue is read (`IssueDto.baseFeedbackEn` / `baseFeedbackHu`, see the API's `issues.md`): whether a similar stored fault was found, what the indicator's description lists under "Can point to" (or that the indicator has no description), and what the statistics returned (the calculation's sentence and the numbers of the level's last bucket). No language model takes part and nothing is stored.

- While the Issue has no feedback text, the Issue page shows the field **"Base feedback (automatic, written by the system)"** (`data-testid="issue-base-feedback"`) above the Feedback editor: the text of the chosen language (`localizedBaseFeedback`, `src/lib/issueMessage.ts`; the other language when that is all the API sent), pre-wrapped plain text, never markup. The hint says what it is made from and that feedback written by an Admin replaces it.
- It takes the place of the two separate fields "What the analysis found" and "What a change of this indicator can point to" (both are parts of it), and the Sensor's description is then not read by the page. Against an API that does not send a base feedback the two fields are shown as before.
- The Feedback editor stays empty: the base feedback is not put into it (a saved Feedback is a human's text, at most 440 characters, and is handed on to the summaries of later similar Issues). A Reader sees the base feedback too.
- The two fields are hand-typed in `IssueMessages` until `npm run gen:api` is run against an API that has them.

Tests: `issueMessage.test.ts` (`localizedBaseFeedback`), `IssueDetailPage.test.tsx` (shown line by line without a feedback text, Hungarian in Hungarian, not shown when the Issue has a text, the two separate fields and the description read give way to it).

## "Make canonical" (API fix, 2026-12-06)

The "Make canonical" button of a group member's row always showed the API's 409 ("already belongs to another group"): the API refused a member of the very group being reassigned. Fixed in the API (see its `issues.md`); the Dashboard's call is unchanged.

## Review, category and suggestion refusals; an Issue is not lost (API fixes, 2026-12-06 night)

No Dashboard code changed; the pages show these answers through the usual `ErrorState` path. Details and tests are in the API's `docs/features/issues.md`.

- `POST /api/Issue/{id}/Review` accepts only the three state names (a number or a comma list is `400`; it used to be stored). The Dashboard always sent a name.
- The legacy `Confirmed` field of `PUT /api/Issue/{id}` no longer reviews a non-canonical group member (`400`, as the Review endpoint). The Dashboard does not send `Confirmed`.
- `PUT /api/Issue/{id}/Category` with the category the Issue already has is a true no-op (nothing rewritten, nothing audited). A category name over 120 or a description over 500 characters is `400` (it was a `500`). Accepting a category suggestion for an Issue that has meanwhile become a group member is `400`; the suggestion can still be rejected.
- An Issue is no longer lost when it could not be stored at the first attempt: levels of one Device that close at the same instant took the same Issue number, and all but one stayed without their Issue (see `aggregation.md`).
