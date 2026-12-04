# Email templates

The emails Supabase sends for the Calibration LIMS, in the lab's style (navy header, one clear button, plain-English next steps).
Supabase keeps these in its Auth settings, not in the database, so they're **pasted in by hand** in the dashboard.

## How to install them (about 5 minutes)

Supabase dashboard → project `brilliant-indus-lims` → **Authentication → Emails → Templates**. For each row below:

1. Click the template name.
2. Paste the **Subject**.
3. Switch the body to **Source** (`<>`), select everything, delete it, and paste the whole contents of the file.
4. **Save**.

| Supabase template | Subject | File | Used by the app? |
|---|---|---|---|
| Confirm signup | `Confirm your email for the Brilliant Industries LIMS` | `confirm-signup.html` | **Yes:** every new staff account gets this |
| Reset password | `Reset your Brilliant Industries LIMS password` | `reset-password.html` | No (admins reset passwords on the Staff page) |
| Magic link | `Your Brilliant Industries LIMS sign-in link` | `magic-link.html` | No (the lab signs in with passwords) |
| Invite user | `You're invited to the Brilliant Industries LIMS` | `invite-user.html` | No (admins create accounts directly) |
| Change email address | `Confirm your new email for the Brilliant Industries LIMS` | `change-email.html` | No |
| Reauthentication | `Your Brilliant Industries LIMS verification code` | `reauthentication.html` | No |

The unused ones are styled anyway, so anything Supabase ever sends looks like it came from the lab and tells people to contact their admin if they didn't expect it.

## What's inside

The files use Supabase's placeholders, which it fills in when sending:

| Placeholder | Becomes |
|---|---|
| `{{ .ConfirmationURL }}` | the link the button opens |
| `{{ .Email }}` | the person's email address |
| `{{ .NewEmail }}` | the new address (change-email only) |
| `{{ .Token }}` | a 6-digit code (magic link / reauthentication) |
| `{{ .Data.full_name }}` | the name the admin typed when adding the person (left out if empty) |

## Before these emails reach staff

Custom SMTP (your own sender, e.g. Gmail with an app password) must be set up in **Authentication → Emails → SMTP Settings**. Without it, Supabase only delivers to members of the Supabase team, and only a few emails an hour. See the main [DB-units README](../README.md#dashboard-settings-supabase--authentication).

## Changing them

Edit the file here first, then paste it into the dashboard again, so the repo always matches what's live.
