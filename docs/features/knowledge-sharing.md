# Knowledge sharing between Devices

The Knowledge Sharing page flow, mirroring the backend: inspect compatibility, create a Draft, approve with 100 % target coverage, add / remove the transferred canonical reviewed Issues; Device classes are context only, never compatibility proof; the target always trains its own model.

Related: the API side of this feature is in [../../../PRECOG_API/docs/features/knowledge-sharing.md](../../../PRECOG_API/docs/features/knowledge-sharing.md).

The text below was moved verbatim from `CLAUDE.md` (Dashboard) on 2026-11-19; dates and "superseded" notes are the original ones. Keep this file up to date with every change to the feature.

### Knowledge sharing

Explicit, same-Company by default, Admin-approved, versioned per
source→target Device pair. `KnowledgeSharingPage.tsx`'s flow mirrors the
backend exactly: `GET Compatibility` (inspect before creating) → `POST /`
(Draft) → `POST {id}/Approve` (requires 100% target-position coverage,
enforced client-side as a running count before the button even enables,
mirroring the server's own hard requirement) → `POST {id}/Issues`/
`DELETE {id}/Issues` (select which canonical, reviewed source Issues
actually transfer — never `PendingReview` — and remove one already
included; the per-Issue chip toggles between the two based on current
state, a real bug fixed after direct testing found it previously always
called the add path regardless, making removal a silent no-op).
`DeviceClassDto`/`DeviceClassMapping` are shown as
informational context only (never as compatibility proof — "Sensor names
and IDs alone are insufficient," backend `CLAUDE.md`); every compatibility
claim in the UI traces to a live `StreamCompatibilityDto.compatible`/
`failures[]` field, never an inference from display names. The target
Device always gets its **own** new `TrainingRequest`/`ModelVersion` — a
share never copies model bytes or an active-model reference.

Two-Device comparison in Smart Analytics is a read-only visualization —
it never itself approves a share, remaps a Sensor, classifies an Issue,
groups Issues, or triggers training; it only offers an Admin-only link
*into* the separate Knowledge Sharing workflow with the two Devices
prefilled.

## Sharing between two Vibration_Duo Devices: what works today (verified in the API, 2026-12-06 night)

No Dashboard code changed. Tested end to end in the API (`KnowledgeShareVibrationDuoTests`; details in the API's `docs/features/knowledge-sharing.md`):

- **Raw calculation off on every Sensor (the production configuration): no share can be created.** The compatibility check and the create call answer `400` "Knowledge sharing maps raw readings: both Devices need at least one Sensor with the raw calculation switched on." This is deliberate: sharing maps raw streams only.
- **Raw calculation on, SensorTypes as the Vibration_Duo sheet writes them: the share cannot be approved.** The mean and the maximum metric of one quantity share a SensorType, so every pairing is "Ambiguous" and the approval is refused by the 100 % coverage rule. There is no way to choose a pairing by hand.
- **Raw calculation on and a SensorType of its own for every Sensor: the whole flow works** (compatibility 100 %, approval, Issue selection, the target's retraining, the model query ranks the shared Issue).

Sharing the aggregation levels (what two Devices with the raw calculation off would need) is not built; it is an owner decision.
