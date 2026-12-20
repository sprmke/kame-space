# C1-VERIFY launch QA: independent live repro of a cross-tenant booking read

Source: `origin/develop` at `61fe96d17`. Lane L (local full stack, two synthetic tenants). Run on 2026-12-20, 6:20
to 6:40 PM Manila. Blind second opinion: the earlier C1 notes were not read before the conclusion was reached. No
code was changed and nothing touched production.

**Conclusion: confirmed live and reproducible. P0 cross-tenant read (`QA-SEC-101`).** A signed-in host of one org
read the full booking record of another org's booking, with every guest contact field and every document
reference field present. Every legitimate scope for the other org denied the same caller, so nothing else in the
request flow (RLS, a second guard, the UI) stops it in practice. The exposure is wider than the claim as briefed:
it covers every property booking on the platform, not only one booking type. The original C1 result was a mocked
handler test; this is the first live two-tenant reproduction.

## Redaction

The repo is public and the bug is unfixed, so the affected function, request shape, mechanism and file:line trace
are withheld here, per campaign section 7 "Security handling". Full detail (requests, statuses, access-check trace
with file:line, attacker preconditions, fix shape) is in the private evidence folder
`kame-ops/state/evidence/launch-qa/c1-verify/PRIVATE-c1-verify-QA-SEC-101.md`, for the private advisory.
Decision: redact unfixed security detail on the public branch (agent default, same as C1).

## Setup

- Tenant A: the local seed org and its property, plus one synthetic `[QA-C1VERIFY]` booking on that property.
- Tenant B: a fresh `[QA-C1VERIFY]-org-b` org with one listing, owned by a new test user with no membership, role
  or ownership in tenant A (0 rows in each member table, checked).
- Served code was byte-identical to `origin/develop` for the handler and the shared access module.

## Evidence

All calls made as tenant B's owner unless noted. Only HTTP status and field presence were recorded; no values.

| Probe                                                         | HTTP | Result                       |
| ------------------------------------------------------------- | ---- | ---------------------------- |
| Synthetic tenant A booking, full-row format                   | 200  | full record, 181 fields      |
| Existing seed booking on tenant A's property, full-row format | 200  | full record, 181 fields      |
| Synthetic tenant A booking, summary format                    | 200  | guest name, status and dates |
| Control: booking already claimed by tenant A's listing        | 404  | not found                    |
| Control: the same booking through tenant A's property scope   | 403  | access restricted            |
| Control: the same booking through tenant B's org scope        | 404  | not found in organization    |
| Control: the same booking through tenant A's listing scope    | 403  | access restricted            |
| Control: the first probe with no session token                | 401  | missing authorization        |
| Control: a booking id that does not exist                     | 404  | not found                    |

Field presence on both 200 full-row responses (non-empty value returned):

| Field               | Present                      | Field                 | Present |
| ------------------- | ---------------------------- | --------------------- | ------- |
| primary guest name  | yes                          | valid ID document ref | yes     |
| guest email         | yes                          | payment receipt ref   | yes     |
| guest phone         | yes                          | nationality           | yes     |
| guest address       | yes                          | unit owner            | yes     |
| guest Facebook name | yes                          | owner contact number  | yes     |
| car plate           | no (empty on both test rows) |                       |         |

The synthetic booking's returned name and email matched the planted `[QA-C1VERIFY]` values (boolean check), so the
200 is the victim's record, not the caller's own data.

## Access check, in plain terms

The shared access check on this path is given only the listing id from the request. It proves the caller manages
that listing and never looks at the booking. The handler then accepts the booking unless it is already tied to a
different listing, and property bookings never are. It also skips the permission-based redaction that the
property path applies. The org and property paths of the same handler do check booking ownership.

## Likelihood

- Any signed-in user can create an org and a listing (code read; self-serve path not run live: UNVERIFIED).
- The attacker needs the victim booking's id. Ids are random UUIDs. The public availability calendar does not leak
  them (positive control: 35 live ranges, 0 with an id). Other leak routes, such as former team members or shared
  links, were not measured: UNVERIFIED.
- Document files: the signing function for private documents is scoped separately and re-checks the booking, so it
  does not extend the leak (code read, not run). Whether stored document references are fetchable without signing
  was not tested, because seed rows hold placeholders: UNVERIFIED.

Score: security 3, money_data 2, blast_radius 3, likelihood 1, irreversibility 3. P0 (security scores 3).

## Cleanup

All `[QA-C1VERIFY]` objects were deleted after the run: the synthetic booking, tenant B's listing, tenant B's org
and its owner's auth user. Checked afterwards: 0 rows for each by name and id, the auth user lookup returns 404,
and the seed org is still present (positive control). No activity log or notification rows had been written for
the test objects (0 rows each). Local scratch files removed.

## Not done

- No fix, no PR, no issue (security P0 stays private per campaign rule 6).
- Production not touched. Self-serve signup to listing creation not run live.
