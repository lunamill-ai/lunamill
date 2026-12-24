## MODIFIED Requirements

### Requirement: The docs folders

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The docs folders

- **WHEN** a reader lists `docs/`
- **THEN** It holds `developing.md` and the eleven folders `get-started`, `workflow`, `concepts`, `reviews`, `cloud`, `usage`, `security`, `integrations`, `maintain`, `reference`, and `about`. Ten of them each hold the pages "The sections, in order" in ticket 142 names, but for Write a preset, which is the section "Writing a preset" of Presets after the owner's review, and no other page, but that `workflow` also holds `corrections.md`. `usage` holds `README.md`, `what-is-sent.md`, `cloud-builds.md`, `dashboard.md`, and `commands.md`, and no other page.
