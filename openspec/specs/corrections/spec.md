# corrections Specification

## Purpose

Notes what a person corrected a session about on the ticket or pull request it works on, or keeps it for the session until there is one, counts this session's notes about each problem, stops the session at the third about one, and lists the notes in the terminal.

## Requirements

### Requirement: A note on a ticket

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A note on a ticket

- **WHEN** `lunamill corrections add N "WHAT"` runs
- **THEN** it adds WHAT as the next numbered line of N's one corrections comment, and prints `✓ Noted on #21 as 2`. The first note makes the comment, headed `**Corrections on this ticket**`.

### Requirement: The stage of a note

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The stage of a note

- **WHEN** the session's cost clock holds the stage `refine`, `build`, or `answer`
- **THEN** the line starts `While refining: `, `While building: `, or `While answering review: `. Otherwise it starts with WHAT.

### Requirement: What a note leaves out

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: What a note leaves out

- **WHEN** WHAT holds a line break, `**`, or one of Lunamill's hidden markers, or a bare tag such as `<slug>`
- **THEN** the line is written without the line break, `**`, or marker. A bare tag is refused as `lunamill ticket comment` refuses it: nothing is noted, and it exits 1.

### Requirement: A note about the same problem

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A note about the same problem

- **WHEN** `--same-as K` names a note on N
- **THEN** the line ends `Same problem as K.` When K itself repeats an earlier note, the line names that earlier one.

### Requirement: A note that is not there

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A note that is not there

- **WHEN** K is no note there
- **THEN** it prints `✗ #21 has no note 9. It has 1 to 4: lunamill corrections list 21`, or `✗ #21 has no notes yet.` where it has none, notes nothing, and exits 1. On a pull request it prints `✗ Pull request #70 has no note 9. It has 1 to 4.`, and for notes the session keeps, `✗ This session has no note 9. It has 1 to 4: lunamill corrections list`, with `has no notes yet.` in the same way. Where there is one note, `It has 1:` stands in place of `It has 1 to 4:`.

### Requirement: The count in this session

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The count in this session

- **WHEN** a note is the second or more about its problem in this session
- **THEN** the line it prints says so after its number, as `✓ Noted on #21 as 3, the second about this problem in this session`, with `third`, `fourth`, and so on. Notes other sessions wrote don't count.

### Requirement: The stop at the third

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The stop at the third

- **WHEN** a note is the third about its problem in this session
- **THEN** it also prints, on the lines after: `Stop here. Say in one or two sentences what keeps going wrong, then do it differently in this same message. A promise to do better is not enough. If something is broken, get it working first.` It prints this for no other note about that problem.

### Requirement: A note already there

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A note already there

- **WHEN** N already has a line with the same words
- **THEN** it prints `- Already noted on #21, as 2.`, with `on pull request #70` or `for this session` in place of `on #21`, changes nothing, counts nothing, and exits 0.

### Requirement: No words, or no ticket

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: No words, or no ticket

- **WHEN** WHAT is missing or empty, or N is no ticket
- **THEN** with no WHAT it prints `✗ Say what was wrong: lunamill corrections add 21 "WHAT"`, with `N` for 21 when no number was given, and exits 2. When N is no ticket, it prints `✗ #999 was not found.` and exits 1.

### Requirement: A note with no number

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A note with no number

- **WHEN** N is left out
- **THEN** the note goes on the ticket the session is refining or building; with none, on the ticket the branch's open pull request closes or builds part of; and with none of those, on that pull request, in a comment headed `**Corrections on this pull request**`. The line printed then says `✓ Noted on pull request #70 as 1`.

### Requirement: A note the session keeps

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A note the session keeps

- **WHEN** N is left out and there is no such ticket or pull request
- **THEN** the session keeps the note on this machine and prints `✓ Noted for this session as 1. It goes on its next ticket or pull request`. `--same-as` and the counts work on these as on a ticket's, and a repeat prints `✓ Noted for this session as 2, the second about this problem in this session. It goes on its next ticket or pull request`.

### Requirement: A note with no number while refining several

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A note with no number while refining several

- **WHEN** N is left out while the session refines several tickets
- **THEN** it prints `✗ This session refines several tickets. Name one: lunamill corrections add N "WHAT"`, notes nothing, and exits 1.

### Requirement: Kept notes move

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Kept notes move

- **WHEN** a session that keeps notes starts refining one ticket, claims one, opens a pull request, or runs a `lunamill corrections add` that writes to a ticket or a pull request
- **THEN** its notes move there first, in order, to the ticket the pull request builds where there is one, and the command also prints `✓ Moved 2 notes to #21, as 3 and 4` on standard error, with `pull request #70` in place of `#21`, `1 note` for one, and `as 3, 4, and 5` for three. What it prints on standard output and its exit code don't change. Moved notes keep their repeats and their counts, and the move itself never prints `Stop here`. A kept note whose words are on the ticket already is dropped and left out of that number, and what repeated it repeats the one there. When every one is dropped, nothing is printed.

### Requirement: A move that fails

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A move that fails

- **WHEN** the move fails
- **THEN** that line is `? 2 notes stay on this machine: couldn't add them to #21 (REASON)`, the command still does its own work and exits as it would, and the notes stay kept. The next of those commands moves them. For one note it is `? 1 note stays on this machine: couldn't add it to #21 (REASON)`. An `add` whose move fails still adds its own note.

### Requirement: A person's edit of the comment

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A person's edit of the comment

- **WHEN** a person edits or deletes the corrections comment
- **THEN** their words stay, and the next note takes the number after the highest there. When they delete it, the next note starts a new comment at 1, and the session's counts start again.

### Requirement: Outside a session

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Outside a session

- **WHEN** a command runs outside a session
- **THEN** a note with no N and no pull request prints `✗ Name a ticket: lunamill corrections add N "WHAT"` and exits 1. A note with N is written, and counts nothing.

### Requirement: Listing the notes

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Listing the notes

- **WHEN** `lunamill corrections list N` runs
- **THEN** it prints N and its title, then each note's number, stage, and words in columns, or `none noted`, as "Proposed docs" shows. Without N it prints, headed `This session`, the notes the session keeps, and outside a session `✗ Name a ticket: lunamill corrections list N`, exiting 1. With none kept, it prints `none noted` under that heading as it does under a ticket's. A note with no stage leaves its column blank, its words in line with the others.

### Requirement: A note in the cloud

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A note in the cloud

- **WHEN** a session in the cloud runs `lunamill corrections add`
- **THEN** it prints `Asked: lunamill corrections add 21`, or `Asked: lunamill corrections add` where N is left out, and never tells the session to stop. Publish adds the note to the run's own ticket, or, for a run with no ticket, its own pull request, with the run's stage.

### Requirement: A note the cloud refuses

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A note the cloud refuses

- **WHEN** a session in the cloud names another ticket, or the run is not a build or an answer, or `--same-as` names no note as Publish writes it
- **THEN** the command refuses another ticket or another kind of run with `✗ Can't ask for this.` and the reason. Where `--same-as` names no note, Publish writes the note without it and says so in the run's log.

### Requirement: The usage lists the notes

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The usage lists the notes

- **WHEN** `lunamill` prints its usage
- **THEN** `corrections list N` is under "Every day", as `Print what was corrected on ticket N`.
