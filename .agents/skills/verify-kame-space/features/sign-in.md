# Sign-in

Hosts sign in at `/for-hosts/login` and guests at `/for-guests/login`. Both pages offer email (one-time code) and
Google. On a Vite dev server they also show a local test-account button that signs in a seeded user with a password,
which is how agents sign in.

## Sub-features

- Host login: `/for-hosts/login`, button "Use local owner account" (`seed-owner@example.com`).
- Guest login: `/for-guests/login`, button "Use local guest account" (`guest.demo@example.com`).
- Email one-time code: "Email" field, then "Continue" (code arrives in the local mail catcher; not driven by
  `control.mjs` yet).
- Google sign-in: "Continue with Google" (not available locally to agents).
- Protected routes send a signed-out visitor to a login prompt (the guest booking form shows a "Log in or sign up"
  dialog).

## How to get to it (user POV)

Open `/for-hosts` and choose sign in, or open a dashboard link while signed out. Guests reach `/for-guests/login`
from the account menu or the booking form's sign-in dialog.

## Driving it with control.mjs

Preconditions: `up` and `doctor` all `ok`.

| Action                        | Command                                                    | Proof                                                                                        |
| ----------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Sign in as the seeded owner   | `node $C login owner`                                      | `ok: true`, `as: "seed-owner@example.com"`, `url` under `/org/kame-homes/property/kame-home` |
| See who is signed in          | `node $C snapshot`                                         | the sidebar account button name ends in "Account menu seed-owner" (desktop)                  |
| Sign in as the seeded guest   | `node $C login guest`                                      | `ok: true`, `as: "guest.demo@example.com"`, `url` leaves `/for-guests/login`                 |
| Signed-out prompt on the form | `node $C open /properties/kame-home/form` before any login | `snapshot` shows dialog "Log in or sign up" with textbox "Email"                             |
| Login page renders            | `node $C open /for-hosts/login`, then `screenshot`         | title `Kame Space - Sign In`, button "Use local owner account" in `snapshot`                 |

## Gotchas

- The test-account buttons render only on a Vite dev server (`import.meta.env.DEV`). On a production build
  `login` fails with a hint; that is expected.
- `login` clears the previous Supabase session in the browser first, so switching users is one command.
- `Invalid login credentials` or `seed-owner-signs-in` failing in `doctor` means the seed is missing: `bun run
seed:local`.
- Team users (`manager.demo@`, `operations.demo@`, `viewer.demo@`, `parking.demo@`) have no test-account button;
  signing in as them needs the email code path, which `control.mjs` does not drive yet.
