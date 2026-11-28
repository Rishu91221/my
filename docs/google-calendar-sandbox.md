# Google Calendar sandbox checklist

The meeting calendar sync was written against Google Calendar's documented responses and tested offline with
`apps/api/test/google-calendar.contract.test.cjs`. It has not been run against a live calendar. Run every item
below against a sandbox calendar before the feature is released. Record the date, the tester and the result.

## Setup
- A Workspace calendar owned by a test user, shared with the service account (`GOOGLE_SERVICE_ACCOUNT_EMAIL`)
  with "Make changes to events" permission. The sync also needs "See all event details" so conflicts can be read.
- `GOOGLE_CALENDAR_IMPERSONATE` set to the test user if domain-wide delegation is used.

## Checks
1. **Create with a chosen id.** Create a meeting with a calendar. The event id in the database must equal the
   id on the Google event. The id must be 26 characters from 0 to 9 and a to v.
2. **Repeat create (409).** Run the same sync again by calling `POST /v1/admin/meetings/:id/calendar` on a meeting
   whose state was reset to pending. Expect one event, not two. Confirm Google answers 409 on the raw POST and that
   the code then updates the existing event.
3. **Missing event (404 or 410).** Delete the event in Google Calendar by hand, then sync the meeting. Expect a new
   event with the same id.
4. **Busy window.** Create a meeting over an existing event. Expect a 400 "busy" error, a `failed` state and no
   new event. Then edit the meeting to a free window and expect `synced`.
5. **Edit an existing event.** Change the time of a synced meeting. Expect the same event id, the new times and
   no duplicate. An overlap with the meeting's own old time must not count as busy.
6. **All-day event.** Create an all-day event on the calendar. A timed meeting that day must be refused as busy.
7. **Cancelled event.** Cancel an event. A meeting over the same time must be accepted.
8. **Invitations.** With `sendInvites` on, attendees receive invitations. With it off, they do not.
9. **Paging.** Create more than 250 events in one window and confirm the conflict check still sees them.
10. **Sweeper.** Set a meeting to pending with no attempt time and wait for the worker (`WORKER_ENABLED=true`).
    Expect it to sync, and expect a meeting that failed five times to be left alone.

## Record
| Check | Date | Tester | Result | Notes |
|---|---|---|---|---|
| 1 Create with chosen id | | | | |
| 2 Repeat create (409) | | | | |
| 3 Missing event | | | | |
| 4 Busy window | | | | |
| 5 Edit existing event | | | | |
| 6 All-day event | | | | |
| 7 Cancelled event | | | | |
| 8 Invitations | | | | |
| 9 Paging | | | | |
| 10 Sweeper | | | | |

Any failure stops the release. Fix the code and rerun the whole list, not only the failed item.
