## ADDED Requirements

### Requirement: How long a page is

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: How long a page is

- **WHEN** one of the pages under `docs/` but `docs/developing.md` has more than 1,200 words outside fenced code blocks and tables
- **THEN** the docs tests fail with the page and its count. Headings count.

## MODIFIED Requirements

### Requirement: The docs folders

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The docs folders

- **WHEN** a reader lists `docs/`
- **THEN** It holds `developing.md` and the ten folders `get-started`, `workflow`, `concepts`, `reviews`, `cloud`, `security`, `integrations`, `maintain`, `reference`, and `about`, each holding the pages "The sections, in order" in ticket 142 names, but for Write a preset, which is the section "Writing a preset" of Presets after the owner's review, and no other page, but that `workflow` also holds `corrections.md`.

### Requirement: How long the docs are

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: How long the docs are

- **WHEN** the words outside fenced code blocks, across every page under `docs/` but `docs/developing.md`, pass 50,000
- **THEN** The docs tests fail with the count. Headings and tables count. They no longer fail at 41,000.
