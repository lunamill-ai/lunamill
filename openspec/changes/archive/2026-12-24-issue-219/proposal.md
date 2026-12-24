# Proposal

From [lunamill-ai/lunamill#219](https://github.com/lunamill-ai/lunamill/issues/219), whose "Proposed docs" holds the approved transcripts and docs page.

## What and why

When the owner corrects a session, nothing keeps what was wrong. The next
session makes the same mistake, and nobody can say how often.

This is the first part of #78, built and tried by itself before the rest:

- A session leaves a short note on the ticket when it is corrected, in its
  own words.
- At the third note about the same problem in one session, it stops, says
  what keeps going wrong, and does it differently. It doesn't stop while
  something is broken.

It comes first because the rest of #78 depends on sessions writing these
notes, and noticing that two are about the same problem. A replay on 22 past
sessions could not show that they will. It judged 9 of 16 of these stops
useful.

## Done when

- A correction on a ticket, or on a pull request with no ticket, is noted
  there. One made before there is either is kept, and added to the next one.
- The third about the same problem stops the session, once for each problem.
- Anyone can list a ticket's notes in the terminal.
- The docs say what a note is, and that a session can miss one.
- The docs may hold 50,000 words in all, and 1,200 on a page.

## Not part of this

`/lunamill-retro`, proposed fixes, the reminder in `lunamill status`, and
reports to Lunamill stay in #78. There is no setting to turn the notes off,
which was decided there.

## Decisions

- **Is it built with the rest of #78?** No. It comes first, and #78 waits for two weeks of using it here.
- **Must a session report before it can finish?** No. It can be made to answer, but not to answer truthfully.
- **What does it stop on?** The third note about the same problem in one session. On 22 past sessions, that stopped 16 times, and 9 were useful.
- **Can the notes be turned off?** No, until someone asks. In a public repository they are public.
- **Does the stop happen in the cloud?** No. A run there gets a person's whole review at once and nobody watches it work, so it only writes notes.
- **Which ticket gets a note with no number?** The one the session works on, then the one its branch's pull request builds, then that pull request itself. Before any of them, the session keeps it.
- **Do the docs get a new limit?** The total goes from 41,000 words to 50,000, and a page may have 1,200 outside code blocks and tables. Every page passes today.
- **Does the website change?** Only when it takes this release: its docs build fails until its menu lists `workflow/corrections.md`, after `workflow/review.md`, as with every new page.
- **Does another ticket wait on this?** #78 does, since it works from these notes.
