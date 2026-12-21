# `presets`

Config shared by several repositories, each a folder in a repository on
your code host. Add one with:

```bash
lunamill preset add acme/lunamill-config
```

It writes the name here, pins the preset to one commit in
`.lunamill/config.lock`, and syncs. `lunamill preset remove NAME` undoes
it. With two or more, a later preset wins over an earlier one, and your
own config wins over every preset's:

```yaml
presets:
  - acme/lunamill-config # what every Acme repository shares
  - acme/lunamill-config//node # extra config for its Node repositories
```

- **Default:** none.
- **A name is `OWNER/NAME`,** the repository that holds the preset, with
  `//FOLDER` for one kept in a folder.
- **A name written here by hand isn't pinned,** so the next sync stops and
  names the command that pins it.
- **While setting a repository up,** use `lunamill init --preset NAME`, or
  choose from the list init offers.
- **A preset for some folders** applies only there:

  ```bash
  lunamill preset add acme/lunamill-config//python --in 'services/*'
  ```

  It writes `name:` and `in: services/*` here. It can set only
  `commands`, `plugins`, `site`, and `merge.approval-policies`.

[Presets](../../concepts/presets.md) says
[how they combine](../../concepts/presets.md#how-presets-combine),
[how to change what one sets](../../concepts/presets.md#changing-what-a-preset-sets),
[when the pin moves](../../concepts/presets.md#when-a-preset-changes), and
[what one can't set](../../concepts/presets.md#what-a-preset-cant-set).
