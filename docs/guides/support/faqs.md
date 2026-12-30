---
title: 'Curated support FAQs'
status: active
tags: [guides, support, faqs, help-center]
updated: 2026-12-27
---

# Curated support FAQs

Cross-cutting answers that do not belong to a single route. Per-page behavior lives in
`docs/guides/routes/**`; this file is the reviewable source for `help_center_faqs` and the
public support page.

One `### Question` block per FAQ. Metadata:

- `category` must match a category in `helpFaqModules.ts`.
- `audience` is `host`, `guest`, or `public`.
- `source` is an optional route-guide path and must exist.
- `order` is optional; file order is the fallback.

Keep answers plain: no code, no database column names, no internal endpoint names, and no
em dashes.

---

### Can I see the host workspace before signing up?

- category: Getting Started
- audience: host
- source: docs/guides/routes/for-hosts.md

Yes. On **For Hosts**, select **Watch demo** to open the product tour. Choose a chapter to see what the feature does, how to use it, and what happens next. Use the sound button to hear the narration. The tour uses sample listings and bookings.

### Can I own two separate organizations with one Google account?

- category: Getting Started
- audience: host
- source: docs/guides/routes/org/selector.md
- order: 10

No. Each account can own one organization. You can still be invited as an admin to other people's organizations.

### What's the difference between Owner and Admin?

- category: Getting Started
- audience: host
- source: docs/guides/routes/org/team.md
- order: 20

The owner can change organization settings, manage billing, and delete the organization. Invited members can run the pages their role allows, and can add properties only when that permission is included.

### Why does a team invite require a Gmail address?

- category: Getting Started
- audience: host
- source: docs/guides/routes/org/team.md
- order: 30

Hosts sign in with Google. The invite email must match the Google account the person will use to accept.

### What happens if I delete the organization?

- category: Getting Started
- audience: host
- source: docs/guides/routes/org/settings.md
- order: 40

Deletion is permanent and only allowed when there is no booking history and no blocking finance or maintenance records. You must type the organization slug to confirm. Your Google sign-in account stays; only this org and its properties are removed.

### Does Kame replace Airbnb or Agoda?

- category: Getting Started
- audience: public
- source: docs/guides/routes/for-hosts.md
- order: 42

Kame gives you a direct booking channel and the tools to run each stay. You can still use marketplaces for discovery. Airbnb availability and reservations can sync into Kame today. Connections for Agoda and other channels are not available yet.

### Does Kame charge a commission on property bookings?

- category: Plans & Billing
- audience: public
- source: docs/guides/routes/for-hosts.md
- order: 15

Active property plans use a subscription and do not charge a Kame percentage on each property booking. Parking has a separate fee model. Payment provider fees and fees from other booking channels may still apply.

### How does Kame help guests trust a listing?

- category: Account & Security
- audience: public
- source: docs/guides/routes/for-hosts.md
- order: 15

Hosts submit identity and listing-rights information for review before going live. Guests also get clear booking, payment, policy, and stay details in one place. Verification reduces risk, but no platform can promise that fraud is impossible.

### Why can't I see the Add property button?

- category: Getting Started
- audience: host
- source: docs/guides/routes/org/properties.md
- order: 50

Adding a property needs that permission on your org role. Owners always have it. Invited members only see the button when their template or custom role includes it.

### What's the difference between Manager and Staff on a property team?

- category: Team & Permissions
- audience: host
- source: docs/guides/routes/org/property/team.md
- order: 10

Full Access includes finance, settings, team management, and notifications editing. Operations covers bookings and maintenance day to day plus inbox replies, but not finance, settings, or team management.

### How do property team invites work?

- category: Team & Permissions
- audience: host
- source: docs/guides/routes/org/property/team.md
- order: 20

Enter their Gmail address, choose a role, and they get an email link valid for seven days to accept and join this property.

### What's the difference between Manager, Staff, and Viewer on a parking team?

- category: Team & Permissions
- audience: host
- source: docs/guides/routes/org/parking/team.md
- order: 30

Managers have full parking access including team invites. Staff can handle operational work such as editing bookings and viewing pricing. Viewers can look but not change sensitive settings.

### Can a parking team member access my properties too?

- category: Team & Permissions
- audience: host
- source: docs/guides/routes/org/parking/team.md
- order: 40

Only if they are also invited at the org or property level. Parking invites grant access to this slot only.

### How many team seats does my plan include?

- category: Team & Permissions
- audience: host
- source: docs/guides/routes/org/team.md
- order: 50

Free includes the owner only. Starter includes 3 seats, Pro 5, Business 10, and Managed is unlimited. Org seats are shared across every property in the organization.

### What happens to team members if I downgrade?

- category: Team & Permissions
- audience: host
- source: docs/guides/routes/org/property/team.md
- order: 60

Nothing is deleted. Members above the new seat limit are disabled and marked Plan limit, with their roles and permissions saved. Upgrading again restores them automatically, oldest first.

### How do I create a new booking?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/bookings.md
- order: 10

Use New booking in the page header. It opens the guest booking form for this property.

### Can I bulk-import bookings from a spreadsheet?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/bookings.md
- order: 20

Yes. Use Import beside New booking on a property. Upload a CSV or Excel file, or download your Google Sheet as Excel or CSV first, then confirm the column mapping and review the rows. Past stays commit as Imported; today and future stays show Pending Review but still appear when you filter by Imported. No new-booking emails or calendar events are sent on import.

### Can I go back a step if I made a mistake on a booking?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/bookings-detail.md
- order: 30

Yes. Return to step at the bottom left moves the booking to a previous status. Existing fields and documents get reset, and no emails go out. It always names the step you are moving to and asks you to confirm first.

### Does adding parking after review send the booking back to Pending Review?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/bookings-detail.md
- order: 35

No. The booking keeps its current status and Parking shows as an outstanding step under Pending Documents. Once the booking is Ready for Check-in, the same parking step stays available as late parking. Complete the parking step before you proceed to the next stage.

### Why can't I cancel this booking?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/bookings-detail.md
- order: 40

Cancelling is only available up to Ready for Check-in. Once a booking reaches Ready for Check-out the stay has already happened, so it gets finished or refunded instead of cancelled.

### Why don't I see a down payment or security deposit on an Airbnb booking?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/bookings-detail.md
- order: 45

Airbnb collects the stay payment and any deposit on their platform, so those fields are hidden and left at zero. You still record the booking rate, pet fee, and any additional fee. The Pricing tab says Stay paid through Airbnb.

### Can I close calendar dates without creating a booking?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/calendar.md
- order: 50

Yes. Select future available nights on the Pricing calendar and choose Block. Guests cannot select or submit those nights.

### Where do I see every stay and parking reservation in one list?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/bookings.md
- order: 60

Open Bookings from the organization sidebar. It combines property stays and parking reservations, and the Booking type filter narrows the list to one kind.

### How do I add a booking from the organization Bookings page?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/bookings.md
- order: 65

Tap New booking, choose a property or parking slot, then fill the same form as on that listing. If you only have one listing, the form opens right away.

### How do I add a parking reservation?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/parking/bookings.md
- order: 70

Use New booking on the organization Bookings page and pick the parking slot, or open that slot's Bookings page and use New booking there.

### How do I add a new parking slot?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parkings.md
- order: 10

Tap Add parking, or use the plus menu in the sidebar switcher, then complete setup on the new slot's settings page.

### Is a standalone parking slot the same as parking tied to a stay booking on a property?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parkings.md
- order: 20

No. These are standalone parking listings such as tower slots or motorcycle bays. Guest stays that only need parking at a rental unit are still managed under property bookings.

### What do guests actually see on a parking listing?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/settings.md
- order: 30

Basic info, photos, location, and amenities flow to your public parking page. Keep the photos and description accurate before sharing the link. Guests pay through PayMongo at checkout, so there are no payment details to fill in.

### How many photos can I add to a parking listing?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/settings.md
- order: 31

Up to 3. The starred photo is the cover and shows first on your public parking page. Drag the photos to change their order.

### Why is there no Payment section on parking settings?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/settings.md
- order: 55

Guests pay Kame Space for parking when they book, so you do not enter payment methods for a slot. Anything saved there before is kept for history but is no longer used or shown.

### How do guests pay for parking while online payment is off?

- category: Parking
- audience: host
- source: docs/guides/routes/parkings.md
- order: 56

They pay by bank transfer or e-wallet to a Kame Space account and upload the receipt on their request page. Pay online shows as Coming soon. While we check the receipt the booking shows **Checking payment** on your Bookings page, the slot stays held, and the guest cannot cancel. Once it is confirmed the booking is paid and you are notified as usual.

### How do weekend parking rates work?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/pricing.md
- order: 40

Friday through Sunday nights use the weekend nightly rate automatically. Monday through Thursday use the weekday rate unless you set a custom price on the calendar for those dates.

### Who can add or delete parking finance transactions?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/finance.md
- order: 50

Team members with finance edit access for this parking slot. View-only roles can see summaries but not change lines.

### Can I hide a parking slot without deleting it?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/settings.md
- order: 60

Yes. Open the slot's Settings and use Archive in the Danger Zone. It stops showing on your public parking page but keeps its reservations and settings, and you can restore it later.

### Why can't I add a parking slot?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parkings.md
- order: 70

Adding a parking slot needs the Add parking permission. Owners always have it, and invited members only when their org role includes it.

### What's the difference between Archive and Delete for a property?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/settings.md
- order: 10

Pause stops new bookings for a while and keeps everything else running, including your bill. Archive retires the property: records stay, automations stop, and it leaves your bill from the next cycle. Delete permanently removes a property that has no records, so use Archive for a unit with past stays.

### Why can't I restore my archived property?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/settings.md
- order: 12

Restore needs a verified listing and a current listing contract. A new listing has to be approved first, and an ended contract has to be renewed. The Listing status card tells you which one applies.

### Can guests still book a property I archived?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/settings.md
- order: 13

No. A paused listing keeps its page but shows Not taking new bookings. An archived, suspended, or unapproved listing is hidden, and its direct booking link shows the same closed message. Guests who already booked keep their form, trip page, and stay guide.

### Does archiving stop my bill?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/settings.md
- order: 14

Yes, from the next cycle. Archiving removes the property from your plan, so the current period is still paid and the next invoice is lower. Paused and suspended properties stay on your bill.

### What stops when I archive a property?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/settings.md
- order: 15

New bookings, calendar imports, the calendar export link, scheduled social posts, Smart Pricing, Telegram digests, inbox AI replies, and the voice receptionist. Refunds, cancellation refunds, and review requests keep running.

### Where do I configure which documents guests must submit (GAF, pet approval, etc.)?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/settings.md
- order: 20

Document requirements are set at the development level by the platform team, under Super Admin, Developments, Document Requirements. All properties in that development inherit the same list.

### Which templates do guests actually see?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/templates.md
- order: 30

Ten stay guide sections are available. Welcome, check-in, house rules, emergency and safety, and check-out show by default. Getting here, using the unit, and building amenities start hidden until you review the copy and switch them on. Parking appears only when the booking needs parking, and pets only when the guest brings a pet. Email templates are used for automated messages throughout the booking process.

### Where does a new template go?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/templates.md

New templates start in **Custom**. To file one in a section or folder, open that group's menu and choose **Add template**, or use **Move** afterwards. Move always offers Custom, so you can take a template back out of a folder.

### Why can I only preview templates?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/templates.md

Your role can view templates but not change them. Ask the owner or a teammate with template edit permission if the copy needs an update. Read-only members see Preview with no Save button.

### How do I get a shareable link for the stay guide?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/public-pages.md
- order: 40

There is not one link you can reuse. Each guest gets their own personal link automatically once their booking reaches ready-for-check-in.

### How do I edit the stay guide text or photos?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/public-pages.md
- order: 50

Open Public Pages, then Stay Guide, then Edit, then Content. Expand a section to change its text or upload a photo. Changes show in the live preview.

### Does archiving a property remove its bookings?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/properties.md
- order: 60

No. Archive keeps every booking and all history and stops automations. Archiving is blocked until open stays finish or are cancelled, so no guest with a coming stay is left without a guide. Delete only works on a property with no records.

### Where do GAF and pet request emails go?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/settings.md
- order: 70

They go to the building admin email shown read-only in Email automations. It comes from your development's PMO email, which the platform team sets in Super Admin. If it is empty, GAF and pet emails cannot send, but it never blocks saving the rest of the page.

### What does free parking on your own slots do?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/settings.md
- order: 80

When a guest from this property books one of your own parking slots, they skip payment. Slots owned by other hosts are still paid. The switch stays visible but grayed out until Allow Parking is on and you have at least one active parking slot. The line under it tells you which one is missing, and the Parking link takes you to your slot list. The option does nothing while Allow Parking is off.

### Why are next-stay vouchers off by default?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/settings.md
- order: 82

Vouchers are opt-in. New properties start with the switch off so guests are never promised a discount you have not configured. Turn it on under Reviews & vouchers, Manage on Next-stay vouchers, then pick your prizes and reveal style. Turning it off later skips the voucher step for new stays; codes guests already claimed still work.

### How long does external review approval take?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/settings.md
- order: 84

Every Airbnb or Facebook review you add needs a proof screenshot and admin approval. Our team checks submissions manually, so it can take some time. Only approved reviews appear on your public listing. Editing a review sends it back for review, and approved text is hidden until it is approved again.

### Why did the Parking owners field disappear?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/settings.md
- order: 90

Property parking broadcast emails were retired. Parking now uses Find parking and the shareable parking link, so there is no owner BCC list to maintain. Nothing you set there affects email today.

### Do I need a different Telegram bot for every notification module?

- category: Notifications
- audience: host
- source: docs/guides/routes/org/property/notifications.md
- order: 10

No. One shared bot token is enough. Save it once at the top and each module can reuse it, or override it with its own token if you want. Use different Chat IDs so each module posts to the right group.

### Can I turn off just one type of notification alert?

- category: Notifications
- audience: host
- source: docs/guides/routes/org/property/notifications.md
- order: 20

Yes. Each module (Chat, Marketing, Staff, Operations, Finance, and Maintenance) has its own Enable notifications toggle, so you can turn on only what you need.

### How do I pick a Telegram group for alerts?

- category: Notifications
- audience: host
- source: docs/guides/routes/org/property/notifications.md
- order: 30

Leave Chat ID empty, tap Scan for chats in that field, then choose your group from the dropdown. Add the bot to the group and send a message first if nothing appears.

### Can I test a notification module before turning it on?

- category: Notifications
- audience: host
- source: docs/guides/routes/org/property/notifications.md
- order: 40

Yes. Use Save and test in that module. It confirms the bot token and chat ID before alerts start.

### What are the cards at the top of the Notifications page?

- category: Notifications
- audience: host
- source: docs/guides/routes/org/property/notifications.md
- order: 50

Unread and Messages count what is waiting for you. Telegram on and Connected show how many Telegram modules are switched on, and how many have a bot token plus chat ID. Tap a card to open the tab it describes. Settings such as phone push and per-group switches live behind Manage in the header.

### Where do I turn on phone notifications?

- category: Notifications
- audience: host
- source: docs/guides/routes/org/property/notifications.md
- order: 60

Open Notifications and tap Manage in the header. Notifications on this device is the per-device switch, and Push preferences picks which groups can buzz you. The Activity list also covers your whole organization, not just one property.

### Can I see what was sent to my Telegram groups?

- category: Notifications
- audience: host
- source: docs/guides/routes/org/property/notifications.md
- order: 70

Yes. Open Notifications and switch to the Telegram tab. It lists the last 15 days of messages with the module, the text and the time, newest first. A rejected send is kept with Telegram's reason so you can fix the chat ID.

### How do I pause every Telegram alert at once?

- category: Notifications
- audience: host
- source: docs/guides/routes/org/property/notifications.md
- order: 80

Open Manage, switch to the Telegram tab, and turn off Telegram delivery. Every module keeps its own switch and settings, so turning delivery back on restores your setup. In-app Activity keeps recording either way.

### Why can't I reply to some Facebook or Instagram messages?

- category: Guest Communication
- audience: host
- source: docs/guides/routes/org/property/inbox.md
- order: 10

Meta only allows replies within 24 hours of the guest's last message. After that window closes, the guest needs to message you again before you can respond from here.

### What does the chat icon on a booking do?

- category: Guest Communication
- audience: host
- source: docs/guides/routes/org/property/bookings.md
- order: 15

It opens that guest's conversation in Messages. One chat opens straight away, several let you pick the channel, and none starts a new website Chat when you can reply so you can message first. View-only team members get a Search Messages tip instead. Website chats linked to the booking match exactly, while Facebook and Instagram chats match by guest name when they are not linked. You only see the icon if you can view Messages.

### Where do I set quick replies and automation for Guest Inbox?

- category: Guest Communication
- audience: host
- source: docs/guides/routes/org/property/inbox.md
- order: 20

On the property Inbox under Manage, then Quick replies or Automation. Those settings apply across your organization.

### Why can't I edit or unsend a message I sent on Facebook or Instagram?

- category: Guest Communication
- audience: host
- source: docs/guides/routes/org/property/inbox.md
- order: 25

Meta cannot change or take back a message that was already sent to a guest, so those actions are not offered on Facebook and Instagram threads. Editing the copy here would only change what you see, not what the guest sees. Website chat messages can still be edited and unsent.

### Why does a new message sometimes take a minute to show up?

- category: Guest Communication
- audience: host
- source: docs/guides/routes/org/property/inbox.md
- order: 26

New messages normally appear within seconds. If your role does not include org-wide live updates, the list refreshes about once a minute while the tab is open, and it refreshes straight away when you come back to the tab. Organization owners and organization admins get live updates.

### Do I need to connect Facebook before I can publish marketing content?

- category: Guest Communication
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 30

Yes. Connect your Facebook Page and Instagram through Guest Inbox first. Without that, you can still design and download assets, just not publish them from here.

### Can I connect Facebook or Instagram to a parking inbox?

- category: Guest Communication
- audience: host
- source: docs/guides/routes/org/parking/inbox.md
- order: 40

No. Meta messaging is only available for property inboxes. Parking Guest Inbox is website chat only.

### Do parking quick replies apply to every slot?

- category: Guest Communication
- audience: host
- source: docs/guides/routes/org/parking/inbox.md
- order: 50

No. Quick replies and automation are stored for that parking listing only. Other slots keep their own setup.

### How do I get a finance report to send to my accountant?

- category: Billing & Finance
- audience: host
- source: docs/guides/routes/org/property/finance.md
- order: 10

Use Export report in the page header. You can export just the summary, just stays, just transactions, or a full combined report as a PDF for the date range you picked.

### A booking showed up in my Finance list. Did someone add it manually?

- category: Billing & Finance
- audience: host
- source: docs/guides/routes/org/property/finance.md
- order: 20

No. Every stay's income comes in automatically, alongside anything you add manually like expenses. You don't need to add booking income yourself.

### Can I see guest stay payments on the parking finance page?

- category: Billing & Finance
- audience: host
- source: docs/guides/routes/org/parking/finance.md
- order: 30

No. That ledger is for the parking slot's own operating transactions. Guest stay payments stay under each property's finance module.

### Can I edit just one occurrence of a recurring expense?

- category: Billing & Finance
- audience: host
- source: docs/guides/routes/org/property/finance.md
- order: 40

Yes. When you edit or delete a recurring transaction, you choose whether the change applies to that occurrence, that one and all future ones, or the whole series.

### My expense repeats on the 31st. What happens in February?

- category: Billing & Finance
- audience: host
- source: docs/guides/routes/org/property/finance.md
- order: 45

It moves to the last day of that month, so February is the 28th (the 29th in a leap year) and April is the 30th. The series still produces one entry every month, and it returns to the 31st in a month that has one.

### Do the finance charts follow the date range I pick?

- category: Billing & Finance
- audience: host
- source: docs/guides/routes/org/property/finance.md
- order: 50

Yes. The summary cards, charts, and transaction list all use the selected range. Booking income is counted for the nights that fall inside it.

### Can I use my own category for an expense?

- category: Billing & Finance
- audience: host
- source: docs/guides/routes/org/property/finance.md
- order: 60

Yes. Pick Other (type your own), then type the category name and press Enter (or choose Use "..."). It saves with the transaction and works in filters, charts, and reports like the built-in categories.

### How do I get Telegram reminders for maintenance tasks?

- category: Maintenance & Operations
- audience: host
- source: docs/guides/routes/org/property/maintenance.md
- order: 10

Go to Notifications and open the Maintenance section to connect your Telegram bot and turn on reminders. The Maintenance page tracks the tasks; Notifications controls when alerts are sent.

### What alerts does the Operations notification module cover?

- category: Maintenance & Operations
- audience: host
- source: docs/guides/routes/org/property/operations.md
- order: 20

Booking workflow notifications, such as new bookings, status changes, and other admin alerts your team wants in Telegram.

### Can a maintenance reminder repeat on a schedule?

- category: Maintenance & Operations
- audience: host
- source: docs/guides/routes/org/property/maintenance.md
- order: 30

Yes. When you add or edit a reminder, set it as a recurring series. One-off tasks and completed history stay separate.

### Is exporting a maintenance report included on my plan?

- category: Maintenance & Operations
- audience: host
- source: docs/guides/routes/org/property/maintenance.md
- order: 40

Viewing reminders is included on every plan. PDF export needs the reporting feature, which starts on Starter, and the export permission on your team role.

### Can I use my own category for a maintenance task?

- category: Maintenance & Operations
- audience: host
- source: docs/guides/routes/org/property/maintenance.md
- order: 50

Yes. Pick Other (type your own), then type the category name and press Enter (or choose Use "..."). It saves with the reminder and works in filters, cards, and reports like the built-in categories.

### What is the difference between Pending and Overdue on Maintenance?

- category: Maintenance & Operations
- audience: host
- source: docs/guides/routes/org/property/maintenance.md
- order: 60

Pending is work due today or later. Overdue is unfinished work whose scheduled date has passed. A task you finish late counts as Completed, not Overdue. The list opens with Due soonest first, and unfinished reminders from older months stay in view.

### How do I mark a maintenance task done quickly?

- category: Maintenance & Operations
- audience: host
- source: docs/guides/routes/org/property/maintenance.md
- order: 70

Use the check icon on the reminder row, card, or calendar day. On phone, open the ... menu and choose Mark done. The confirmation has an Undo action. You can also tick Mark as done when editing.

### Can AI turn a guest's report into a maintenance task?

- category: Maintenance & Operations
- audience: host
- source: docs/guides/routes/org/property/decisions.md
- order: 80

Yes, with AI agents on (Settings > AI features > AI agents, Pro and Business plans). When a guest writes that something is broken, the AI prepares a maintenance task with a priority and date and puts it in Decisions. You approve, edit, decline, or tell the AI what to change. Nothing is created without your approval unless you set it to Do it automatically, and automatic tasks can be undone for 24 hours. A guest report waits in Decisions until you act on it. If you set the action to Off, guest chat reports go straight to Maintenance as before.

### Can I tell the AI who to call for repairs?

- category: Maintenance & Operations
- audience: host
- source: docs/guides/routes/org/settings.md
- order: 85

Yes. Go to Settings > AI features > What the AI knows and add a note, such as "Our plumber is Mang Jun. Call him first for leaks." A note can apply to all properties or one. When the AI prepares a maintenance task that fits, it adds your note to the task so you see it before you approve. Remove a note and the AI stops using it. You need AI agents on.

You can also say it while using Tell AI on a decision ("call Mang Jun, he's our plumber"). The AI then shows a Remember this card in Decisions, and the note is kept once you press Save note. You can keep up to 200 notes; at the limit, remove one in Settings and save again.

### What can I ask the AI assistant?

- category: AI Assistant
- audience: host
- source: docs/guides/routes/org/assistant.md
- order: 10

Open the sparkles button on any dashboard page. A new chat has a Questions and Actions switcher with five starters on each side. Questions cover check-ins, occupancy, balances, maintenance, and what a status means. Actions can move a booking forward, re-check receipts, or cancel, and risky changes still ask you to confirm. Inbox conversations are not covered yet.

### Can I attach a receipt or GAF in the AI assistant chat?

- category: AI Assistant
- audience: host
- source: docs/guides/routes/org/assistant.md
- order: 20

Yes. Use the paperclip next to the message box for a photo or PDF, up to three files at 4 MB each. Use the calendar button to pin a stay so the assistant knows which booking you mean.

### Where does the AI assistant get its answers about my property?

- category: AI Assistant
- audience: host
- source: docs/guides/routes/org/assistant.md
- order: 30

It reads your live dashboard data and the help guides for the page you are on. It should say when it cannot find an answer instead of guessing. If it is unsure, open the relevant page or file a ticket.

### What if the AI assistant says it is busy?

- category: AI Assistant
- audience: host
- source: docs/guides/routes/org/assistant.md
- order: 40

Wait a minute, then tap Retry, or send your message again if you do not see it or you attached a file. If you asked for a change, check the page first so you do not ask for it twice.

### Can I connect my own AI agent to Kame Space?

- category: AI Assistant
- audience: host
- source: docs/guides/routes/org/settings.md

Yes. Go to **Settings → Agent access**, choose **Manage**, then **New token**. Pick **Read only** or **Read and write** and paste the token into your agent. Read and write can also change, move and cancel bookings, change prices, block and open dates, add and edit finance and maintenance entries, and reply to guests. The token is shown once, and you can revoke it at any time.

### Is billing per property or per organization?

- category: Plans & Billing
- audience: host
- source: docs/guides/routes/org/plans.md
- order: 10

Pricing is per property, but you pay once for the whole organization. Every listing in the org is included automatically.

### What plan names will I see?

- category: Plans & Billing
- audience: host
- source: docs/guides/routes/org/plans.md
- order: 20

Free, Starter, Pro, Business, and Managed. Pro adds Marketing Content Studio, Airbnb calendar sync, and Smart Pricing. Business adds Meta publishing and the full AI toolkit.

### Can I change my plan at any time?

- category: Plans & Billing
- audience: host
- source: docs/guides/routes/org/plans.md
- order: 30

Yes. Owners change plans from Plans and Billing. An upgrade starts right away: you pay the difference for the rest of the period and get a new billing period from today. Moving to a lower plan, or canceling, waits for the end of the period you already paid for. You keep every feature until then and can undo it with one click.

### What happens when I add a property on a paid plan?

- category: Plans & Billing
- audience: host
- source: docs/guides/routes/org/plans.md
- order: 40

On a paid plan in good standing the new property joins your plan right away. The share of its cost for the rest of the period is added to your next payment. If a payment is overdue, the property stays on Free until you pay. Billing covers every property in the organization except archived ones.

### What happens if I miss a payment?

- category: Plans & Billing
- audience: host
- source: docs/guides/routes/org/plans.md
- order: 50

The organization becomes past due and keeps every paid feature during the grace period. After that, paid features pause and the organization works like the Free plan until you pay. Your data and guest booking pages are not affected. If the payment stays missing for 30 more days, the plan ends and the organization stays on Free.

### What happens when I downgrade or cancel?

- category: Plans & Billing
- audience: host
- source: docs/guides/routes/org/plans.md
- order: 52

Nothing changes until the period you paid for ends. You keep every feature until then, and you can keep your plan from the Billing tab before that date. After the date, features that are not in the new plan turn off. Your data and past results are kept. Unused time is not paid back in cash.

### How do I pay for my plan while online payment is off?

- category: Plans & Billing
- audience: host
- source: docs/guides/routes/org/plans.md
- order: 53

Choose your plan and tap Continue to payment. Send the exact amount shown to one of the GCash, Maya or bank accounts listed, then add the reference number and a photo or PDF of your receipt. We check it by hand and email you once it is confirmed. Your plan does not lapse while the receipt is being checked. If it is not accepted, you see the reason on the Billing tab and can upload a new one.

### Can I get a receipt for my payments?

- category: Plans & Billing
- audience: host
- source: docs/guides/routes/org/plans.md
- order: 54

Yes. Every payment on the Billing tab has a numbered receipt you can download. Add your legal name, address, TIN and a billing email under Billing details and they are printed on it. It is a payment receipt, not a BIR official receipt.

### What is account credit?

- category: Plans & Billing
- audience: host
- source: docs/guides/routes/org/plans.md
- order: 56

When an upgrade credits you more than the new plan costs, or a payment arrives after your plan already changed, the amount stays on your account as credit. It comes off your next payment automatically. It is not paid out as cash. Ask support if you would rather have a refund.

### Why can't I delete my organization?

- category: Plans & Billing
- audience: host
- source: docs/guides/routes/org/plans.md
- order: 58

While a paid plan is active you can't delete the organization, because you have already paid for the period. Cancel the plan from Plans & Billing, then delete the organization once the plan has ended. A free trial or a plan given by our team doesn't block deletion. Organizations with booking history also can't be deleted: archive the properties instead.

### How do I get the Managed plan?

- category: Plans & Billing
- audience: host
- source: docs/guides/routes/org/plans.md
- order: 60

Managed is sales-assisted. Choose Contact sales on the Managed card, or file a ticket from Help and Support, and our team will confirm onboarding and pricing.

### What is the Plan button in Marketing?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 5

It opens What to post: a short list of what to share, when, and why, built from your own calendar (open nights, weekend gaps, reviews, rates). The loop is suggest, make in Marketing Studio, then share or mark done. On a phone, tap the calendar icon at the top right of Marketing. On a computer, use the Plan button next to the page title. Nothing is invented, and it works without AI.

### What is Marketing Studio?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 10

It is where you create promotional content for a property: availability calendars, social posts, short videos, and AI-generated photos. You can download what you make or publish it to a connected Facebook Page or Instagram account.

### What is a theme?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 20

A theme is your look: colors, fonts, a background style, and a corner style. Calendars, posts, videos, and AI results made inside a theme use it, so the marketing looks like one brand.

### Can I edit something after AI makes it?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 30

Yes. Open the item from Your creations and keep editing by hand, or send a change request and compare versions. Nothing you already made is lost.

### Where does the text on an AI post come from?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 40

Times, deposit, and amenities come from your property settings word for word. The AI writes the headline and short lines, but it cannot add an amenity, price, or time you have not saved.

### How do I add text and labels to a video?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 55

Open the video and tap Text, then Text styles. Pick a Headline, Caption, Name tag, Location, Price, Rating or Button and it lands where the playhead is. Tap Style to restyle it with one tap, or Edit to change the words. Drag the ends of its bar on the timeline to show it for longer or shorter.

### How do I change the words on my video?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 55.5

Tap the text on the video, then tap it again to edit it. You can also select it on the timeline and tap Edit. Captions work the same way, and Edit captions lists every line so you can fix them in one place.

### Can I record a voiceover on my video?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 56

Yes. In the video editor tap Audio, then Record voice, allow the microphone and tap the red button. Talk while the video plays and tap again to stop. Your voice is saved to Your media and counts toward your storage. Music gets quieter by itself while you talk.

### How do I add trending music to my video?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 57

In the video editor tap Audio, then Music. You start on Trending songs. The top row is Saved, Trending, Popular, Genres, Moods and For stays. Genres, moods and stay ideas open a second row (Chill, Calm, Beach day and so on). Tap a song to hear it, the bookmark to save it on this device, and the plus button to add it where the playhead is. Songs you add are part of your video, so they are in the download and in posts.

### Can I use songs from Instagram?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 58

Yes, for Instagram Reels. In Music tap Instagram, pick a song and tap Use. Instagram adds the song when you post the video as a Reel from Publish. You need Instagram connected in Messages, and some accounts do not get Instagram music. The song is not in a downloaded video.

### Why is my Instagram song not in the downloaded video?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 59

Instagram only adds its songs when you post a Reel from Publish. A download is just your video. If you want music inside the file, pick a song from In video instead. Those are mixed into the download and into posts.

### Can I get subtitles made automatically?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 57

Yes. Record a voice or add a video with sound, then tap Text and Auto captions. Pick what to listen to and the language, and the words appear on your video with the spoken word highlighted. You can fix any word in Edit captions. The sound is sent to our speech service to write the words and is not kept. Captions use your AI allowance.

### Can I recover something I deleted?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md
- order: 50

Yes, for 30 days. Use Undo right after deleting, or open History, choose Recently deleted, and restore it. After 30 days it is gone for good.

### What does the property Analytics page show?

- category: Analytics & Reports
- audience: host
- source: docs/guides/routes/org/property/analytics.md
- order: 10

It shows how this listing performs for the date range you pick: occupancy, rates, new bookings, guest mix, and where bookings come from.

### Why does occupancy look different from the dashboard?

- category: Analytics & Reports
- audience: host
- source: docs/guides/routes/org/property/analytics.md
- order: 20

Analytics uses a night-by-night calculation like the dashboard, but it lets you choose a custom range and always shows a period-over-period comparison.

### What does Unknown mean in Guest origins or Age?

- category: Analytics & Reports
- audience: host
- source: docs/guides/routes/org/property/analytics.md
- order: 30

Some bookings do not have a parseable address, nationality, or guest age. They are shown as their own bucket instead of being dropped, so the percentages stay honest.

### What does Marketing results show?

- category: Analytics & Reports
- audience: host
- source: docs/guides/routes/org/property/analytics.md
- order: 40

Visits and booking requests from tracked planner posts in the selected period. The numbers are a lower bound. If nothing was tracked, Open plan takes you to Marketing to schedule posts.

### Can I download an analytics report on Free?

- category: Analytics & Reports
- audience: host
- source: docs/guides/routes/org/property/analytics.md
- order: 50

Export PDF is on Pro. The button still shows on Free, and tapping it opens the plan upgrade options.

### When does a review become visible?

- category: Reviews & Reputation
- audience: host
- source: docs/guides/routes/org/property/reviews.md
- order: 10

Guest reviews stay hidden until both sides finish, or until 14 days after checkout pass. That gives each side a fair chance to write without seeing the other review first.

### Can I respond to a review and change the response later?

- category: Reviews & Reputation
- audience: host
- source: docs/guides/routes/org/property/reviews.md
- order: 20

Yes. You can write, edit, or remove your public response from Received. The guest is emailed only when the response first appears.

### What does Report do on a review?

- category: Reviews & Reputation
- audience: host
- source: docs/guides/routes/org/property/reviews.md
- order: 30

It sends the review to the platform team, who can keep or remove it. You can file up to two open reports per review.

### What is Auto-review?

- category: Reviews & Reputation
- audience: host
- source: docs/guides/routes/org/property/reviews.md
- order: 40

On Pro, Auto-review can post your guest review from a template a few days after checkout. It skips stays with issue tags, open maintenance, or a reduced deposit. It never posts a response on its own.

### Can I use a guest review in marketing?

- category: Reviews & Reputation
- audience: host
- source: docs/guides/routes/org/property/reviews.md
- order: 50

Yes. Use in marketing opens Marketing Studio on Posts with that review selected, so you can put it on a graphic.

### What is Public Pages?

- category: Public Pages
- audience: host
- source: docs/guides/routes/org/property/public-pages.md
- order: 10

Public Pages lists every guest URL for a property: Showcase, Stay Guide, the listing, and the operational pages such as calendar, booking form, messages, refund form, and guest review.

### What is Showcase?

- category: Public Pages
- audience: host
- source: docs/guides/routes/org/property/public-pages.md
- order: 20

Showcase is a shareable one-page landing link with animated templates. It is separate from your marketing listing and needs Pro or above for the live page.

### Why doesn't the refund or find-parking copy link work for a guest?

- category: Public Pages
- audience: host
- source: docs/guides/routes/org/property/public-pages.md
- order: 30

Find parking now copies a plain marketplace link, so it works without a booking. Refund and guest review links still need a specific stay: open Public Pages, go to Booking links, choose Copy link, then pick the stay. Only stays ready for check-out or pending SD refund are listed. Completed stays are hidden because the refund is already settled.

### Is there a Save button in the page editor?

- category: Public Pages
- audience: host
- source: docs/guides/routes/org/property/public-pages.md
- order: 40

On Pro and above, changes save automatically and the header shows Unsaved, Saving, then Saved. Below Pro, autosave is not included, so a Save button appears and opens the upgrade prompt instead of saving.

### Which public links are personal to one booking?

- category: Public Pages
- audience: host
- source: docs/guides/routes/org/property/public-pages.md
- order: 50

Stay guide, security-deposit refund, and guest review links are per booking. Calendar, booking form, listing, and find-parking links can be shared with any guest. Messages links also need stay dates, which you pick when you copy the link.

### Can I share a calendar link with dates already selected?

- category: Public Pages
- audience: host
- source: docs/guides/routes/org/property/public-pages.md
- order: 60

Yes. On the Calendar card choose Copy link, select the check-in and check-out dates, then Copy link. The guest opens the calendar with that range selected. You can also copy the calendar without dates.

### Can I control what my listing says on Google?

- category: Public Pages
- audience: host
- source: docs/guides/routes/org/property/settings.md
- order: 68

Yes. On Property Settings open Search preview (above Integrations). Parking keeps the same card under Basic Information. Optional title and description, a live result preview, and a character counter. Leave both blank and we write them from the listing details. Clear a field and save to go back to the generated text.

### What is alt text and do I need it?

- category: Public Pages
- audience: host
- source: docs/guides/routes/org/property/settings.md
- order: 65

Alt text describes a photo for guests who use a screen reader, and search engines read it too. Open Property Settings, Photos and Videos, then the pencil on a photo to write one short line such as "Studio with a balcony facing the pool". It is optional. If you leave it empty, we use the photo caption, then a description built from the listing name, unit type and city.

### Why doesn't my listing show up on Google or in an AI answer?

- category: Public Pages
- audience: host
- source: docs/guides/routes/properties.md
- order: 70

A new listing can take a few weeks to be discovered, and search engines decide the order. To give it the best chance, publish it, keep the name, photos and description filled in, and use the listing's own public link when you share it. Only published listings are offered to search engines. If the listing is still missing after a month, ask support to check the public page.

### How do I block dates for a property?

- category: Pricing & Availability
- audience: host
- source: docs/guides/routes/org/property/pricing.md
- order: 10

Open Pricing, select future available nights, and choose Block. Guests cannot select or submit those nights. You can reopen all or part of the range later.

### Can I change the rate on a booked night?

- category: Pricing & Availability
- audience: host
- source: docs/guides/routes/org/property/pricing.md
- order: 20

No. A booked night shows the guest stay instead of a list price. Open the booking to see its amount and change pricing on the booking if needed.

### Will changing rates update existing bookings?

- category: Pricing & Availability
- audience: host
- source: docs/guides/routes/org/property/pricing.md
- order: 30

No. Bookings with saved pricing keep their amounts. Updated rates apply to future pricing reviews that do not already have saved amounts.

### How do I connect Airbnb or another OTA calendar?

- category: Pricing & Availability
- audience: host
- source: docs/guides/routes/org/property/pricing.md
- order: 40

Open Pricing, then Channel sync. Airbnb is the only provider offered to most hosts today. Each channel syncs both ways. In step 1, Get dates from Airbnb, paste their export link. In step 2, Send dates to Airbnb, copy your Kame link into Airbnb. A channel shows Two-way once Airbnb has read your link.

### Will a booking on one channel block the others?

- category: Pricing & Availability
- audience: host
- source: docs/guides/routes/org/property/pricing.md
- order: 45

Yes. Kame is the hub between your channels. A stay imported from one channel is shared to the other channels' calendars, and never sent back to the channel it came from. Host blocks created inside a channel are not shared, so block dates in Kame when they should stop every channel.

### Why does an imported booking have no guest name?

- category: Pricing & Availability
- audience: host
- source: docs/guides/routes/org/property/pricing.md
- order: 47

Channel calendars share dates only, so Kame cannot see the guest's name, email or phone. The stay is created with a placeholder name like Airbnb guest. Open the stay and use Copy guest form link so the guest fills in their details against the same booking.

### Why does another channel show nights that came from Kame?

- category: Pricing & Availability
- audience: host
- source: docs/guides/routes/org/property/pricing.md
- order: 46

A channel that exports closed dates as well as reservations repeats your Kame nights back. Kame recognises those echoes and never turns them into bookings, but the cleaner fix is to export reserved dates only. In Booking.com that setting is under Sync calendars.

### Can I reopen only part of a blocked range?

- category: Pricing & Availability
- audience: host
- source: docs/guides/routes/org/property/pricing.md
- order: 50

Yes. Select the blocked nights you want to reopen and choose Unblock. The other nights stay blocked.

### Where do I find Activity?

- category: Activity & Audit
- audience: host
- source: docs/guides/routes/org/activity.md
- order: 10

Open Settings, find the Activity section, and choose Manage. The old direct Activity link opens the same view.

### How far back does the activity timeline go?

- category: Activity & Audit
- audience: host
- source: docs/guides/routes/org/activity.md
- order: 20

The default window is the last 90 days. Use the date filter to look at a different range.

### Can I see activity for just one property or parking slot?

- category: Activity & Audit
- audience: host
- source: docs/guides/routes/org/property/activity.md
- order: 30

Yes. The org Activity view includes every listing. Each property and parking slot also has its own Activity section limited to that listing.

### Who can export the activity log?

- category: Activity & Audit
- audience: host
- source: docs/guides/routes/org/activity.md
- order: 40

Owners and org admins can export the filtered view to CSV. Export is included on Starter and above, and on Free the button offers an upgrade. Viewing the log is free on every plan.

### Can I edit or delete an activity entry?

- category: Activity & Audit
- audience: host
- source: docs/guides/routes/org/activity.md
- order: 50

No. Activity is a read-only audit record, which is what makes it useful for checking who changed what.

### Where do I find a parking slot's activity?

- category: Activity & Audit
- audience: host
- source: docs/guides/routes/org/parking/activity.md
- order: 60

Open the parking **Settings**, find the **Activity** section, and choose **Manage**. It shows changes for that slot only, including reservation and payout actions.

### Where do I find announcements?

- category: Announcements
- audience: host
- source: docs/guides/routes/org/announcements.md
- order: 10

Open Announcements from the org sidebar, or More on a phone. A red dot means you still have unread notices.

### What does the red dot on Announcements mean?

- category: Announcements
- audience: host
- source: docs/guides/routes/org/announcements.md
- order: 20

You have at least one unread notice. Open each notice, or use Read all on a group, to clear the unread state.

### What is the difference between Platform and a development name?

- category: Announcements
- audience: host
- source: docs/guides/routes/org/announcements.md
- order: 30

Platform applies to all hosts. A development name applies only to properties and parkings linked to that development.

### Can I mark every announcement read at once?

- category: Announcements
- audience: host
- source: docs/guides/routes/org/announcements.md
- order: 40

Yes. Next to each group title, Platform or a development name, tap Read all when that group has unread notices.

### How does a guest see their bookings?

- category: Guest Portal
- audience: guest
- source: docs/guides/routes/account/trips.md
- order: 10

After signing in, the guest opens Trips in the account area. They need to use the same email they entered on the booking form.

### Which bookings appear under Trips?

- category: Guest Portal
- audience: guest
- source: docs/guides/routes/account/trips.md
- order: 20

Property stays only. Parking marketplace bookings are not listed in the guest Trips area.

### What is Stays in the guest account?

- category: Guest Portal
- audience: guest
- source: docs/guides/routes/account/stays.md
- order: 30

Stays is the guest's inbox for every conversation with hosts, across properties and parking slots, in one list.

### Can a guest change their profile without changing a booking?

- category: Guest Portal
- audience: guest
- source: docs/guides/routes/account/profile.md
- order: 40

Yes. Name, bio, phone, location, and photo are managed by the guest and stay separate from details already submitted on a booking.

### Can a guest save properties for later?

- category: Guest Portal
- audience: guest
- source: docs/guides/routes/account/favorites.md
- order: 50

Yes. Tapping the heart icon saves a property to Favorites. Favorites are private, do not hold dates, and stay with the guest's account across devices.

### How does a guest contact support?

- category: Guest Portal
- audience: guest
- source: docs/guides/routes/account/tickets.md
- order: 60

A guest opens the Contact page, picks a category, and signs in when prompted. The ticket then appears under Tickets in the account area, and replies also arrive by email.

### When does a guest earn a voucher?

- category: Vouchers & Rewards
- audience: guest
- source: docs/guides/routes/account/vouchers.md
- order: 10

After a completed stay, when the guest leaves a review and claims the next-stay reward.

### Where does a guest find their voucher?

- category: Vouchers & Rewards
- audience: guest
- source: docs/guides/routes/account/vouchers.md
- order: 20

In the account area under Vouchers. Ready vouchers link to book the same property again, and used vouchers stay listed for history.

### Can a guest transfer a voucher or stack two vouchers?

- category: Vouchers & Rewards
- audience: guest
- source: docs/guides/routes/account/vouchers.md
- order: 30

No. A voucher stays with the guest who earned it and applies to one future booking at the same property. Vouchers cannot be stacked.

### Does a voucher change the downpayment?

- category: Vouchers & Rewards
- audience: guest
- source: docs/guides/routes/account/vouchers.md
- order: 40

No. The downpayment stays as usual. The voucher reduces the booking rate when the host reviews pricing.

### How do hosts and guests sign in?

- category: Account & Security
- audience: public
- source: docs/guides/routes/auth.md
- order: 10

With a one-time code sent to an email address, or with a Google account. There is no password to create, remember, or reset.

### Is there a password I need to manage?

- category: Account & Security
- audience: public
- source: docs/guides/routes/auth.md
- order: 20

No. Sign-in works through a one-time email code or Google, by design. There is no password field and nothing to reset.

### Can a guest sign in with Facebook?

- category: Account & Security
- audience: public
- source: docs/guides/routes/auth.md
- order: 30

No. Guests sign in with a one-time email code or Google. Facebook is not offered as a sign-in option.

### Why is a guest asked to sign in partway through booking?

- category: Account & Security
- audience: public
- source: docs/guides/routes/auth.md
- order: 40

Guests can browse dates and fill out the form first. They are asked to verify their identity right before the booking is submitted, and they can also sign in from the Sign In link at any time.

### Can I have two host accounts with the same email?

- category: Account & Security
- audience: public
- source: docs/guides/routes/auth.md
- order: 50

No. Each email is one host account, and signing in opens the existing workspace. You cannot create a second organization with the same email.

### Where do I create an account?

- category: Account & Security
- audience: public
- source: docs/guides/routes/auth.md
- order: 55

The sign-in page does it. Enter your email and confirm the code we send, and your account exists. There is no separate sign-up form, so new and returning people use the same page.

### I opened the wrong sign-in page for my role. How do I switch?

- category: Account & Security
- audience: public
- source: docs/guides/routes/auth.md
- order: 56

Use the link under the form. It reads "Sign in as host" on the guest page and "Sign in as guest" on the host page.

### Does the public Support page show the same answers as Help and Support in the dashboard?

- category: Account & Security
- audience: public
- source: docs/guides/routes/legal.md
- order: 60

The public page shows published answers for guests and hosts. Signed-in hosts get the full Help and Support area, with guides, search, and tickets for their listings.

---

### How does a guest cancel a booking?

- category: Bookings
- audience: host
- source: docs/guides/routes/trip.md

Guests cancel from their trip page. They see the policy that applied when they booked, the next refund deadline and the exact refund before they confirm. Refunds are based on what the guest has actually paid, not the full stay value: a guest who paid only the down payment gets a percentage of that down payment back, and the security deposit is collected at check-in, so it is not part of a pre-check-in cancellation; a host cancellation after check-in still returns it. While only the down payment is paid, the guest can cancel right away. Once the balance is paid, or when the policy is unset or was migrated from free text, they send a request you approve or decline. If the guest paid nothing yet, the refund is zero and nothing is owed.

### What is a date change policy?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/settings.md

It is a third choice under Cancellation policy, next to Refund and No refund. The guest gets no money back, but they can move the stay once before a deadline and what they paid carries over to the new dates. You pick the same deadline presets and how far ahead the new dates can start (3, 6 or 12 months). If a deadline is partial, the rest is a change fee. Every change waits for your approval.

### How does a guest change their dates?

- category: Bookings
- audience: host
- source: docs/guides/routes/trip.md

On their trip page they open Change dates, pick new dates, review the money, and send a request. The booking detail shows the request with the money at the old and new dates. Approve it to move the stay, or decline with a message. Approving puts the booking back in Pending review so you can confirm the price and re-send documents for the new dates. The booking list shows a Date change requested badge until it is answered.

### Does a date change refund the guest?

- category: Bookings
- audience: guest
- source: docs/guides/routes/trip.md

No. Under a date change policy, what you already paid moves to your new dates instead of coming back. If the new stay costs less, the difference is not refunded. If it costs more, the balance is due at check-in. If you cancel instead of changing dates, the policy has no refund.

### Can I change my cancellation policy without changing existing bookings?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/settings.md

Yes. The policy is copied onto each booking when the guest books, so a change only applies to new bookings. Existing guests keep the terms they agreed to. There is no save prompt about upcoming bookings.

### How do I send a refund after a cancellation?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/bookings-detail.md

Open the cancelled booking. The Cancellation card shows the refund amount and whether the guest has added payout details. Send the money yourself, then add the receipt link and tap Mark refund sent. The guest gets a confirmation email and the refund is marked done.

### The approved GAF or pet form that came in is wrong. Can I remove it?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/bookings-detail.md

Yes. On the Pending Docs card, open the ... menu on the received Approved GAF or Approved pet form row and choose Reject document. Pick a reason, add a note if it helps, then confirm. The file is removed and the step goes back to awaiting, so the booking cannot move forward until a new copy arrives. Nothing is emailed automatically, so request it again the same way you did before. You can reject a document once every 30 seconds, up to five times an hour.

### The approval email hasn't arrived yet. How do I check?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/bookings-detail.md

On the Pending Docs card, open the ... menu on the Approved GAF or Approved pet form row and tap Recheck. It reloads the booking and updates the status if the reply arrived. The row also updates on its own when the approval comes in, so Recheck is just a manual nudge. If you already have the signed copy, choose Upload file from the same menu.

### Why does the guest see a different cancellation policy than my listing?

- category: Bookings
- audience: host
- source: docs/guides/routes/trip.md

The trip page shows the policy the guest booked with, not your current listing policy. That is intentional: changing your policy should not rewrite an existing guest's terms. The booking detail shows "Policy changed" when the property policy has moved on.

### What happens if a guest cancels after check-in?

- category: Bookings
- audience: guest
- source: docs/guides/routes/trip.md

Guests cannot self-cancel after check-in. The host handles early departures and any goodwill refund from the booking. Host-initiated cancellations still work at any live stage and always refund what the guest paid.

### Can I cancel an Airbnb booking from Kame Space?

- category: Bookings
- audience: guest
- source: docs/guides/routes/trip.md

No. Calendar-synced Airbnb and other channel bookings are handled on the channel where they were made. The trip page says so and does not offer a cancel button.

### What happens if I cancel a parking booking after the guest paid?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/bookings.md

The guest is emailed, the booking is cancelled, and the payment moves to refund review. Your payout for that booking is blocked until a super admin records the refund. Add a short reason so the guest and our team understand why.

### Should I archive or delete a parking slot?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/settings.md

Archive when you want to stop taking new bookings but keep the history. Delete is only offered for a slot with no bookings. Deleting also removes its manual finance entries, so archive is the safer choice once you have used the slot.

### Why does a guest pay more than my nightly rate?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/pricing.md

Guests see your nightly rate and pay it plus a small service fee at checkout. The service fee is added on top and never comes out of your payout. We take the platform fee from your rate and the rest is yours. You can set any rate from ₱100 per night up, with no maximum.

### How much does Kame Space take from a parking booking?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/pricing.md

A fixed percentage of your nightly rate. Pricing shows the exact split: the rate guests see, the platform fee, and what you receive. At 10% on a ₱300 rate, the fee is ₱30 and you receive ₱270 per night.

### How do I get a lower fee on a parking booking?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/pricing.md

Share your direct booking link from Pricing. Bookings through that link use a lower platform fee because you brought the guest in. The card shows the per-night difference using your current rate. Guests still sign in before booking.

### When do I get paid for a parking booking?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/finance.md

Payouts are sent manually by the Kame Space team after the guest's payment is confirmed. You are paid your rate minus the platform fee. Parking Finance shows each booking's rate, fee, net and payout status.

### Can I record a parking booking the guest already paid in cash?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/bookings.md

Yes. In New booking, tick **Paid outside Kame Space**. The booking confirms without a payment link and no platform fee is taken. The guest still gets the confirmation and the PMO endorsement.

### Where do I see my parking marketplace payments?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/finance.md

Parking Finance shows a read-only **Marketplace payouts** section with the guest price, gross, fee, net and payout status. Payouts are sent manually by the Kame Space team.

### Why does the guest ID check ask for a phone camera?

- category: Bookings
- audience: host
- source: docs/guides/routes/verify.md
- order: 910

An ID is required for adult guests, but the guest chooses how to send it. Verifying with the camera takes about a minute and is harder to fake than an upload. Uploading an existing photo works just as well and is shown next to it, not hidden behind it.

### What do the ID badges mean on a booking?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/bookings-detail.md
- order: 911

Verified means the document was proven genuine and matched to the guest. Partially verified means it was readable and the person was checked on the device. Needs review means it was captured but not confirmed, so you should look at it. Not accepted means it failed a hard check.

### Do you still send the ID with the GAF request?

- category: Bookings
- audience: host
- source: docs/guides/routes/form.md
- order: 912

Yes. The captured photo is copied into the same place an uploaded ID used to go, so the building receives it the same way.

### How long do you keep ID photos?

- category: Bookings
- audience: host
- source: docs/guides/routes/verify.md
- order: 913

Seven days by default. After that only the result and the guest's name stay with the booking. A guest can delete their verification from their profile at any time.

### Why do I still see the old KameSpace icon?

- category: Getting Started
- audience: public
- source: docs/guides/routes/app.md

Browsers, home-screen shortcuts and messaging apps can keep older icons or link previews for a while. Reopen the website to load the latest version. If an iPhone home-screen shortcut still has the old icon, you may need to remove that shortcut and add it again. Your account and bookings are unchanged.

### Will I be notified if a guest cancels their parking request?

- category: Parking
- audience: host
- source: docs/guides/routes/org/parking/bookings.md

Yes. You get an in-app notification when a guest cancels while the request is still searching or after you accepted but before payment. You also get one when a guest's payment window expires.

### Where can I read the Terms and Privacy Policy?

- category: Account & Security
- audience: public
- source: docs/guides/routes/legal.md

They are linked in the site footer, the More menu on phone, and your account menu. When you sign in, book, pay, or share documents, a short line near the button links to the part that applies. Tapping it opens the policy without leaving the page, so nothing you typed is lost.

### How do I get a copy of my data or ask to delete it?

- category: Account & Security
- audience: public
- source: docs/guides/routes/account/profile.md

Open Help or Tickets from your account and ask for a copy of your data, or ask us to delete your account. We review deletion requests and aim to finish within 15 days. Bookings stay as financial records with your personal fields removed, because the law requires us to keep them.

### What does the cookie banner do, and can I change my choice later?

- category: Account & Security
- audience: public
- source: docs/guides/routes/legal.md

On your first visit you can choose Allow analytics or Essential only. Analytics cookies never load until you choose Allow analytics, and required cookies like sign-in and form protection work either way. Open the Cookie Policy page and use the Cookie settings card to switch at any time.

### Is my plan renewed automatically, and do I get money back when I downgrade?

- category: Plans & Billing
- audience: host
- source: docs/guides/routes/org/plans.md

Plans are not charged automatically. Each month you get a payment link through PayMongo. Upgrading credits the unused time on your current plan. Downgrading applies right away, and unused time is never refunded in cash.

### Are chat replies from the host or from AI?

- category: Guest Portal
- audience: guest
- source: docs/guides/routes/legal.md

Some hosts use an AI assistant to answer common questions quickly. Ask for the host in the chat if you need a person. How we handle messages is explained in the Privacy Policy.

### Where do I set the Wi-Fi password and door code my guest sees?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/settings.md

Property Settings, then **Guest experience** → **Manage**. Fill in the Wi-Fi name and password, the door or lock code, a parking tip, and a contact. Unit and floor come from Basic Info when that is already set. Guests see these on their trip page and in the stay guide.

The password and door code stay hidden until a set time before check-in. That is **Reveal codes before check-in**, 24 hours by default. Before then the guest sees "Available" with the date and time, so you can fill them in early without handing out the code.

### Why does my guest not see the door code yet?

- category: Guest Communication
- audience: host
- source: docs/guides/routes/trip.md

The code is withheld until the reveal time, which is check-in minus the hours you set in Guest experience. This is deliberate: it stops a code reaching a guest who then cancels. To change when it appears, lower **Reveal codes before check-in**.

### Can I give one guest a different door code?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/bookings-detail.md

Yes. Open the booking, and on the Overview tab use **Door code for this stay** in the Guest view card. It applies to that stay only. Clear it to go back to the property code. The reveal timing does not change.

### Where does the guest send their balance receipt now?

- category: Bookings
- audience: host
- source: docs/guides/routes/trip.md

From their trip page, under Payment, with **Send receipt**. It lands on the booking where you already look, and you get a notification. The booking status does not change on its own, so you still confirm the payment yourself.

### What does the Guest view card on a booking show?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/bookings-detail.md

It shows what your guest sees right now: their status in the same words they use, the one thing they are waiting on, and anything still open such as a missing balance receipt or pending documents. It reads from the booking itself, so it cannot disagree with their trip page.

### Why does Guest experience ask me to Manage?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/settings.md

Manage opens the arrival essentials editor (Wi-Fi, door code, contacts). Check-in and check-out steps are edited under Templates. Quiet hours are under House rules. Payment methods stay on the Payment card.

### Can a custom template show up for guests?

- category: Guest Communication
- audience: host
- source: docs/guides/routes/org/property/templates.md

Yes. In Templates, open the custom template and turn on **Show to guests**, then pick when it appears: before the stay, on arrival, during the stay, at check-out, after the stay, or at every stage. It shows as a collapsible section on the trip page and as a chapter in the stay guide.

### Why did the stay guide link not work on the day I sent it?

- category: Guest Communication
- audience: host
- source: docs/guides/routes/stay-guide.md

It now does. The link used to open only from check-in day, even though the email went out earlier. It opens as soon as it is sent and stays available until the day after check-out. The door code and Wi-Fi password keep their own reveal time, so an early link is safe.

### Does the guest get a reminder before arrival?

- category: Guest Communication
- audience: host
- source: docs/architecture/guest-emails.md

Yes, two days before check-in, with the balance, the check-in time and a link to their trip. It follows your **Ready for check-in** email toggle, so turning that off stops both.

### Why does the acknowledgement email no longer mention the GAF?

- category: Guest Communication
- audience: host
- source: docs/guides/routes/org/property/templates.md

Because it now follows what your property actually requires. If you do not require a GAF, the email no longer mentions it or the building administration. A pet requirement is named instead. If you do require documents, the steps name them.

### What happens to a booking request I never answer?

- category: Bookings
- audience: host
- source: docs/architecture/guest-emails.md

It does not hold the dates forever. Five days after it arrives you get one email warning that it expires in two days. If it is still pending after seven days, and nothing has been paid, it cancels itself: the dates go back on your calendar and the guest is told. If the guest has paid anything, it never expires on its own, so you can still accept it late.

### Why did a request disappear from my pending list?

- category: Bookings
- audience: host
- source: docs/architecture/guest-emails.md

It expired. A request you did not answer within seven days, with nothing paid, cancels itself and frees the dates. You get a warning email two days before that happens. Requests the guest has paid towards are never expired automatically.

### My request expired. Can I still book those dates?

- category: Guest Portal
- audience: guest
- source: docs/guides/routes/trip.md

Yes. The host did not reply in time, so the dates were released and nothing was charged. Open your trip and choose Request these dates again to send the same dates back to the host.

### How do I know my guest has seen their trip?

- category: Guest Communication
- audience: host
- source: docs/guides/routes/org/property/notifications.md

The first time a guest opens their trip page you get one notification, "Maria opened their trip", and a row in the bell. It never repeats, so a refresh or a second device does not add another. If you never see it, the guest has not opened the trip page yet; the dates and directions are waiting there for them.

### How do I get booking alerts on my phone?

- category: Guest Portal
- audience: guest
- source: docs/guides/routes/account/profile.md

Sign in, open your profile, and turn on Booking alerts. On an iPhone or iPad, add the site to your home screen first, then turn it on, because Safari only allows alerts for installed apps. You get an alert when your host confirms your booking and when your check-in is ready; everything else still arrives by email.

### What are the topics under Trending today?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md

They are what people in the Philippines are reading and searching about today, this week and this month. Each topic comes with three ready-made angles, so you can start from something people already care about instead of a blank page.

### Where do the trending topics come from?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md

Public lists: Google Trends for the Philippines, Wikipedia pages people are reading, the Apple Music Philippines chart, and the Netflix Philippines top 10. Every topic shows where it came from. TikTok, Facebook, Instagram and X do not offer a free public list, so something viral usually shows up here a day or so later.

### Can I use a celebrity photo or a show logo in my post?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md

No. You can mention what people are watching, but do not use a real person's photo or likeness, a show or network logo, or wording that sounds like a partnership or an endorsement. The app blocks that wording for you.

### Why does the rail say Seasonal ideas instead of Trending today?

- category: Marketing Studio
- audience: host
- source: docs/guides/routes/org/property/marketing.md

It means there is no fresh list right now, so you are seeing Philippine seasonal ideas instead, such as long weekends and the Christmas season. The list rebuilds every morning.

### How do I search for a stay or parking on my phone?

- category: Getting Started
- audience: public
- source: docs/guides/routes/search.md

Tap Start your search at the top of the page. Pick All, Properties, Developments or Parkings, then choose where, your dates and who is coming, and tap Search. Parking skips the guest step. You can tap any step again to change it, and the back button closes the search without leaving the page.

### Why do my search results only show one kind of listing?

- category: Getting Started
- audience: public
- source: docs/guides/routes/search.md

On a phone, the tab you pick at the top of the search (for example Parkings) limits the results to that kind of listing. Tap All on the results page to see properties, developments and parkings together.

### Where do my recent searches come from?

- category: Getting Started
- audience: public
- source: docs/guides/routes/search.md

Your last few searches are kept on this phone or browser only, so you can repeat one with a tap. They are not saved to your account and do not show on other devices. Searches with dates that have already started drop off on their own, and a private window keeps none.

### Can I search with flexible dates?

- category: Getting Started
- audience: public
- source: docs/guides/routes/search.md

Yes. After you pick your check-in and check-out, choose ± 1 day, ± 2 days, ± 3 days or ± 7 days under the calendar. Results then include places that are free for the same number of nights starting up to that many days earlier or later, never in the past. Open a listing to see exactly which dates are free before you book.

### How do I see listings on a map on my phone?

- category: Getting Started
- audience: public
- source: docs/guides/routes/search.md

Tap Map at the bottom of the list on search results, Properties or Developments. The map fills the screen and you can move or zoom it to update the results. To go back to the list, drag the bar at the bottom up or tap it.

### I can't get into my stay. What do I do?

- category: Guest Portal
- audience: guest
- source: docs/guides/routes/trip.md

Open your trip and choose **Get help now**. It appears from the day before check-in through check-out. Pick **I can't get in**, add a short note and send. Your host is notified and our support team is alerted. Use it for arrival problems, not general questions.

### What happens if a host cancels my booking?

- category: Guest Portal
- audience: guest
- source: docs/guides/routes/trip.md

You get an email and your trip shows Cancelled. A host cancellation refunds everything you paid for the stay, including before check-in. Your notification settings do not block this email. If you also paid for parking, the parking booking is cancelled and its refund is reviewed with the stay refund.

### Can I cancel a booking on a guest's behalf as the host?

- category: Bookings
- audience: host
- source: docs/guides/routes/org/property/bookings-detail.md

Yes, from the booking's **Cancel booking** action. Choose a host reason and confirm. Before check-in the guest is refunded in full and always emailed. If the guest asked to cancel, approve their request instead so the record says so. Cancelling inside 24 hours shows a warning and is reviewed by support.

### When can I mark a parking payout as sent?

- category: Parking
- audience: host
- source: docs/guides/routes/admin/parking-payouts.md

A payout becomes eligible 24 hours after the parking start. Until then the payout shows **Payout held** and support can only disburse early with a written reason. Once eligible, **Mark disbursed** records the reference once; a second click cannot overwrite it.

### I searched Help & Support and nothing matched. What now?

- category: Property Settings
- audience: host
- source: docs/guides/routes/org/property/help-support.md
- order: 90

Choose **New ticket** under the empty result, or open Tickets and tap New. Ask AI can answer questions about your own bookings and property data, and a ticket reaches our team when you need a person.
