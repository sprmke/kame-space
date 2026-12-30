---
title: 'Org Decisions — operator guide'
status: active
tags: [guides, routes, org]
updated: 2026-12-30
---

# Org Decisions — operator guide

Route: `/org/:orgSlug/decisions`

> **Status:** Documented

## Progress overview

| Section         | E2E save | Validation | Docs       | Notes                                       |
| --------------- | -------- | ---------- | ---------- | ------------------------------------------- |
| Tabs            | —        | —          | Documented | To review, Done, Declined (`?tab=`)         |
| Property filter | —        | —          | Documented | Shown with 2+ properties (`?property=<id>`) |
| Card actions    | ✅       | ✅         | Documented | Same as the property page                   |

---

## Overview

One list of AI-prepared decisions across every property the member can see maintenance for. Each
card names its property. Cards, tabs, sheets and rules are the same as the
[property Decisions page](property/decisions.md).

**Property filter:** a select next to the title on desktop and above the tabs on phone. The server
filters the list, so a property's cards show even when the organization has a long queue, and it only
returns properties the member can open.

**Permissions per card:** each card shows only the actions the member has on that card's own
property. A member who can approve at one property but only view another sees the second card
without buttons. The server checks the same permission again on every action.

---

## Host-facing knowledge

This page collects the AI's prepared work from all your properties in one place, so you can clear
the queue without switching properties.

**Common host questions**

- Q: Why do I only see some properties here?
  A: The list shows properties where your role can see maintenance. Ask an owner or admin to change your role if a property is missing.
- Q: Can I filter to one property?
  A: Yes. Use the property picker next to the title (above the tabs on phone).
- Q: Is approving here the same as approving on the property page?
  A: Yes. It creates the same maintenance item and sends the same guest update.

---

## Permissions

| Capability    | Required permission                                                      |
| ------------- | ------------------------------------------------------------------------ |
| Open the page | `org.dashboard:view`; each card needs `maintenance:view` on its property |
| Card actions  | Same as [property Decisions](property/decisions.md#permissions)          |

---

## Implementation map

| Concern          | Path                                                          |
| ---------------- | ------------------------------------------------------------- |
| Page             | `ui/src/features/dashboard/agents/pages/OrgDecisionsPage.tsx` |
| List, card       | `DecisionsPanel.tsx`, `DecisionCard.tsx`                      |
| Loading skeleton | `OrgDecisionsRouteSkeleton` (`RouteSkeletons.tsx`)            |
| API              | `agent-suggestions?org_slug=&property_id=&cursor=`            |

---

## Testing

| Layer | Path / spec                                                  | Manual |
| ----- | ------------------------------------------------------------ | ------ |
| E2E   | `ui/e2e/features/dashboard/agents/decisions.spec.ts` (`@ci`) | —      |

---

## Related docs

- [Property Decisions](property/decisions.md)
- [Route index](../README.md)
