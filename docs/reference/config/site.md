# `site`

How Lunamill looks at your website. With `site` set and
`lunamill-ui-reviewer` under
[`plugins.build.reviewers`](plugins.md#pluginsbuild), a change that alters
how the site looks is screenshotted before and after, and the difference
reviewed.

```yaml
site:
  start: npm run build && npx serve out -p $PORT
  url: http://localhost:$PORT
```

`site: none` turns off a site a
[preset](../../concepts/presets.md#turning-a-setting-off) sets.

Install Playwright first, with `npm install -D playwright`, or
`lunamill config check` fails.

`lunamill site compare` builds your branch and the default branch, and
takes the screenshots
([`lunamill site`](../../reviews/website-review.md#lunamill-site)).

| Key             | What it sets                                                                                               | Default                                                              |
| --------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `start`         | A command that builds and serves the site, with `$PORT` set. Required                                      | none                                                                 |
| `url`           | The address `start` serves the site at. Required                                                           | none                                                                 |
| `design-guide`  | A file of your own design rules, checked on top of Lunamill's                                              | none                                                                 |
| `pages`         | A list of paths to look at                                                                                 | The pages in `/sitemap.xml`, or else the ones the home page links to |
| `widths`        | A list of screen widths, in pixels                                                                         | `[390, 1280]`                                                        |
| `hide`          | A list of CSS selectors hidden before each screenshot                                                      | none                                                                 |
| `checks`        | A list of your own measuring commands                                                                      | none                                                                 |
| `max-pages`     | How many changed pages the reviewer reads closely                                                          | `4`                                                                  |
| `start-minutes` | How long to wait for the site to answer after `start` runs                                                 | `5`                                                                  |
| `accessibility` | The WCAG level changed pages are checked against: `wcag22aa`, `wcag21aa`, `wcag2aa`, or `none`             | `wcag22aa`                                                           |
| `new-values`    | Whether the review points out font sizes, colors, spacing, and corner radii the site doesn't use elsewhere | `true`                                                               |

```yaml
site:
  start: npm run build && npx serve out -p $PORT
  url: http://localhost:$PORT
  pages:
    - /
    - /pricing
  hide:
    - .chat-widget
  checks:
    - node scripts/check-tap-targets.mjs
```

**A command under `checks`** reads JSON on its standard input: `before`
and `after`, the two sites' addresses, `pages` that changed, and
`report`, the screenshots' folder. Each line it prints is a finding.

**For several web apps,** make `site` a list, each with `in` and `files`
as in [commands for some folders](commands.md#commands-for-some-folders).
`start` runs in each site's folder:

```yaml
site:
  - start: npm run build && npx serve out -p $PORT
    url: http://localhost:$PORT
    in: [apps/web, apps/admin]
    files: [./**, packages/ui/**]
```
