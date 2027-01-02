---
title: 'Property Guest Inbox'
status: active
tags: [guides, routes, org, property]
updated: 2026-11-18
---

# Property Guest Inbox

Route: `/org/:orgSlug/property/:propertySlug/messages` (legacy `/inbox` redirects here)

> **Status:** Documented

## Progress overview

| Section       | E2E | Validation | Docs | Notes                                                                                              |
| ------------- | --- | ---------- | ---- | -------------------------------------------------------------------------------------------------- |
| Messages      | Yes | Yes        | Yes  | Web scoped to property; Meta = effective connection                                                |
| Channels      | Yes | Yes        | Yes  | First connect becomes org-default Meta; later connects override                                    |
| Quick replies | Yes | Yes        | Yes  | Org-scoped templates; managed here with `inbox.quickReplies:*` / `inbox.automation:edit`           |
| Templates     | Yes | Yes        | Yes  | Property stay-guide, guest messages and custom templates in Insert (`+`); email templates excluded |
| Automation    | Yes | Yes        | Yes  | Org-scoped AI settings; managed here with `inbox.quickReplies:*` / `inbox.automation:edit`         |

## Overview

Property operators open Guest Inbox scoped to this property. **Web** threads are only those with `property_id` matching this property. **Facebook/Instagram** show threads for the **effective** Meta Page: a property override if connected, otherwise the **org default** Page (full org Page inbox — decision 1A) with a **Using org Meta** badge.

**Org Meta badge + cross-property switcher (shipped):** when a thread falls back to the org connection (Facebook/Instagram only), the open conversation header shows a small **Org Meta** pill with a tooltip explaining the shared-Page fallback (`InboxConversationView`, not just the Channels tab). If that thread also best-effort matches a booking on a **different** property in the org (same match logic as Insert → Booking: unique inquiry-date or guest-name match), a **"Looks like `<property>`"** link appears next to it — clicking deep-links to that property's own Inbox with the same `conversationId` open (Meta conversations are keyed by connection, not property, so the same thread resolves there too). No match found → no link; avoids guessing wrong.

**Plans/RBAC decision (cross-property switcher):** No new `PlanFeatureKey` and no new permission leaf — the link only surfaces data the host's own org membership already grants (their org's bookings across properties they can already see in org-scoped booking lists) and navigates through the normal `propertyRoute()` guard on the destination, so the target property's own RBAC still applies unchanged. N/A for `audit-logging` — read-only navigation, no mutation.

**Manage** (Channels / Quick replies / Automation) lives on the property inbox. There is no org-level Inbox route anymore (`/org/:orgSlug/inbox` redirects to Properties). Quick replies and automation data remain **organization-scoped** (shared across properties); Channels connect/disconnect is scoped as described below.

> **Legal notice:** The Channels tab shows a short line under the Meta row while disconnected ("Connecting lets us read and reply to this Page's messages on your behalf", linking Privacy#sharing). It hides once connected. Pattern and full list: [legal.md](../../legal.md#in-app-notices).

## Host-facing knowledge

This is where you read and reply to guest messages for this property: website chat plus Facebook and Instagram when connected. Use **Manage** to connect Meta, save quick replies, and turn on AI automation. Web chat threads belong to this property only; social messages use your connected Facebook Page (this property’s own connection, or the shared organization Page).

**Common host questions**

- Q: Why do I see a badge saying I'm using the organization's Meta account?
  A: Your property hasn't connected its own Facebook Page yet, so you're seeing messages from the shared Page inbox - the same one every other property without its own Page also sees. You can connect a property-specific Page under Channels if you want this listing to use its own account.
- Q: A message doesn't seem to be about this property - what do I do?
  A: If it's a shared org Meta thread, open it and check for a **"Looks like `<property>`"** link next to the Org Meta badge. We match the guest's name or stated dates against bookings across your other properties; if it finds a unique match, tap it to jump straight to that property's Inbox with the same conversation open. No link means we couldn't tell - check the guest's message for details or ask which listing they mean.
- Q: Where do I set quick replies and automation?
  A: On this property Inbox under **Manage** → Quick replies / Automation. Those settings apply across your organization.
- Q: Why can't I reply to some Facebook or Instagram messages?
  A: Meta only allows replies within 24 hours of the guest's last message. After that window closes, you'll need the guest to message you again before you can respond from here.
- Q: Why can't I edit or unsend a Facebook or Instagram message?
  A: Meta has no way to change or take back a message that was already sent to a guest, so we don't offer those actions on Facebook and Instagram threads. Editing the copy here would only change what you see, not what the guest sees. Website chat messages can still be edited and unsent.
- Q: Why do I sometimes see a message a minute after it was sent?
  A: New messages normally show up within seconds. If you are on a team member account for this property, live updates are not available to your role, so the list refreshes about once a minute while the tab is open. It also refreshes as soon as you come back to the tab. The organization owner and organization admins get live updates.
- Q: Suggest did not give me a reply. What can I do?
  A: The AI was busy or could not write one. Nothing was sent to the guest. Tap **Suggest** again in a minute, or type the reply yourself.
- Q: What is the support follow-up toggle?
  A: If a guest messaged within the last 7 days but the normal 24-hour reply window has already closed, the composer can show a support follow-up toggle. Turn it on only for non-promotional follow-ups; it sends with Meta's `HUMAN_AGENT` tag.
- Q: Why does a Facebook or Instagram chat say Guest?
  A: The name comes from Meta (webhook sender, profile, or the Page conversation list). Open the thread once, or wait for their next message, if an older conversation still shows Guest.
- Q: What does Disconnect do?
  A: Disconnect removes the Meta connection and deletes synced Facebook/Instagram conversations from this inbox. You can reconnect again to view and load conversations.
- Q: What should I put in **Tone & rules** under Manage AI response?
  A: Only extra tone or rules. Property details, rates, availability, booking info, and Quick replies are already used automatically - tap the **?** next to the label for that reminder.
- Q: How do I send my guest their approved GAF, a calendar link, or a link to check their security deposit refund?
  A: Tap the **Insert** icon (`+` next to Quick reply and Suggest) in the composer. Pick a property link, public page, map link, payment methods, **Check-in pack**, or search for the guest's booking to insert Stay Guide, Approved GAF, Approved Pet Form, Parking Endorsement, **Use your parking** / **Find parking**, Security Deposit Refund, or Leave a Review - whichever apply to that booking's status. When the thread matches a booking by guest name and inquiry dates, that booking is pre-selected.
- Q: Can quick replies use the guest's name or dates automatically?
  A: Yes. In Manage → Quick replies, open **New reply** or edit a reply, then tap **Placeholders** to insert tokens like guest name, dates, or calendar links. Tokens are highlighted in the editor, and **Preview** shows sample filled text. They fill in for real when you insert a quick reply or send, using the open thread and any auto-matched booking.
- Q: How do I pin a quick reply?
  A: On property Messages, open **Manage → Quick replies**, then tap the pin on a reply (up to five). Pinned replies sort to the top of that list and appear under **Pinned** in the Insert (`+`) menu.
- Q: Can I send a Stay Guide or custom template in chat?
  A: Yes. Open **Insert** (`+`) in the composer and pick a row under **Templates**. You get a full preview first, then **Send**. Web chat shows the template as a rich card the guest can open; Facebook and Instagram receive the same copy as plain text. Email templates are never offered in chat. The guest sees exactly what you sent even if you edit that template later.
- Q: Which templates appear under Insert → Templates?
  A: The stay guide sections, the guest messages (balance reminder, check-in day, check-out reminder, thank you and others), and every custom template on this property. Email templates and templates from other properties do not appear. Parking inboxes do not have a Templates section.
- Q: How are guest messages different from templates?
  A: A guest message is inserted into the composer as editable text, so you can change names, items or amounts before sending. A stay-guide or custom template keeps the card flow and sends as a card the guest can open.
- Q: Can I attach photos or PDFs to a website chat reply?
  A: Yes. Use the paperclip on **website chat** threads (JPEG, PNG, WebP, PDF). Meta Facebook/Instagram replies from this UI remain text-only.
- Q: Why did a guest message stay pending even though Send automatically is on?
  A: Auto-reply only sends answers it can back up with your property details. If the draft mentions a price, amount, account number or another guest that it cannot confirm, or the AI could not produce an answer, nothing is sent and the thread stays pending for you. It also waits about 90 seconds between replies and sends at most 10 AI replies per conversation per hour.
- Q: Suggest did not give me a reply. What can I do?
  A: The AI was busy or could not write one. Nothing was sent to the guest. Tap **Suggest** again in a minute, or type the reply yourself.
- Q: Why do the channel tabs disappear when I open a message on my phone?
  A: The thread takes the full screen on a phone. The tabs and the floating quick access button come back when you tap the back arrow to the conversation list.
- Q: What happens when I delete a quick reply?
  A: We ask first. Quick replies are shared across every property in your organization, so deleting one removes it everywhere and cannot be undone.
- Q: I started typing a reply, checked another conversation, and came back. Is my text still there?
  A: Yes. A typed reply is kept per conversation for the current browser session. Sending clears it.
- Q: Is there a length limit on messages?
  A: Yes, 4,000 characters per message, for both you and the guest.

**Auto-reply safety (`_shared/inboxAutoReplyPolicy.ts`):** a draft the reply guard flags, or the canned fallback line, is **not sent**; `reply_status` stays `pending` so the host sees it. Per conversation: 90 s cooldown, max 10 AI replies/hour. Meta webhook and web chat run the AI step after acknowledging the inbound message. **Suggest** is scoped: a conversation outside the caller's property/parking scope returns 404. When the AI provider fails, Suggest shows the busy line or its own fallback message in a toast, never the provider's text. Message bodies are capped at 4,000 chars (composer `maxLength`, server check). See [`ai-platform.md`](../../../architecture/ai-platform.md) §5.

**Plan gating:** Manual replies and **Manage AI response** stay free. Enabling **Send automatically** requires **`aiChatAutoReply`** (Automation tab pre-flight + **`social-inbox-settings`** PATCH) - the **Send automatically** card title shows a solid `TierBadge` when not entitled. Runtime auto-reply skips when the property plan lacks the feature; org-level contexts without a property id use **`requireOrgPropertyFeature`** / **`orgHasPropertyWithFeature`** on the server. **Connecting Meta** (Facebook/Instagram) requires **`metaChatChannel`** (Business tier and up) - client pre-flight on Connect/Reconnect in Channels **and** the empty-state **Connect** button on Facebook/Instagram tabs (`InboxPage` + Channels tab), server check on **`meta-inbox-oauth-start`**; solid corner `TierBadge` sits on those Connect/Reconnect buttons (not the Meta row title). **Quick replies** require **`quickReplies`** (Starter+) to save or insert into a draft - the Quick replies panel itself stays browsable on Free (preview-open policy), only save (client + server **`social-inbox-templates`** POST/PATCH) and insert-into-draft are blocked; list/delete stay ungated on every tier.

## Permissions

| Permissions                                    | UI                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------- |
| `inbox:view`                                   | Open inbox, read threads                                            |
| `inbox.messages:edit`                          | Send replies, AI suggest                                            |
| `inbox.channels:add` / `:delete`               | Connect / disconnect Meta (+ full backfill); Channels manage button |
| `inbox.quickReplies:add` / `:edit` / `:delete` | Quick reply CRUD; Quick replies manage button                       |
| `inbox.automation:edit`                        | Automation settings; Automation manage button                       |

Manage chrome is **leaf-split**: Channels / Quick replies / Automation buttons and modal tabs only appear when the matching leaves above are granted (not a single umbrella manage flag).

**Booking match** (`matchBookingForConversation`, `useInboxMatchedBooking`): an explicit
`social_conversations.booking_id` wins, because the web chat service sets it when a signed-in
guest opens chat from their trip. Inquiry dates and the guest name stay as the fallback for Meta
threads and older web threads. When several bookings stay ambiguous the matcher returns nothing
rather than guessing — a wrong stay would share the wrong stay guide or documents.

**Insert menu** (`InboxInsertMenu`) rows, in order: pinned quick replies, other snippets (`quickReplies`),
chat templates, property links, public pages, location, payment methods, **Check-in pack**, then
the matched booking. For a matched booking the **Trip link** row leads (every plan,
`issue-guest-trip-link`), followed by Stay guide (Pro+), approved documents, parking, SD refund
and review. The **Check-in pack** leads with the same trip link and deliberately carries **no
door code or Wi-Fi password**: a chat message would bypass the reveal time, so those stay on the
trip page.

## Behavior

- **Deep links:** `?conversationId=` opens a thread and `?platform=web|facebook|instagram` selects its tab (used by the bookings list chat icon and notification rows). `?messageId=` scrolls that chat pill into view once (Activity / push / toast click-through). `?search=` starts with the search box filled (used by **Search Messages**).
- **Manage actions:** Desktop (`lg+`) shows separate header buttons — **Channels**, **Quick replies**, **Automation** — each opening a standard split modal (header divider, body padding). Mobile (`max-lg`) groups them in the hero **Inbox actions** menu (bottom sheet).
- **Platform tabs + sync:** All / Chat / Facebook / Instagram sit in a taller tab track (room around the channel icons). On phone the four tabs take the full row and the sync status pill moves to its own right-aligned row below them, so Instagram is never pushed off-screen; from `sm+` the pill returns to the same row. Tapping the pill opens a standard split modal (header divider, body padding, footer actions) with a short status explanation and **How Messages works**. Idle “Not connected” stays hidden; Channels covers connect. A connection whose import has not completed a day after it started is no longer reported as importing (it falls through to freshness / reconnect).
- **List / thread layout:** driven by the inbox card width (container query), not the viewport, so AI mode canvas and narrow desktops behave like tablets. Below 42rem card width: one pane at a time (list, then thread with a back button). From 42rem: side-by-side with a 17rem list. From 56rem: 400px list. In the split layout, when the filtered list has rows and nothing valid is selected (or the selection left the filter), the newest thread opens automatically (`resolveInboxAutoSelectId`) so the right pane is not an empty “Select a conversation” state. Narrow list-first layouts do not auto-open. A valid selection is kept when new threads arrive at the top. On phone, an open thread hides the channel tabs and the floating Quick Access button, so the composer owns the bottom of the screen; both return with the back button.
- **Channel order:** Inbox tabs, quick-reply filters/groups (sliding segmented filter in Manage → Quick replies), and automation platform toggles use **All** (when present), then **Chat**, **Facebook**, **Instagram**.
- **Manage AI response:** textarea label is **Tone & rules**; a **?** tooltip explains that property facts and Quick replies are already injected. **Reset to default** restores the shipped starter copy.
- **Thread list:** stay dates + channel pill when relevant; no property-name badge (inbox is already property- or parking-scoped). A thread with no message body shows “No messages yet” instead of a lone dash, and unread counts are announced to screen readers next to the dot.
- **Search empty:** a search with no matches says **No conversations match your search.** on every tab, including Chat.
- **Drafts:** a typed reply (and its pending attachments) is kept per thread for the browser session, so switching threads to check something does not lose it. Sending clears that thread's saved draft.
- **Slow loads:** if the thread list or messages have not loaded after 15 seconds, a **Taking longer than usual. Retry** line appears under the skeleton.
- **Realtime deltas:** a live update only enters a cached list when it still matches that list's platform, status and search filters, so a web reply can no longer appear under the Facebook tab or a replied thread under Pending.
- **First Meta connect** from a property (when no org-default Page exists) writes the **org-default** connection so Marketing Studio and other properties can inherit it.
- **Webhook health:** connected Meta rows record `webhook_last_verified_at` and retry attempts. After repeated failed checks, Channels shows **Fix connection**, which re-verifies and re-subscribes the messaging webhook fields in place — without disconnecting or wiping history. Page `subscribed_apps` fields are the allow-listed set in `META_WEBHOOK_SUBSCRIBED_FIELDS` (no `messaging_seen`; Page Graph rejects it). Host-facing Channels / thread-empty copy never shows raw Graph dumps (`friendlyMetaSyncError` / `toHostFacingError`).
- **Message direction and order (meta sync overhaul, phase 1):** a message from the Page or the Instagram account counts as an outbound message, whichever app the host replied from. A guest read receipt marks the host's own messages as seen and leaves the host's unread badge alone. The thread preview, status and timestamp always follow the newest message, so a message that arrives late never rewinds the thread.
- **No Edit or Unsend on Meta threads:** Meta has no API to edit or unsend a Page message, so both are hidden on Facebook and Instagram threads and the server rejects the request. Website chat keeps both.
- **Catch-up:** the thread list refetches when the tab regains focus and when the browser comes back online. A member whose role has no org-wide live updates sees the list refresh about once a minute while the tab is visible. A live channel that re-connects after a drop pulls the list once, since anything sent while it was down was never delivered.
- **Proactive Meta warnings:** Channels can also surface invalid tokens or soon-expiring tokens before a host hits a send failure. **Reconnect** refreshes the full OAuth grant; **Fix connection** remains the lighter webhook-only repair.
- Later Connect from a property that already has an org-default writes a **property override** (`property_id` set); does **not** wipe the org default.
- **Disconnect:** removes the Meta connection and deletes synced Facebook/Instagram conversations from this inbox.
- **Meta connect / sync / disconnect progress:** while the first conversation backfill runs after connect, or while disconnect is processing, a **non-dismissible** modal covers the inbox with title, “may take a few minutes” copy, animated progress, and (during sync) a loaded-conversation count. Outside click, Escape, and close are blocked until the operation finishes. **Channels**, page picker, and other manage modals **close automatically** so only this progress modal is visible (OAuth return shows a toast, not Channels).
- **Channels list:** Meta only (Facebook Messenger + Instagram DMs). TikTok / Airbnb messaging are not offered (API partnership / approval barriers).
- **Reply windows:** Meta DMs are fully open for 24 hours after the guest's last inbound message. After that, but before 7 days have passed, the composer can still send only when the operator explicitly enables the non-promotional **support follow-up** toggle (`HUMAN_AGENT`). Past 7 days, Meta DMs stay fully read-only until the guest messages again.
- **Older history loading:** thread list scrolling paginates only the conversations already stored in Kame. Once the local list is exhausted, older Meta history requires an explicit **Load older from Meta** action instead of silently running a live backfill from scroll position.
- **Error states:** a failed thread fetch now renders a retryable load error instead of falling back to the generic empty state. A failed message fetch keeps the current conversation visible and shows an inline **Retry** banner inside the thread pane.
- Query/body: `property_id` on inbox edge functions; auth via `verifyPropertyAccess` + `inbox:*`.
- **Instagram sender names:** DM threads store the guest’s Instagram username (or name when Meta sends one). Opening a thread that still says **Guest** (legacy webhook rows) refetches the profile from Meta and updates the list.
- **Message body rendering:** plain `body_text` is parsed client-side into rich blocks via shared `ChatRichBody` / `ChatMessageBubble`. Markdown is rendered, not shown raw: `**bold**`, `*italic*`, `~~strike~~`, `` `code` ``, `[label](https://…)`, `#` headings, `>` quotes, `---` dividers, pipe tables (`ui/src/lib/chat/inlineMarkdown.ts`).
- **Share resources:** the composer's **Insert** menu (`InboxInsertMenu`, `+` icon) inserts plain URLs or payment-method text into the draft — no new message type. Sections: Property (page, calendar, guest form, chat link), Pages (showcase, stay guide, listing preview paths), Location (map link from property settings when set), Payment (formatted payment methods from property settings), **Packs** (Check-in pack — times + stay guide + map + calendar when available), and Booking (search or auto-matched booking → status-gated doc links; below Pro (`propertyShowcase`) the **Pages → Showcase / Stay Guide** rows and the booking's **Stay Guide** row stay visible with a Pro pill and open the upgrade modal instead of inserting (`InboxShareRow.lockedFeature`), and the Check-in pack leaves out the stay guide line). Auto-match uses inquiry dates + guest name against this property's recent bookings (`inboxMatchBooking.ts`). Every inserted https link renders as a typed tap card via `urlLinkCardMeta()` / `ChatUrlLinkCard` (calendar, stay guide, form, document, etc.).
- **Quick reply picker:** the composer's quick reply menu (dropdown on desktop, bottom sheet on phone) shows the reply body preview under each title, with placeholder tokens stripped. **Insert** and the mobile **Message actions** menu open as bottom sheets on phone.
- **Quick reply delete:** asks **Delete this quick reply?** first, naming the reply and stating that it is removed for every property. Quick replies are organization-wide, so the confirm is the only undo.
- **Quick reply form:** Title, then **Group** dropdown (All / Chat / Facebook / Instagram), then a Message editor with **Edit** / **Preview**, **Placeholders** (insert modal with sample values), and **Reset** (confirm). Tokens are highlighted in edit mode; Preview fills sample guest/date/link values. Saved body stays plain text for Meta and web chat. Merge fields: `{{guest_name}}`, `{{property_name}}`, `{{check_in_date}}`, `{{check_out_date}}`, `{{inquiry_dates}}`, plus link tokens (`{{calendar_link}}`, `{{property_link}}`, `{{form_link}}`, `{{messages_link}}`, `{{showcase_link}}`, `{{map_link}}`, `{{stay_guide_link}}`). Resolved on insert/send from the open thread + auto-matched booking (`inboxQuickReplyMerge.ts`, `inboxQuickReplyLinks.ts`). The same templates also appear under **Snippets** in the Insert (`+`) menu.
- **Pinned quick replies:** property-scoped pin list in `properties.settings.inboxPinnedSnippets` (max 5). Pin/unpin from **Manage → Quick replies** row actions (property Messages only). Pinned rows sort first and show a **Pinned** badge; Insert (`+`) lists them under **Pinned** (live title/body from the template when the id matches). Requires `inbox.quickReplies:edit`.
- **Guest messages:** Insert (`+`) → **Messages** inserts a message template as editable text in the composer, with placeholders already filled from the thread and the matched booking.
- **Template messages:** Insert (`+`) → **Templates** lists this property's standard + custom templates (email excluded). Selecting one opens a full preview; **Send** writes `social_messages.message_kind = 'template'` with a `template_snapshot` (rendered HTML + name + category). Web chat renders the snapshot as a rich card in the thread and in the guest chat widget; tapping expands it to a full-screen or modal preview. Meta DMs receive flattened text (max 2,000 chars) and stay normal text messages. Template messages cannot be edited; unsend still works. Placeholders resolve from the conversation and the auto-matched booking, and unknown tokens are dropped. Audit: `inbox.chat_template_sent`.
- **Host attachments (web chat):** paperclip in the composer uploads JPEG/PNG/WebP/PDF via `upload-inbox-chat-asset`; outbound send includes `attachments` on `social-inbox-send` (web platform only).
- **Calendar tap-to-modal:** a "Check availability" calendar link card, when tapped in either the host bubble here or the guest's own web chat widget, opens the property's availability calendar in an in-place modal (`BookingCalendarModal`) instead of navigating to a new tab.
- **Approved GAF / Pet share links:** these two PDFs live in private Storage buckets, so their share links use a durable per-booking `document_share_token` (mirrors the Stay Guide token) — a fresh signed Storage URL is minted server-side on every visit, so the link keeps working long after any individual signed URL would expire. Auto-issued the first time a host opens the Share picker on a booking with an approved document. Parking Endorsement is a public bucket URL and needs no token.
- **Feature availability (super-admin):** Keys under `inbox.meta` (connect, reply, auto_reply, sync). Inbound Meta webhooks keep storing messages when off. FB/IG tabs show a status dot; connect/reply/sync surfaces show reason panels or disabled actions; composer and AI suggest respect `inbox.meta.reply`. See [`docs/architecture/feature-availability.md`](../../../../architecture/feature-availability.md).
- **AI auto-reply is tool-calling, not a single text call.** Web and Meta auto-reply, and host Suggest, all run `guestReceptionistTurn.ts` — real property/booking tools, up to 4 rounds, every tool call in a round runs. A guest who clearly asks for a person (or files a maintenance issue during an active stay) gets handled directly, not guessed at. Host Suggest never gets the handoff or write tools — a draft stays a draft.
- **"Needs you" badge:** when the AI hands a thread off to the host (asked for a person, or a fact won't help), the thread list badges it **Needs you** and auto-reply pauses on that thread until a host sends the first reply, which clears it. Mocked E2E: `ui/e2e/features/inbox/inboxHandoffBadge.spec.ts` (`@ci`) — a seeded `ai_handoff_at` conversation shows the badge, a thread without it does not.
- **Guest requests:** an authenticated guest asking the AI receptionist about a prospective stay, or for an early check-in / late check-out, gets a **booking inquiry** or **early check-in / late check-out** card inline in the thread (above the messages) — Approve / Decline buttons. Nothing is booked or changed until a host decides; approving only records the decision (the host still makes the actual booking or time change the normal way). Rate-limited to 3 a day per guest, same as maintenance reports.

## API reference

| Function                             | Notes                                                                                                                                                                                                    |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `meta-inbox-*`                       | OAuth / status / disconnect / backfill — require `property_id`; channel connect uses `inbox.channels:add` (`meta-inbox-oauth-start` / `meta-inbox-oauth-pages` / complete) + `metaChatChannel` on start  |
| `meta-inbox-resubscribe`             | Re-verify + repair Page webhook in place (`inbox.channels:add`)                                                                                                                                          |
| `social-inbox-threads`               | Scoped list                                                                                                                                                                                              |
| `social-inbox-booking-chats`         | Threads for one booking (`booking_id` + `property_id`/`parking_id`, `inbox:view`). Tiers: linked `booking_id`, same signed-in guest, name match (Chat/Facebook/Instagram; Chat only for parking). Max 10 |
| `social-inbox-ensure-booking-chat`   | Open or create the **web (Chat)** thread for a booking (`inbox:reply`). Host-first messaging from the bookings chat icon when no thread exists yet                                                       |
| `social-inbox-messages`              | Messages / mark read / edit / unsend                                                                                                                                                                     |
| `social-inbox-send`                  | Replies; optional `useHumanAgentTag` for 24h–7d Meta DMs                                                                                                                                                 |
| `social-inbox-templates`             | Quick reply CRUD (`inbox.quickReplies:*` + `property_id`); POST/PATCH also require `quickReplies` — GET/DELETE stay ungated                                                                              |
| `chat-templates`                     | Read-only property templates for the composer. List excludes email; `template_key` renders one preview (optional `conversation_id` / `booking_id`). Requires `inbox:view`.                               |
| `social-inbox-settings`              | Automation GET/PATCH (`inbox.automation:edit` + `property_id`)                                                                                                                                           |
| `social-inbox-ai-suggest`            | AI draft (`inbox.messages:edit` + `property_id`)                                                                                                                                                         |
| `issue-booking-document-share-token` | Issue/reuse the GAF/Pet share token for a booking (`bookings.detail.workflow:edit` + `property_id`)                                                                                                      |
| `upload-inbox-chat-asset`            | Host web-chat attachment upload (`inbox.messages:edit` + scope)                                                                                                                                          |
| `get-guest-booking-document`         | Public GET — resolves `?token=&doc=gaf\|pet` to a fresh signed URL                                                                                                                                       |

**Unsaved changes.** Closing with unsaved edits (X, Esc, outside click, Cancel, or leaving the page) asks to **Save & close**, **Discard**, or **Keep editing**. Shared guard: [`unsaved-changes.md`](../../../../architecture/unsaved-changes.md).

## Implementation map

| Area                         | Path                                                                                                                                                                                                                                                                                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page                         | `ui/src/features/dashboard/inbox/pages/PropertyInboxPage.tsx`                                                                                                                                                                                                                                                                                   |
| Loading skeleton             | `PropertyInboxRouteSkeleton` → `InboxPageSkeleton` (`AdminSkeletons.tsx`) — platform tabs, thread list, conversation, composer                                                                                                                                                                                                                  |
| Shell                        | `ui/src/features/dashboard/inbox/pages/InboxPage.tsx`                                                                                                                                                                                                                                                                                           |
| Scope                        | `supabase/functions/_shared/metaInboxScope.ts`, `inboxAccess.ts`                                                                                                                                                                                                                                                                                |
| Auth                         | `resolveInboxAccess` — property or parking only                                                                                                                                                                                                                                                                                                 |
| Share picker                 | `ui/src/features/dashboard/inbox/components/InboxInsertMenu.tsx`, `InboxQuickRepliesTab.tsx`, `lib/inboxPinnedSnippets.ts`, `lib/inboxBookingShareRows.ts`, `lib/inboxMatchBooking.ts`, `lib/inboxInsertContent.ts`, `lib/inboxCheckInPack.ts`, `lib/inboxQuickReplyMerge.ts`, `lib/inboxQuickReplyLinks.ts`, `hooks/useInboxMatchedBooking.ts` |
| Cross-property switcher      | `ui/src/features/dashboard/inbox/hooks/useInboxCrossPropertyMatch.ts` (org-wide `useBookings` + `inboxMatchBooking.ts`), rendered in `InboxConversationView.tsx` header                                                                                                                                                                         |
| Host chat upload             | `upload-inbox-chat-asset/`, `lib/inboxChatAttachment.ts`                                                                                                                                                                                                                                                                                        |
| Calendar tap-to-modal        | `ui/src/components/chat/ChatUrlLinkCard.tsx` (`onActivate`), `ChatRichBody.tsx` (`onCalendarLinkClick`), `ChatMessageBubble.tsx`                                                                                                                                                                                                                |
| Rich link card titles        | `ui/src/lib/chat/parseChatRichBlocks.ts#urlLinkCardMeta`                                                                                                                                                                                                                                                                                        |
| GAF/Pet document share token | `supabase/functions/_shared/bookingDocumentShareToken.ts`, `issue-booking-document-share-token/`, `get-guest-booking-document/`                                                                                                                                                                                                                 |
| Admin document share hook    | `ui/src/features/dashboard/bookings/hooks/useBookingDocumentShareLink.ts`                                                                                                                                                                                                                                                                       |
| Guest resolver page          | `ui/src/features/guest/booking-documents/pages/GuestBookingDocumentPage.tsx` — see [[guest-booking-document\|Guest booking document]]                                                                                                                                                                                                           |
| Migration                    | `supabase/migrations/20261102130000_booking_document_share_token.sql`                                                                                                                                                                                                                                                                           |

## Testing

| Layer | Path / spec                                                                                                                                                                           | Manual                |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Unit  | `supabase/functions/_shared/inboxAiSafetyGuard_test.ts` (formatted account numbers, refusal-plus-figure leak), `tests/evals/aiEvalsOffline.test.ts` (14-case injection fence dataset) | —                     |
| E2E   | `ui/e2e/features/inbox/inboxThreadListSmoke.spec.ts` (`@ci`) — "open Facebook thread shows org Meta badge", "cross-property match suggests switching to the matched property"         | Meta OAuth, live send |
| E2E   | `ui/e2e/features/inbox/inboxDeepLink.spec.ts` (`@ci`) — `?conversationId`, `?messageId` scroll, `?search`, unknown `?platform`                                                        | —                     |
| E2E   | `ui/e2e/features/dashboard/inboxChatTemplates.spec.ts` (`@ci`) — Insert → Templates, preview → Send body, email templates hidden, 375px sheet                                         | Live Meta flattening  |
| E2E   | `ui/e2e/features/inbox/messagesUx.spec.ts` (`@ci`) — phone tab fit, thread FAB/tabs, bottom sheets, search-empty copy, draft retention, delete confirm, composer label                | —                     |
| Unit  | `inboxCachePatch.test.ts` (filter-aware deltas), `inboxFormat.test.ts` (quick reply preview), `inboxMockMode.test.ts` (preview host allow-list)                                       | —                     |
| Tour  | `ui/e2e/features/inbox/messagesTour.slowmo.spec.ts` (`@demo`) — slow-motion walkthrough                                                                                               | —                     |
| N/A   | —                                                                                                                                                                                     | Meta connect manual   |

## Related

- [Parking Inbox](../parking/inbox.md)
- Legacy org inbox URL redirects to Properties
