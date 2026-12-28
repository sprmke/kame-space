"""Run: python3 -m unittest discover -b .github/scripts"""

import os
import unittest
from unittest import mock

with mock.patch.dict(
    os.environ, {"GITHUB_REPOSITORY": "sprmke/kame-space", "GITHUB_TOKEN": "test-token"}
):
    import incident_intake as intake

UID = "dpl_Fq1eKzMB4pprEjfTeXDW6Gn5bAso"
ISSUES = "/repos/sprmke/kame-space/issues"

KAME_OPS_POLLER_BODY = """<!-- incident-fp: vercel:{uid} -->
<!-- incident-source: {source} -->
## What happened
Production deploy failed: kame-space

## Where
- Run or deploy: https://vercel.com/{uid}
- Source: {source}
- Workflow: `vercel`
- Branch: `unknown`
- Commit: `2c09661cd8f7`
- First seen: 2026-12-28T00:02:30Z
- Times filed by the intake: {count} (not an event count)

## First error (scrubbed)
```text
Command "bun run build" exited with 1
```
"""


def incident(number, body, state="open"):
    labels = [{"name": "incident"}, {"name": "priority:p0"}]
    return {"number": number, "state": state, "body": body, "labels": labels}


def poller_incident(uid=UID, source="deploy", count=1, number=4):
    return incident(number, KAME_OPS_POLLER_BODY.format(uid=uid, source=source, count=count))


class SameDeploymentTest(unittest.TestCase):
    def fail_deploy(self, open_issues=(), closed_issues=(), rereads=()):
        """The GitHub writes for one failed deployment of UID. `rereads` are successive reads of a single issue."""
        issues = {f"{ISSUES}/{i['number']}": i for i in (*open_issues, *closed_issues)}
        rereads = list(rereads)

        def api(method, path, *args, **kwargs):
            if path.startswith(f"{ISSUES}?labels=incident&state=open"):
                return 200, {}, list(open_issues)
            if path.startswith("/search/issues"):
                return 200, {}, {"items": list(closed_issues)}
            if path in issues:
                return 200, {}, rereads.pop(0) if rereads else issues[path]
            return 200, {}, []

        with mock.patch.object(intake, "api", side_effect=api), mock.patch.object(
            intake, "write", return_value=(201, {}, {"number": 9})
        ) as write, mock.patch.object(intake, "ensure_labels"):
            intake.deployment_failure(
                {
                    "id": 25972330433,
                    "state": "failure",
                    "created_at": "2026-12-27T23:24:54Z",
                    "target_url": "https://kame-space-4xu5rm1ls-kame-works.vercel.app",
                    "description": "Deployment has failed \u2014 run this Vercel CLI command: "
                    f"npx vercel inspect {UID} --logs",
                },
                {"environment": "production", "ref": "main", "sha": "2c09661cd8f7" + "0" * 28},
            )
        return [call.args for call in write.call_args_list]

    def filed(self, writes):
        return [data["body"] for method, path, data in writes if (method, path) == ("POST", ISSUES)]

    def updates(self, writes, number):
        """The occurrence comments and the new bodies written to one issue."""
        path = f"{ISSUES}/{number}"
        comments = [d["body"] for m, p, d in writes if (m, p) == ("POST", f"{path}/comments")]
        bodies = [d["body"] for m, p, d in writes if (m, p) == ("PATCH", path) and "body" in d]
        return comments, bodies

    def test_a_deployment_the_poller_already_filed_updates_that_incident(self):
        writes = self.fail_deploy([poller_incident()])
        self.assertEqual(self.filed(writes), [])
        [comment], [body] = self.updates(writes, 4)
        self.assertIn("Occurrence 2:", comment)
        self.assertIn("- Times filed by the intake: 2 (not an event count)", body)
        self.assertEqual(
            body.count("<!-- incident-last-failure: 2026-12-27T23:24:54Z|25972330433 -->"), 1
        )

    def test_a_newer_count_from_a_concurrent_repeat_is_not_lowered(self):
        writes = self.fail_deploy(
            [poller_incident()], rereads=[poller_incident(), poller_incident(count=5)]
        )
        _, [body] = self.updates(writes, 4)
        self.assertIn("- Times filed by the intake: 5 (not an event count)", body)

    def test_another_deployment_or_source_still_opens_its_own_incident(self):
        others = {
            "another deployment": poller_incident("dpl_other"),
            "a longer id": poller_incident(UID + "X"),
            "a prefix of the id": poller_incident(UID[:-1]),
            "another source": poller_incident(source="sentry"),
            "a CI log that quotes a deploy incident": incident(
                4, poller_incident(source="ci")["body"] + poller_incident()["body"]
            ),
            "an incident without markers that quotes one": incident(
                4, "Seen again:\n" + poller_incident()["body"]
            ),
        }
        for name, other in others.items():
            with self.subTest(name):
                writes = self.fail_deploy([other])
                self.assertEqual(len(self.filed(writes)), 1)
                self.assertEqual(self.updates(writes, 4), ([], []))

    def test_a_fingerprint_match_wins_over_a_deployment_match(self):
        [own_body] = self.filed(self.fail_deploy())
        writes = self.fail_deploy([poller_incident(), incident(5, own_body)])
        self.assertEqual(self.filed(writes), [])
        self.assertEqual(self.updates(writes, 4), ([], []))
        [comment], [body] = self.updates(writes, 5)
        self.assertIn("Occurrence 2:", comment)
        self.assertIn("- Occurrences: 2\n", body)

    def test_a_closed_incident_with_the_same_fingerprint_is_reopened(self):
        [own_body] = self.filed(self.fail_deploy())
        writes = self.fail_deploy(closed_issues=[incident(5, own_body, state="closed")])
        self.assertEqual(self.filed(writes), [])
        self.assertIn(("PATCH", f"{ISSUES}/5", {"state": "open"}), writes)
