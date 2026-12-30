---
title: 'Decisions — operator guide'
status: active
tags: [guides, routes, org, property]
updated: 2026-12-30
---

# Decisions — operator guide

Route: `/org/:orgSlug/property/:propertySlug/decisions`

> **Status:** Documented

## Progress overview

| Section        | E2E save | Validation | Docs       | Notes                                                     |
| -------------- | -------- | ---------- | ---------- | --------------------------------------------------------- |
| Tabs           | —        | —          | Documented | To review, Done, Declined (`?tab=done\|declined`)         |
| Approve        | ✅       | —          | Documented | Creates the maintenance item; optional guest update       |
| Edit + approve | ✅       | ✅         | Documented | Task, category, priority, date, notes, let the guest know |
| Tell AI        | ✅       | ✅         | Documented | 2 to 500 characters; the draft updates and still waits    |
| Note to save   | ✅       | ✅         | Documented | A fact told to the AI becomes a Remember this card        |
| Decline        | ✅       | ✅         | Documented | Reason required, note optional                            |
| Undo           | ✅       | —          | Documented | 24 hours after an approval or an automatic action         |

---

## Overview

AI agents watch guest messages and maintenance history and prepare work for the host. Each
prepared item is a **decision card** here. Nothing is created until the host approves, unless the
org set that action to **Do it automatically** in Settings > AI features > AI agents.

**Decisions** appears in the sidebar under Operations (in **More** on a phone) only while the org has AI
agents on. The number beside it is how many cards are waiting.

**Card:** priority badge (Urgent, High, Normal, Low), how sure the AI is (Clear, Likely, Check
this), the reason, every guest message about it with **Open chat** (the words need Messages access;
anyone else sees how many there are), the date,
category, repeat schedule and notes (including any saved note the AI used), and the exact message the
guest gets. A member who cannot send messages sees that the guest will not be messaged. Approving on a later day
moves a past date to today, and the guest update says the right day.

**Actions (To review):**

- **Approve** creates the maintenance item exactly as shown.
- **Edit** opens a sheet (bottom sheet on phone) with the fields, then **Approve with changes**.
  Changing the date rewrites the message to the guest, and the sheet shows the new text. Past dates
  cannot be picked.
- **Tell AI** sends a short instruction ("move it to Monday"); the AI rewrites the draft, which
  still waits for approval. The AI cannot change who gets messaged. When the instruction states a
  lasting fact ("call Mang Jun, he's our plumber"), a second card, **Remember this**, appears with
  the note the AI wants to keep for this property, and a short message says so.
- **Remember this** cards: **Save note** adds it to Settings > AI features > What the AI knows,
  **Edit** changes the text or type first, **Decline** drops it. Undo on the Done tab removes the
  note again. At 200 notes, **Save note** says to remove one in Settings first and the card
  stays in To review. Members who cannot change AI settings see the card without buttons. Turn these off
  with **Notes from what you tell the AI** in Settings > AI features > AI agents.
- **Decline** asks for a reason (Not an issue, Already handled, Duplicate, Wrong details, Other;
  for a note: Not needed, Already saved, Not true, Other) and an optional note. Declines teach the agent: a recent decline stops the same repeat-issue
  suggestion.

**Done tab:** approved and automatic items with when they happened, whether the guest was updated, and **Undo** for 24 hours (removes the maintenance item if it is not completed yet).

**Declined tab:** declined, expired and no longer needed (the property was archived before anyone
approved) items. Only suggestions the AI made on its own (a repeat issue) expire after 7 days;
anything a guest reported waits in To review until someone acts.

**Long lists:** the most urgent and oldest cards come first in To review. **Show more** loads the next 50; if that
fails, the cards stay and **Try again** appears. On a phone the Quick access button is hidden here so
it never covers a decision.

**Two people at once:** the second person to approve gets "Someone already handled this." The
button you pressed shows a spinner while it runs. If the
date, the message to the guest or the guest messages changed since the card was opened (for example
past midnight), nothing runs: the card reloads and says **This changed. Look again.**

**More about the same problem:** another message about it joins the same card, whether the chat
assistant or the AI noticed it. If it is more urgent, the card moves up, takes the earlier date and
alerts you again ("More urgent"). If the task already exists, no second one is made; you only get the
alert.

**Offline:** you can read the cards; the buttons are off until you are back online.

**States:** loading keeps the tabs and shows skeleton cards; an empty tab says so in one line; when
agents are off the page says **AI agents are off** with a settings link for members who can change
AI settings; a failed load shows **Could not load decisions** with Try again.

---

## Host-facing knowledge

This page lists work the AI prepared for you, like a maintenance task after a guest reports a leak
in chat. You decide: approve it, change it first, tell the AI what to change, or decline it.

**Common host questions**

- Q: Does the AI create maintenance tasks on its own?
  A: Only if you allow it. By default every item waits here for your approval. In Settings > AI features > AI agents you can set maintenance items to Do it automatically, and anything it does can be undone for 24 hours.
- Q: Where does a decision come from?
  A: From your guests' messages (for example "the sink is leaking") and from your maintenance history (the same problem three times in 90 days suggests a regular check). The card shows every guest message about it and a link to the chat. The task itself only says what is broken, where and how urgent, so people without Messages access do not read the guest's words.
- Q: Will the guest be told?
  A: If the card shows a message to the guest, approving sends exactly that text from your account. You can turn this off on the card or for the whole organization.
- Q: What happens when I decline?
  A: The item is not created. Pick a reason so the AI learns what you do not want; it stops suggesting the same repeat check for a while.
- Q: How do I turn AI agents on or off?
  A: In Settings > AI features, under AI agents. You can also turn them off for specific properties. AI agents are part of the Pro and Business plans.
- Q: Why did a "Remember this" card appear after I used Tell AI?
  A: Your instruction included something worth keeping, like who to call for repairs. Save the note and the AI uses it on future maintenance items for this property. Decline it if you do not want it kept.
- Q: Can I undo an approval?
  A: Yes, for 24 hours. Open the Done tab and press Undo. It removes the maintenance item unless it was already marked done.

---

## Permissions

| Capability                   | Required permission                                                                           |
| ---------------------------- | --------------------------------------------------------------------------------------------- |
| Open Decisions               | `maintenance:view`                                                                            |
| Approve, edit, Tell AI       | `maintenance.reminders:add` (+ `aiDashboardAssistant` plan)                                   |
| Decline                      | `maintenance.reminders:add`                                                                   |
| Undo                         | `maintenance.reminders:delete`                                                                |
| Open chat link               | `inbox:view`                                                                                  |
| Save, edit or decline a note | `maintenance.reminders:add` + `org.settings.aiAssistant:edit` (+ `aiDashboardAssistant` plan) |
| Undo a saved note            | `maintenance.reminders:delete` + `org.settings.aiAssistant:edit`                              |
| Guest update sent            | approver also has `inbox.messages:edit`                                                       |
| Turn agents on               | `org.settings.aiAssistant:edit` (org settings)                                                |

---

**Unsaved changes.** The Edit, Tell AI and Decline sheets ask to **Save & close**, **Discard**, or
**Keep editing** when closed with changes. Shared guard:
[`unsaved-changes.md`](../../../../architecture/unsaved-changes.md).

## Implementation map

| Concern          | Path                                                                              |
| ---------------- | --------------------------------------------------------------------------------- |
| Page             | `ui/src/features/dashboard/agents/pages/PropertyDecisionsPage.tsx`                |
| List, tabs       | `ui/src/features/dashboard/agents/components/DecisionsPanel.tsx`                  |
| Card             | `ui/src/features/dashboard/agents/components/DecisionCard.tsx`                    |
| Sheets           | `DecisionEditDialog.tsx`, `DecisionReviseDialog.tsx`, `DecisionDeclineDialog.tsx` |
| Loading skeleton | `PropertyDecisionsRouteSkeleton` (`RouteSkeletons.tsx`), `DecisionsSkeletons.tsx` |
| API              | `agent-suggestions` (list, counts, approve, decline, revise, undo)                |
| Architecture     | [`docs/architecture/agents.md`](../../../../architecture/agents.md)               |

---

## Testing

| Layer | Path / spec                                                                                                              | Manual |
| ----- | ------------------------------------------------------------------------------------------------------------------------ | ------ |
| Unit  | `ui/src/features/dashboard/agents/` (`lib/*.test.ts`, `components/*.test.tsx`)                                           | —      |
| E2E   | `ui/e2e/features/dashboard/agents/decisions.spec.ts` (`@ci`) — list, approve, edit, decline, tell AI, undo, empty, phone | —      |
| Edge  | `bun run test:edge:agents`, `tests/handlers/agent-suggestions.test.ts`                                                   | —      |

---

## Related docs

- [Org Decisions](../decisions.md)
- [Maintenance](maintenance.md)
- [Route index](../../README.md)
