// Presets: folders of settings, agents, and skills, each in a repository
// on the code host, that several repositories share. `.lunamill/config.yaml`
// names them under `presets`, and the lock pins each to one commit, with
// its settings and a hash of each file it ships. `lunamill sync` combines
// Lunamill's defaults, each preset in the order listed, and the
// repository's own settings into the lock, with where each value came
// from. Every other command reads the lock.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { DEFAULT_CODE_HOST } from "./code-host/index.mts";
import {
  DEFAULT_RELOCK,
  E2E_AGENT,
  isOff,
  LUNAMILL_POLICY,
  movesIn,
  OWN_OFF,
  parseSettings,
  refuseMoved,
  readYaml,
  ROLE_SHAPE,
  ROLES,
  CONFIG_FILE,
  SETTINGS_KEYS,
  SettingsError,
  SITE_AGENT,
  SITE_SKILL,
  takesNone,
  type Settings,
  UnknownKeyError,
  wordsOf,
} from "./config.mts";
import { sameLabel } from "./labels.mts";
import { listed } from "./lib/listed.mts";
import { sameName } from "./lib/work-status.mts";
import { BUILT } from "./tool-names.mts";
import { NPMRC, refusal } from "./npmrc.mts";
import { APPROVAL_POLICIES, CHOICES_FILE, LOCK_FILE } from "./lib/layout.mts";
import { newPathOf, newPolicyPaths } from "./lib/old-layout.mts";

export const PRESET_FILE = "lunamill-preset.yaml";
/** The repository that holds an organization's preset and its poller. */
export const CONFIG = "lunamill-config";
export { CHOICES_FILE, LOCK_FILE } from "./lib/layout.mts";
/** The layer name of the repository's own settings. */
export const OWN = CONFIG_FILE;
export const SYNC = "lunamill sync";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** One value as text that is the same for equal values, whatever the order
 * of a block's keys. */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (isObj(v))
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(v[k])}`)
      .join(",")}}`;
  return JSON.stringify(v) ?? "undefined";
}

// ---------------------------------------------------------------- Naming

export class PresetError extends Error {}

/** A name that is no preset's, which `lunamill sync` prints with its mark. */
export class PresetNameError extends PresetError {}

const SEGMENT = /^(?!\.{1,2}$)[\w.-]+$/;

/** A preset's repository and the folder in it: `acme/config//node` is the
 * folder `node` of the repository `acme/config`. The repository's owner may
 * hold more than one part. Throws for a name of any other shape. */
export function parseName(name: string): { repo: string; folder: string } {
  if (name.startsWith("@"))
    throw new PresetNameError(
      `presets: ${JSON.stringify(name)} is an npm package, and a preset now comes from a repository. Name the repository, such as acme/lunamill-config.`,
    );
  const at = name.indexOf("//");
  const repo = at < 0 ? name : name.slice(0, at);
  const folder = at < 0 ? null : name.slice(at + 2);
  const parts = repo.split("/");
  if (
    parts.length < 2 ||
    !parts.every((p) => SEGMENT.test(p)) ||
    (folder !== null && !folder.split("/").every((p) => SEGMENT.test(p)))
  )
    throw new PresetNameError(
      `presets: ${JSON.stringify(name)} is not a preset's name. Write its repository, as OWNER/NAME or OWNER/NAME//FOLDER`,
    );
  return { repo, folder: folder ?? "" };
}

/** A repository's owner, as a message names it: all of its name but the
 * last part. */
export const ownerOf = (repo: string) => repo.slice(0, repo.lastIndexOf("/"));

/** The first seven characters of a commit, as every line shows one. */
export const short = (commit: string) => commit.slice(0, 7);

// ---------------------------------------------------------------- Reading

/** A preset as the lock pins it: one commit of its repository, whether
 * the repository holds an organization's poller there, its settings as its
 * file had them there, less `version`, and the hash of each agent and
 * skill it ships, by the file's path in a repository that follows it. */
export type Pinned = {
  name: string;
  commit: string;
  poller: boolean;
  /** For a preset in a folder of a repository that holds a poller, what
   * that poller reads. */
  pollerReads?: PollerReads;
  settings: Obj;
  files: Record<string, string>;
};

/** What an organization's poller reads from the preset at the root of its
 * repository, by the key the lock records each under. */
export type PollerReads = {
  board?: number;
  ready?: string;
  label: string;
  "max-per-hour": number;
  "poll-minutes": number;
};

/** `sha256:` and the hex SHA-256 of a file's text, read as UTF-8 as the
 * sync writes it. */
export const fileHash = (text: string) =>
  `sha256:${createHash("sha256").update(text).digest("hex")}`;

/** Where a file a preset ships is in the preset's own folder, from its
 * path in a repository that follows it. */
export const shippedFrom = (to: string) =>
  to.replace(/^\.(claude|lunamill)\//, "");

/** Whether a path is one a preset's file is written to: an agent's file,
 * or a file in a skill's or an approval policy's folder. */
export const isShippedPath = (path: string) =>
  /^(\.claude\/(agents\/[^/]+\.md|skills\/[^/]+\/.+)|\.lunamill\/approval-policies\/[^/]+\/.+)$/.test(
    path,
  ) && !path.split("/").includes("..");

/** The preset NAME as a checkout of its repository holds it: its settings
 * and the hashes of what it ships. Throws a PresetError when the checkout
 * has no preset file for it, or the file is not one a preset can be, which
 * `valid: false` leaves to whoever reads the settings. */
export function readPreset(
  checkout: string,
  name: string,
  load: (text: string) => unknown,
  { valid = true }: { valid?: boolean } = {},
): Pick<Pinned, "settings" | "files"> {
  const { repo, folder } = parseName(name);
  const dir = folder ? join(checkout, folder) : checkout;
  if (!existsSync(join(dir, PRESET_FILE)))
    throw new PresetError(
      `${name}: no ${folder ? `${folder}/` : ""}${PRESET_FILE} in ${repo}`,
    );
  const text = readFileSync(join(dir, PRESET_FILE), "utf8");
  let raw: Obj;
  try {
    raw = valid
      ? parsePreset(text, name, load)
      : (readYaml(text, name, load) as Obj);
  } catch (e) {
    throw e instanceof SettingsError ? new PresetError(e.message) : e;
  }
  // The version is the preset file's own, and never the repository's.
  const { version: _, ...settings } = raw ?? {};
  const merge = settings.merge;
  if (isObj(merge) && Array.isArray(merge["approval-policies"]))
    settings.merge = {
      ...merge,
      "approval-policies": merge["approval-policies"].map((p) =>
        isObj(p) && typeof p.run === "string"
          ? { ...p, run: newPolicyPaths(p.run) }
          : p,
      ),
    };
  return {
    settings,
    files: Object.fromEntries(
      shipped(dir).map(([to, from]) => [
        to,
        fileHash(readFileSync(from, "utf8")),
      ]),
    ),
  };
}

/** A preset's own files in `dir`: its preset file and everything under the
 * `agents/` and `skills/` beside it, each by its path in the folder, with
 * the hash of its text. */
export function ownFiles(dir: string): Record<string, string> {
  const paths = [
    ...(existsSync(join(dir, PRESET_FILE)) ? [PRESET_FILE] : []),
    ...["agents", "skills", "approval-policies"].flatMap((sub) =>
      walk(join(dir, sub)).map((f) => `${sub}/${f}`),
    ),
  ];
  return Object.fromEntries(
    paths.map((p) => [p, fileHash(readFileSync(join(dir, p), "utf8"))]),
  );
}

function walk(dir: string, base = dir): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory()
        ? walk(path, base)
        : [relative(base, path).split(sep).join("/")];
    });
}

/** The agents and skills a preset in `dir` ships, each as the path it is
 * written to in a repository and the file it comes from. */
export function shipped(dir: string): [string, string][] {
  const agents = walk(join(dir, "agents"))
    .filter((f) => !f.includes("/") && f.endsWith(".md"))
    .map((f): [string, string] => [
      `.claude/agents/${f}`,
      join(dir, "agents", f),
    ]);
  const folders = (sub: string, to: string) =>
    walk(join(dir, sub))
      .filter((f) => f.includes("/"))
      .map((f): [string, string] => [`${to}/${f}`, join(dir, sub, f)]);
  return [
    ...agents,
    ...folders("skills", ".claude/skills"),
    ...folders("approval-policies", APPROVAL_POLICIES),
  ];
}

/** How many agents and skills a preset ships, as `preset check` says it. */
export function shipsText(dir: string): string {
  const files = shipped(dir).map(([to]) => to);
  const agents = files.filter((f) => f.startsWith(".claude/agents/")).length;
  const skills = new Set(
    files
      .filter((f) => f.startsWith(".claude/skills/"))
      .map((f) => f.split("/")[2]),
  ).size;
  if (!agents && !skills) return "no agents or skills";
  const n = (k: number, one: string) => `${k} ${one}${k === 1 ? "" : "s"}`;
  return `${n(agents, "agent")}, ${n(skills, "skill")}`;
}

// ---------------------------------------------------------------- Checking

/** The keys no preset can set: each decides who a session takes
 * instructions from or what merges without a person. */
export const OWN_ONLY = [
  "repository",
  "merge.automatic.allow",
  "merge.automatic.commands",
];

/** The list roles' paths, such as `plugins.build.reviewers`. */
export const PLUGIN_LISTS = ROLES.filter((r) => ROLE_SHAPE[r].list).map(
  (r) => `plugins.${ROLE_SHAPE[r].phase}.${ROLE_SHAPE[r].key}`,
);

/** One thing wrong with a preset: what is said of it after the preset's
 * name, and which of the refusals it is, for `preset check`'s advice. */
export type PresetFault = {
  text: string;
  kind: "own-only" | "presets" | "off" | "unknown" | "value" | "moved";
};

/** Everything wrong with a preset's settings by themselves: what only a
 * preset is refused for, then the first fault of the rules it shares with
 * `.lunamill/config.yaml`. */
export function presetFaults(raw: unknown): PresetFault[] {
  const faults: PresetFault[] = [];
  if (!isObj(raw)) return sharedFault(raw);
  const moves = movesIn(raw);
  if (moves.length > 0)
    return moves.map(([old, now]) => ({
      text: `${old}: moved to ${now}`,
      kind: "moved",
    }));
  for (const key of OWN_ONLY)
    if (get(raw, key) !== undefined)
      faults.push({
        text: `${key}: a preset can't set this`,
        kind: "own-only",
      });
  if (raw.presets !== undefined)
    faults.push({
      text: "presets: a preset can't name another preset",
      kind: "presets",
    });
  // What has just been refused is left out of what the shared rules read,
  // so nothing is refused twice.
  const rest = structuredClone(raw);
  delete rest.repository;
  delete rest.presets;
  if (isObj(rest.merge) && isObj(rest.merge.automatic)) {
    delete rest.merge.automatic.allow;
    delete rest.merge.automatic.commands;
  }
  for (const path of PLUGIN_LISTS) {
    const list = get(rest, path);
    if (Array.isArray(list))
      list.forEach((item, i) => {
        if (!isObj(item) || !("off" in item)) return;
        faults.push({
          text: `${path}[${i}]: off: only .lunamill/config.yaml can leave a plugin out`,
          kind: "off",
        });
        item.off = true;
      });
  }
  for (const path of OWN_OFF)
    if (get(rest, path) === "none") {
      faults.push({
        text: `${path}: none: only .lunamill/config.yaml can turn this off`,
        kind: "off",
      });
      take(rest, path);
    }
  return [...faults, ...sharedFault(rest)];
}

/** A preset's settings from its file's text. Throws a SettingsError with
 * the first thing wrong with them, after `name`. */
export function parsePreset(
  text: string,
  name: string,
  load: (text: string) => unknown,
): Obj {
  const raw = readYaml(text, name, load);
  refuseMoved(raw, name);
  const fault = presetFaults(raw)[0];
  if (fault) throw new SettingsError(`${name}: ${fault.text}`);
  return raw as Obj;
}

/** The faults of a preset as the lock pins it, which leaves its version
 * out. */
export const pinnedFaults = (pin: Pick<Pinned, "settings">) =>
  presetFaults({ version: 1, ...pin.settings });

/** The first fault of the rules a preset shares with the repository's own
 * file, or none. The agents and skills it names may be a repository's. */
function sharedFault(raw: unknown): PresetFault[] {
  try {
    parseSettings(raw, () => true, BUILT, { preset: true });
    return [];
  } catch (e) {
    if (!(e instanceof SettingsError)) throw e;
    return [
      {
        text: wordsOf(e),
        kind: e instanceof UnknownKeyError ? "unknown" : "value",
      },
    ];
  }
}

function get(raw: unknown, path: string): unknown {
  let at = raw;
  for (const part of path.split(".")) {
    if (!isObj(at)) return undefined;
    at = at[part];
  }
  return at;
}

/** Deletes the key at `path`, leaving the block it was in. */
function take(raw: Obj, path: string) {
  const at = path.lastIndexOf(".");
  const block = at < 0 ? raw : get(raw, path.slice(0, at));
  if (isObj(block)) delete block[path.slice(at + 1)];
}

// ---------------------------------------------------------------- Combining

/** One layer's settings: a preset's, or `.lunamill/config.yaml`'s. */
/** One layer of the settings: a preset, or the repository's own. A preset
 * for some folders has them, and its place in `presets`. */
export type Layer = {
  name: string;
  raw: Obj;
  folders?: string[] | null;
  index?: number;
};

/** Where a value in effect came from. `over` names the presets whose
 * values it replaced, where that is part of its mark. */
export type Source = {
  from: string;
  state?: "chosen" | "not-chosen";
  over?: string[];
};

export type Replaced = { from: string; value: unknown };

export type Disagreement = {
  key: string;
  /** Each preset's value, in layer order. */
  values: Replaced[];
  applies: string;
  chosen: boolean;
};

export type Resolution = {
  /** The combined settings, as one file would write them. */
  raw: Obj;
  /** By key: a setting's dotted path, a list item's `PATH[ITEM]`, a
   * plugin's `PATH.NAME`, or a file's path. */
  sources: Map<string, Source>;
  overridden: Map<string, Replaced[]>;
  disagreements: Disagreement[];
  /** The keys each preset sets, for telling a stale choice. */
  setBy: Map<string, Set<string>>;
  /** Each agent or skill file a preset ships that is written, by its path
   * in the repository: its preset, and the hash the lock pins it at. */
  files: Map<string, { from: string; hash: string }>;
  /** `kept PATH, ... over NAME` for each preset file not written. */
  kept: string[];
  /** Why `builds.trigger` is back at its default, such as
   * `tickets.board is none`, or null when no preset's was dropped. */
  noTrigger: string | null;
};

export const itemKey = (path: string, item: unknown) =>
  `${path}[${stable(item)}]`;

const STEPS = new Set([
  "commands.gate",
  "commands.before-commit",
  "commands.before-cloud-session",
]);
const VALUES = new Set([
  "cloud.allowed-hosts",
  "merge.automatic.allow",
  "merge.automatic.deny",
  "merge.automatic.commands",
  "site.pages",
  "site.widths",
  "site.checks",
  "site.hide",
]);
const TYPED: Record<string, string> = {
  tickets: "github",
  specs: "none",
  "code-host": DEFAULT_CODE_HOST,
};
/** A block whose one-line form is the value of one of its keys, as
 * `pr-review: true` is `enabled: true`. */
const SHORT: Record<string, string> = {
  "pr-review": "enabled",
  telemetry: "enabled",
};
const LISTS = new Set(PLUGIN_LISTS);
/** The lists whose items are combined by their `name`, as plugins are by
 * theirs. */
const NAMED = new Set(["merge.approval-policies"]);
/** A block is merged key by key: every path the settings give keys for,
 * but a role that takes one plugin, which is one value. */
const isBlock = (path: string) =>
  path in SETTINGS_KEYS &&
  !ROLES.some(
    (r) =>
      !ROLE_SHAPE[r].list &&
      path === `plugins.${ROLE_SHAPE[r].phase}.${ROLE_SHAPE[r].key}`,
  );

type Entry = { layer: string; value: unknown };

export type Combine = {
  layers: Layer[];
  choices: Record<string, string>;
  /** Whether a path is one of Lunamill's own files. */
  factoryFile?: (path: string) => boolean;
  /** Whether a path is a file the repository wrote itself. */
  ownFile?: (path: string) => boolean;
  /** The hash of each file a preset ships, by the preset's name and the
   * file's path in the repository. */
  ships?: Map<string, Record<string, string>>;
  /** The ticket systems with statuses of their own; those built unless
   * given. */
  statuses?: readonly string[];
};

/** What a preset's config no longer sets once a line over it sets `key` to
 * a value `when` matches: settings, and plugins by name. In an order where
 * no entry's `drops` holds an earlier entry's `key`. */
const GOES_WITH: {
  key: string;
  when: (v: unknown) => boolean;
  drops?: string[];
  plugins?: string[];
}[] = [
  {
    key: "tickets.board",
    when: (v) => v === "none",
    drops: [
      "tickets.columns",
      "tickets.fields.session",
      "tickets.fields.runs-in",
      "tickets.fields.cost",
      "builds.trigger",
      "builds.poll-minutes",
    ],
  },
  {
    key: "tickets.columns.ready",
    when: (v) => v === "none",
    drops: ["builds.trigger", "builds.poll-minutes"],
  },
  {
    key: "builds.trigger",
    when: (v) => v === "own-server" || v === "manual",
    drops: ["builds.poll-minutes"],
  },
  { key: "site", when: isOff, plugins: [SITE_AGENT, SITE_SKILL] },
  { key: "commands.end-to-end", when: isOff, plugins: [E2E_AGENT] },
];
const MOCKUPS = "plugins.refine.mockups";

/** The layers without the values of a preset that GOES_WITH drops, each
 * recorded in `r` as replaced. `r.noTrigger` and the plugins dropped, by
 * their `PATH.NAME`, are filled in. */
function withoutDropped(
  c: Combine,
  r: Resolution,
  dropped: Set<string>,
): Layer[] {
  const layers = c.layers.map((l) =>
    l.name === OWN ? l : { ...l, raw: structuredClone(l.raw) },
  );
  const whole = layers.filter((l) => !l.folders);
  const replace = (key: string, l: Layer, value: unknown) => {
    r.overridden.set(key, [
      ...(r.overridden.get(key) ?? []),
      { from: l.name, value },
    ]);
    // Still set by the preset, so a choice of it is not stale.
    r.setBy.set(key, new Set([...(r.setBy.get(key) ?? []), l.name]));
  };
  const drop = (l: Layer, key: string) => {
    const value = get(l.raw, key);
    if (value === undefined) return false;
    for (const [k, v] of isObj(value)
      ? Object.entries(value).map(([k, v]) => [`${key}.${k}`, v] as const)
      : [[key, value] as const])
      replace(k, l, v);
    take(l.raw, key);
    return true;
  };
  const statuses = (c.statuses ?? BUILT.statuses).includes(
    String(
      whole
        .map((l) => get(l.raw, "tickets.type") ?? l.raw.tickets)
        .findLast((t) => typeof t === "string") ?? TYPED.tickets,
    ),
  );
  for (const { key, when, drops = [], plugins = [] } of GOES_WITH) {
    const sets = whole.filter((l) => (get(l.raw, key) ?? null) !== null);
    const last = sets.at(-1);
    const chosen =
      last?.name === OWN
        ? undefined
        : sets.find((l) => l.name === c.choices[key]);
    const winner = chosen ?? last;
    if (!winner || !when(get(winner.raw, key))) continue;
    const under =
      winner.name === OWN
        ? layers.filter((l) => l !== winner)
        : chosen
          ? whole.filter((l) => l !== winner && l.name !== OWN)
          : whole.slice(0, whole.indexOf(winner));
    for (const l of under) {
      for (const path of drops) {
        if (path === "tickets.columns" && statuses) continue;
        if (drop(l, path) && path === "builds.trigger")
          r.noTrigger ??= `${key} is none`;
      }
      if (!plugins.length) continue;
      for (const path of PLUGIN_LISTS) {
        const list = get(l.raw, path);
        if (!Array.isArray(list)) continue;
        const goes = (p: unknown) =>
          isObj(p) && plugins.includes(String(p.agent ?? p.skill));
        for (const p of list.filter(goes) as Obj[]) {
          const at = `${path}.${p.agent ?? p.skill}`;
          dropped.add(at);
          replace(at, l, p);
        }
        const [block, last] = [path.slice(0, path.lastIndexOf(".")), path];
        (get(l.raw, block) as Obj)[last.slice(block.length + 1)] = list.filter(
          (p) => !goes(p),
        );
      }
      if (plugins.includes(String(get(l.raw, `${MOCKUPS}.skill`)))) {
        replace(MOCKUPS, l, get(l.raw, MOCKUPS));
        take(l.raw, MOCKUPS);
      }
    }
  }
  return layers;
}

const possessive = (names: string[]) => listed(names.map((n) => `${n}'s`));

/** Refuses what `.lunamill/config.yaml` can't say over a preset: that a
 * list which makes a person look is empty, and a key left blank, which
 * would change nothing. */
function refuseNoEffect(layers: Layer[]) {
  const own = layers.find((l) => l.name === OWN);
  if (!own) return;
  const setBy = (path: string) => [
    ...new Set(
      layers
        .filter((l) => l !== own)
        .filter((l) => {
          const v = get(l.raw, path);
          return (
            v !== undefined &&
            v !== null &&
            !(Array.isArray(v) && v.length === 0) &&
            !(isObj(v) && Object.keys(v).length === 0)
          );
        })
        .map((l) => l.name),
    ),
  ];
  const faults: string[] = [];
  for (const [path, more] of [
    ["merge.automatic.deny", ""],
    ["merge.approval-policies", "; turn one off by name, with off: true"],
  ] as const) {
    const names = setBy(path);
    if (names.length && isOff(get(own.raw, path)))
      faults.push(
        `${path}: can't be none: ${possessive(names)} ${names.length > 1 ? "lists always apply" : "list always applies"}${more}`,
      );
  }
  const blanks = (v: unknown, path: string) => {
    if (isObj(v))
      for (const [k, item] of Object.entries(v))
        blanks(item, path ? `${path}.${k}` : k);
    if (v !== null) return;
    const names = setBy(path);
    if (names.length)
      faults.push(
        `${path}: is blank, so ${possessive(names)} still ${names.length > 1 ? "apply" : "applies"}. ${takesNone(path) ? "Write none to turn it off, or take the line out" : "Take the line out"}`,
      );
  };
  blanks(own.raw, "");
  if (faults.length)
    throw new PresetError(faults.map((f) => `${OWN}: ${f}`).join("\n"));
}

/** The layers combined, the later over the earlier, with
 * `.lunamill/config.yaml` last. */
export function combine(c: Combine): Resolution {
  const r: Resolution = {
    raw: {},
    sources: new Map(),
    overridden: new Map(),
    disagreements: [],
    setBy: new Map(),
    files: new Map(),
    kept: [],
    noTrigger: null,
  };
  refuseNoEffect(c.layers);
  /** The plugins GOES_WITH dropped, which `off: true` may still name. */
  const dropped = new Set<string>();
  const layers = withoutDropped(c, r, dropped);

  const single = (
    key: string,
    es: Entry[],
    same: (v: unknown) => string = stable,
    shown: (e: Entry) => unknown = (e) => e.value,
  ): Entry => {
    const own = es.find((e) => e.layer === OWN);
    const presets = es.filter((e) => e.layer !== OWN);
    for (const e of presets) {
      const set = r.setBy.get(key) ?? new Set<string>();
      set.add(e.layer);
      r.setBy.set(key, set);
    }
    let winner: Entry;
    if (own) {
      winner = own;
      r.sources.set(
        key,
        presets.length
          ? { from: OWN, over: presets.map((e) => e.layer) }
          : { from: OWN },
      );
    } else {
      const named = c.choices[key];
      const chosen = presets.find((e) => e.layer === named);
      winner = chosen ?? presets.at(-1)!;
      const others = presets.filter(
        (e) => same(e.value) !== same(winner.value),
      );
      if (others.length) {
        r.sources.set(key, {
          from: winner.layer,
          state: chosen ? "chosen" : "not-chosen",
          over: [...new Set(others.map((e) => e.layer))],
        });
        r.disagreements.push({
          key,
          values: presets.map((e) => ({ from: e.layer, value: shown(e) })),
          applies: winner.layer,
          chosen: Boolean(chosen),
        });
      } else r.sources.set(key, { from: winner.layer });
    }
    const replaced = es
      .filter((e) => e !== winner)
      .map((e) => ({ from: e.layer, value: shown(e) }));
    if (replaced.length) r.overridden.set(key, replaced);
    return winner;
  };

  const merge = (path: string, es: Entry[]): unknown => {
    if (path in TYPED) {
      const typeOf = (v: unknown) =>
        typeof v === "string" ? v : isObj(v) ? v.type : undefined;
      let current: unknown = TYPED[path];
      let start = 0;
      es.forEach((e, i) => {
        const t = typeOf(e.value);
        if (t === undefined) return;
        if (t !== current) start = i;
        current = t;
      });
      if (start > 0)
        r.overridden.set(
          path,
          es.slice(0, start).map((e) => ({ from: e.layer, value: e.value })),
        );
      return block(
        path,
        es.slice(start).map((e) => ({
          ...e,
          value: typeof e.value === "string" ? { type: e.value } : e.value,
        })),
      );
    }
    if (path in SHORT) {
      const long = es.map((e) =>
        typeof e.value === "boolean"
          ? { ...e, value: { [SHORT[path]!]: e.value } }
          : e,
      );
      // An empty or odd one is left for the settings' own check to name.
      return long.every((e) => isObj(e.value) && Object.keys(e.value).length)
        ? block(path, long)
        : single(path, es).value;
    }
    if (LISTS.has(path) || NAMED.has(path)) return plugins(path, es);
    if (VALUES.has(path)) return values(path, es);
    if (STEPS.has(path) || !isBlock(path)) return single(path, es).value;
    return block(path, es);
  };

  const block = (path: string, es: Entry[]): unknown => {
    // A value that is not a block is left for the settings' own check to
    // name, from the last layer that wrote one.
    const odd = es.filter((e) => e.value !== null && !isObj(e.value));
    if (odd.length) return single(path, es).value;
    const keys = [
      ...new Set(es.flatMap((e) => Object.keys((e.value as Obj) ?? {}))),
    ];
    const out: Obj = {};
    for (const k of keys) {
      const at = path ? `${path}.${k}` : k;
      const sub = es
        .filter((e) => isObj(e.value) && k in e.value)
        .map((e) => ({ layer: e.layer, value: (e.value as Obj)[k] }));
      out[k] = merge(at, sub);
    }
    return out;
  };

  /** Whether the repository's own file turns the list at `path` off, which
   * then replaces every preset's. */
  const ownOff = (path: string, es: Entry[]) => {
    const own = es.find((e) => e.layer === OWN);
    if (!own || !isOff(own.value) || !OWN_OFF.includes(path)) return false;
    single(path, es);
    return true;
  };

  const values = (path: string, es: Entry[]): unknown => {
    if (ownOff(path, es)) return [];
    const odd = es.find((e) => !Array.isArray(e.value));
    if (odd) return single(path, es).value;
    const out: unknown[] = [];
    const seen = new Set<string>();
    for (const e of es)
      for (const item of e.value as unknown[]) {
        const k = stable(item);
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(item);
        r.sources.set(itemKey(path, item), { from: e.layer });
      }
    const layers = [...new Set(es.map((e) => e.layer))];
    r.sources.set(
      path,
      layers.length === 1 ? { from: layers[0]! } : { from: "" },
    );
    return out;
  };

  const plugins = (path: string, es: Entry[]): unknown => {
    if (ownOff(path, es)) return [];
    const odd = es.find((e) => !Array.isArray(e.value));
    if (odd) return single(path, es).value;
    const groups = new Map<string, Entry[]>();
    const nameOf = (item: unknown, i: string) =>
      !isObj(item)
        ? `\0${i}`
        : NAMED.has(path)
          ? typeof item.name === "string"
            ? item.name
            : `\0${i}`
          : typeof item.agent === "string" || typeof item.skill === "string"
            ? String(item.agent ?? item.skill)
            : `\0${i}`;
    for (const e of es)
      (e.value as unknown[]).forEach((item, i) => {
        const name = nameOf(item, `${e.layer}${i}`);
        groups.set(name, [
          ...(groups.get(name) ?? []),
          { layer: e.layer, value: item },
        ]);
      });
    const out: unknown[] = [];
    for (const [name, group] of groups) {
      if (name.startsWith("\0")) {
        out.push(group[0]!.value);
        continue;
      }
      const own = group.find((e) => e.layer === OWN);
      if (
        own &&
        isObj(own.value) &&
        own.value.off === true &&
        group.length === 1 &&
        !dropped.has(`${path}.${name}`) &&
        !(NAMED.has(path) && name === LUNAMILL_POLICY.name)
      )
        throw new PresetError(`${path}: ${name}: off, but no preset names it`);
      out.push(single(`${path}.${name}`, group).value);
    }
    r.sources.set(path, { from: "" });
    return out;
  };

  r.raw = block(
    "",
    layers
      .filter((l) => !l.folders)
      .map((l) => ({ layer: l.name, value: l.raw })),
  ) as Obj;
  const forFolders = new WeakSet<Obj>();
  const own = layers.find((l) => l.name === OWN)?.raw;
  for (const l of layers)
    if (l.folders) addForFolders(r, l, l.folders, forFolders, own);
  if (r.sources.has("builds.trigger")) r.noTrigger = null;

  // The files the presets ship: Lunamill's own and the repository's own
  // stay, and two presets' files are chosen as a single value is. A file
  // is shown as its path in its preset's repository.
  const byPath = new Map<string, Entry[]>();
  for (const l of c.layers)
    for (const [to, hash] of Object.entries(c.ships?.get(l.name) ?? {}))
      byPath.set(to, [
        ...(byPath.get(to) ?? []),
        { layer: l.name, value: hash },
      ]);
  for (const [to, es] of byPath) {
    const last = es.at(-1)!.layer;
    if (c.factoryFile?.(to)) {
      r.kept.push(`kept ${to}, Lunamill's own, over ${last}`);
      continue;
    }
    if (c.ownFile?.(to)) {
      r.kept.push(`kept ${to}, this repository's own, over ${last}`);
      continue;
    }
    const winner = single(to, es, stable, (e) => {
      const { folder } = parseName(e.layer);
      return `${folder ? `${folder}/` : ""}${shippedFrom(to)}`;
    });
    r.files.set(to, { from: winner.layer, hash: String(winner.value) });
  }
  return r;
}

/** What a preset for some folders may set: the rest is the repository's. */
const FOR_FOLDERS = ["commands", "plugins", "site", "merge.approval-policies"];
/** The command settings a preset for some folders adds to, in order. */
const COMMAND_LISTS = [
  "before-cloud-session",
  "before-commit",
  "gate",
  "test-one",
  "end-to-end",
  "coverage",
  "relock",
];

/** A path from a preset's root, read from each of its folders. */
const fromEach = (p: string) => (p.startsWith("./") ? p : `./${p}`);
const under = (folder: string, p: string) =>
  `${folder}/${p.replace(/^\.\//, "")}`;
const asList = (v: unknown): unknown[] =>
  v === undefined || v === null ? [] : Array.isArray(v) ? v : [v];

/** A preset's command or site, rewritten as if the repository had written
 * it with `in`: it runs in each folder, and its paths are read from each. */
function inFolders(item: unknown, folders: string[], paths: string[]): Obj {
  const o: Obj =
    typeof item === "string" ? { run: item } : { ...(item as Obj) };
  const own = o.in === undefined ? null : asList(o.in).map(String);
  o.in = own ? folders.flatMap((f) => own.map((i) => `${f}/${i}`)) : folders;
  if (Array.isArray(o.files)) o.files = o.files.map((p) => fromEach(String(p)));
  for (const k of paths)
    if (typeof o[k] === "string") o[k] = fromEach(o[k] as string);
  return o;
}

/** Adds a preset for some folders after the layers that apply to the whole
 * repository: its commands after theirs, its sites beside theirs, and its
 * plugins reading only its folders. */
function addForFolders(
  r: Resolution,
  l: Layer,
  folders: string[],
  /** The plugins earlier presets for some folders added. */
  forFolders: WeakSet<Obj>,
  own: Obj | undefined,
) {
  /** Whether the repository's own file turns `path` off, which then
   * replaces what this preset adds to it. */
  const ownOff = (path: string, value: unknown) => {
    if (!isOff(get(own, path))) return false;
    const over = r.sources.get(path)?.over ?? [];
    r.sources.set(path, { from: OWN, over: [...new Set([...over, l.name])] });
    r.overridden.set(path, [
      ...(r.overridden.get(path) ?? []),
      { from: l.name, value },
    ]);
    return true;
  };
  const where = `presets[${l.index ?? 0}]`;
  for (const [k, v] of Object.entries(l.raw))
    for (const path of FOR_FOLDERS.some((f) => f.startsWith(`${k}.`)) &&
    isObj(v)
      ? Object.keys(v).map((sub) => `${k}.${sub}`)
      : [k])
      if (!FOR_FOLDERS.includes(path))
        throw new PresetError(
          `${where}: ${l.name} sets ${path}, which a preset for some folders can't`,
        );
  const raw = r.raw;
  const commands = isObj(l.raw.commands) ? l.raw.commands : {};
  if (Object.keys(commands).length) {
    const mine: Obj = isObj(raw.commands) ? raw.commands : {};
    raw.commands = mine;
    for (const key of COMMAND_LISTS) {
      if (commands[key] === undefined || isOff(commands[key])) continue;
      if (ownOff(`commands.${key}`, commands[key])) continue;
      const added = asList(commands[key]).map((c) =>
        inFolders(c, folders, key === "coverage" ? ["report"] : []),
      );
      // Only the repository's own relock replaces the default.
      const before =
        key === "relock" && mine.relock === undefined
          ? [DEFAULT_RELOCK]
          : isOff(mine[key])
            ? []
            : asList(mine[key]);
      let list = [...before, ...added];
      if (key === "test-one" || key === "end-to-end")
        list = [
          ...list.filter((c) => typeof c !== "string"),
          ...list.filter((c) => typeof c === "string"),
        ];
      mine[key] = list;
      const path = `commands.${key}`;
      for (const item of added)
        r.sources.set(itemKey(path, item), { from: l.name });
      if (!before.length) r.sources.set(path, { from: l.name });
      else r.sources.set(path, { from: "" });
    }
    if (Array.isArray(commands.ignore))
      mine.ignore = [
        ...asList(mine.ignore),
        ...commands.ignore.flatMap((p) =>
          folders.map((f) => under(f, String(p))),
        ),
      ];
  }
  const policies = isObj(l.raw.merge)
    ? l.raw.merge["approval-policies"]
    : undefined;
  if (Array.isArray(policies)) {
    const added = policies.map((p) =>
      isObj(p) && p.off !== true ? inFolders(p, folders, []) : p,
    );
    const merge: Obj = isObj(raw.merge) ? raw.merge : {};
    raw.merge = merge;
    merge["approval-policies"] = [
      ...asList(merge["approval-policies"]),
      ...added,
    ];
    for (const p of added)
      if (isObj(p) && typeof p.name === "string")
        r.sources.set(`merge.approval-policies.${p.name}`, { from: l.name });
    r.sources.set("merge.approval-policies", { from: "" });
  }
  if (l.raw.site !== undefined && !ownOff("site", l.raw.site)) {
    const added = asList(l.raw.site).map((site) =>
      inFolders(site, folders, ["design-guide"]),
    );
    raw.site = [...asList(raw.site), ...added];
    r.sources.set("site", { from: "" });
  }
  if (isObj(l.raw.plugins))
    for (const [phase, roles] of Object.entries(l.raw.plugins)) {
      if (!isObj(roles)) continue;
      for (const [key, value] of Object.entries(roles)) {
        const path = `plugins.${phase}.${key}`;
        if (!LISTS.has(path))
          throw new PresetError(
            `${where}: ${l.name} sets ${path}, which a preset for some folders can't`,
          );
        if (ownOff(path, value)) continue;
        const plugins: Obj = isObj(raw.plugins) ? raw.plugins : {};
        raw.plugins = plugins;
        const inPhase: Obj = isObj(plugins[phase]) ? plugins[phase] : {};
        plugins[phase] = inPhase;
        // Only the repository's own list of test reviewers replaces the
        // lunamill's.
        const list = (
          path === "plugins.test.reviewers" && inPhase[key] === undefined
            ? [{ agent: "lunamill-test-reviewer" }]
            : asList(inPhase[key])
        ) as Obj[];
        for (const item of asList(value)) {
          if (!isObj(item)) continue;
          const files = Array.isArray(item.files)
            ? item.files.flatMap((p) => folders.map((f) => under(f, String(p))))
            : folders.map((f) => `${f}/**`);
          const name = item.agent ?? item.skill;
          const same = list.find(
            (x) => (x.agent ?? x.skill) === name && forFolders.has(x),
          );
          if (same)
            same.files = [...new Set([...asList(same.files), ...files])];
          else {
            const added = { ...item, files };
            forFolders.add(added);
            list.push(added);
          }
        }
        inPhase[key] = list;
        r.sources.set(path, { from: "" });
      }
    }
}

/** The mark `lunamill config explain` gives a value from `source`, or null
 * for none: a value only `.lunamill/config.yaml` sets has none. */
export function markText(source: Source | undefined): string | null {
  if (!source) return "default";
  if (source.from === "") return null;
  if (source.from === OWN)
    return source.over?.length ? `over ${source.over.join(" and ")}` : null;
  if (source.state === "chosen")
    return `${source.from}, chosen over ${source.over!.join(" and ")}`;
  if (source.state === "not-chosen") return `${source.from}, not chosen yet`;
  return source.from;
}

// ---------------------------------------------------------------- Choices

export const CHOICES_HEADER = [
  "# Written by `lunamill preset add`, `remove`, and `choices`: which preset",
  "# wins where two presets set the same thing. Change it with",
  "# `lunamill preset choices`.",
];

/** The choices file's text, or null when it holds no choice. */
export function choicesText(choices: Record<string, string>): string | null {
  const keys = Object.keys(choices);
  if (!keys.length) return null;
  return [
    ...CHOICES_HEADER,
    ...keys.map((k) => `${k}: ${scalar(choices[k])}`),
    "",
  ].join("\n");
}

/** Each choice a sync drops, with why: its preset is no longer listed, or
 * no longer sets its key. */
export function staleChoices(
  choices: Record<string, string>,
  presets: string[],
  setBy: Map<string, Set<string>>,
): { key: string; reason: string }[] {
  return Object.entries(choices).flatMap(([key, name]) =>
    !presets.includes(name)
      ? [{ key, reason: `${name} is no longer in presets` }]
      : !setBy.get(key)?.has(name)
        ? [{ key, reason: `${name} no longer sets it` }]
        : [],
  );
}

// ---------------------------------------------------------------- The lock

/** `sha256:` and the hex SHA-256 of the settings file, a NUL byte, then the
 * choices file, or nothing for a missing file. */
export function settingsHash(own: string | null, choices: string | null) {
  const h = createHash("sha256");
  h.update(own ?? "");
  h.update("\0");
  h.update(choices ?? "");
  return `sha256:${h.digest("hex")}`;
}

export const staleMessages = {
  missing: `${LOCK_FILE} is missing. Run: ${SYNC}`,
  earlier: `${LOCK_FILE} is from an earlier version of Lunamill. Run: ${SYNC}`,
  changed: (file: string) =>
    `${file} changed since the last sync. Run: ${SYNC}`,
  unreadable: `${LOCK_FILE} can't be read. Run: ${SYNC}`,
};

export type Lock = {
  version: string;
  presets: Pinned[];
  hash: string | null;
  /** The variables `.npmrc`'s sign-in lines read at the last sync. */
  npmrcVariables: string[];
  settings: Obj | null;
  overridden: Record<string, Replaced[]>;
  files: string[];
};

/** The lock's text read as YAML. A lock from an earlier release has no
 * `settings`, and reads with it null. A preset it records without a commit
 * is one an earlier release wrote, and is left out. */
export function readLock(text: string, load: (t: string) => unknown): Lock {
  const o = load(text);
  const d = isObj(o) ? o : {};
  return {
    version: String(d.version ?? ""),
    presets: Array.isArray(d.presets)
      ? d.presets
          .filter(isObj)
          .filter((p) => typeof p.commit === "string" && p.commit)
          .map((p) => ({
            name: String(p.name),
            commit: String(p.commit),
            poller: p.poller === true,
            ...(isObj(p["poller-reads"]) && {
              pollerReads: p["poller-reads"] as PollerReads,
            }),
            settings: isObj(p.settings) ? p.settings : {},
            files: Object.fromEntries(
              Object.entries(isObj(p.files) ? p.files : {}).map(([k, v]) => [
                newPathOf(k),
                String(v),
              ]),
            ),
          }))
      : [],
    hash: typeof d["settings-hash"] === "string" ? d["settings-hash"] : null,
    npmrcVariables: Array.isArray(d["npmrc-variables"])
      ? d["npmrc-variables"].map(String)
      : [],
    settings: isObj(d.settings) ? d.settings : null,
    overridden: isObj(d.overridden)
      ? (d.overridden as Record<string, Replaced[]>)
      : {},
    files: Array.isArray(d.files)
      ? d.files.map((f) => newPathOf(String(f)))
      : [],
  };
}

/** A lock a merge left with conflict markers, with the first side of each
 * conflict. */
function firstSides(text: string): string {
  let side: "none" | "first" | "other" = "none";
  return text
    .split("\n")
    .filter((line) => {
      if (line.startsWith("<<<<<<<")) side = "first";
      else if (side !== "none" && /^(\|{7}|={7})/.test(line)) side = "other";
      else if (line.startsWith(">>>>>>>")) side = "none";
      else return side !== "other";
      return false;
    })
    .join("\n");
}

/** The version of lunamill a lock names, or null when it names none. */
export const lockedVersion = (lock: string | null): string | null =>
  /^version: *(\S+) *$/m.exec(lock ?? "")?.[1] ?? null;

/** The presets a lock pins. A lock with conflict markers is read with the
 * first side of each conflict, and one that still can't be read pins
 * none. */
export function pinsOf(
  text: string | null,
  load: (t: string) => unknown,
): Pinned[] {
  if (text === null) return [];
  for (const t of [text, firstSides(text)])
    try {
      return readLock(t, load).presets;
    } catch {
      // The next reading, or none.
    }
  return [];
}

/** The repository whose poller starts the builds of one that follows
 * `pins`: the first preset's that holds an organization's poller, or
 * undefined when none does. */
export function pollerOf(pins: Pinned[]): string | undefined {
  const pin = pins.find((p) => p.poller);
  return pin && parseName(pin.name).repo;
}

/** Whether a repository that pins `pins` follows its own organization's
 * preset, so a poller the organization hosts is the one that serves it. A
 * preset of another owner's is no organization of this repository's. */
export function followsOrganization(
  pins: Pinned[],
  repository: string,
): boolean {
  const owner = repository.slice(0, repository.lastIndexOf("/"));
  return pollerOf(pins)?.toLowerCase() === `${owner}/${CONFIG}`.toLowerCase();
}

/** What the poller reads from its root preset's settings, or undefined for
 * settings that are not valid. The board and the Ready column are left out
 * when the preset sets none. */
export function pollerReadsOf(settings: Obj): PollerReads | undefined {
  try {
    const { tickets, builds } = parseSettings(
      { version: 1, ...settings },
      () => true,
      BUILT,
      { preset: true },
    );
    const ready =
      get(settings, "tickets.columns.ready") === undefined
        ? undefined
        : tickets.columns.ready?.[0];
    return {
      ...(tickets.board !== null && { board: tickets.board }),
      ...(ready !== undefined && { ready }),
      label: tickets.labels.lunamill,
      "max-per-hour": builds.maxPerHour,
      "poll-minutes": builds.pollMinutes,
    };
  } catch (e) {
    if (e instanceof SettingsError) return undefined;
    throw e;
  }
}

/** What the poller of `pollerOf(pins)` reads: from the preset at its
 * repository's root where that is pinned, and otherwise as a pin of a
 * folder of it records. Undefined when none records it. */
function pinnedReads(pins: Pinned[]): PollerReads | undefined {
  const repo = pollerOf(pins);
  const root = pins.find((p) => p.name === repo);
  return root
    ? pollerReadsOf(root.settings)
    : pins.find((p) => p.pollerReads && parseName(p.name).repo === repo)
        ?.pollerReads;
}

/** One line for each setting the organization's poller reads from its own
 * preset that a layer here sets to something else, where that poller starts
 * the builds of the repository with these settings. */
export function neverRead(
  s: Settings,
  r: Resolution,
  pins: Pinned[],
): string[] {
  const reads = s.builds.pollerIn ? pinnedReads(pins) : undefined;
  if (!reads) return [];
  const { board, columns, labels } = s.tickets;
  const ready = columns.ready?.[0] ?? null;
  const never = "never starts a build";
  const poller =
    s.builds.trigger === "own-server"
      ? `the poller ${s.repository.split("/")[0]} hosts`
      : `the poller in ${s.builds.pollerIn}`;
  const all: [string, unknown, unknown, boolean, string][] = [
    [
      "tickets.board",
      board,
      reads.board,
      board === reads.board,
      `reads board ${reads.board}, so a ticket on yours ${never}`,
    ],
    [
      "tickets.columns.ready",
      ready,
      reads.ready,
      ready !== null && sameName(ready, reads.ready ?? ""),
      `reads the column ${reads.ready}, so a ticket in yours ${never}`,
    ],
    [
      "tickets.labels.lunamill",
      labels.lunamill,
      reads.label,
      sameLabel(labels.lunamill, reads.label),
      `looks for the label ${reads.label}, so a ticket with yours ${never}`,
    ],
    [
      "builds.max-per-hour",
      s.builds.maxPerHour,
      reads["max-per-hour"],
      s.builds.maxPerHour === reads["max-per-hour"],
      `uses ${reads["max-per-hour"]}`,
    ],
    [
      "builds.poll-minutes",
      s.builds.pollMinutes,
      reads["poll-minutes"],
      s.builds.pollMinutes === reads["poll-minutes"],
      `runs every ${reads["poll-minutes"]} minutes`,
    ],
  ];
  return all.flatMap(([key, value, theirs, same, says]) => {
    const from = r.sources.get(key)?.from;
    if (!from || theirs === undefined || same) return [];
    const out = `Take the line out${from === OWN ? "" : " of that preset"}`;
    return [
      `${from}: ${key}: is ${value ?? "none"}, but ${poller} ${says}. ${out}, or set builds.trigger to manual`,
    ];
  });
}

/** A key or a value as YAML: plain where it reads back as the same text,
 * quoted as JSON otherwise. */
export const scalar = (v: unknown) =>
  typeof v === "string" &&
  /^[A-Za-z0-9_./][A-Za-z0-9_./ -]*$/.test(v) &&
  !/ $/.test(v) &&
  !/^(true|false|null|yes|no|on|off|~|[-+.\d][\d._eE+-]*)$/i.test(v)
    ? v
    : JSON.stringify(v);

/** js-yaml's `dump` as the lock writes a preset's settings: no line is
 * folded, and nothing is written as a reference to an earlier value. */
export const yamlDump =
  (dump: (v: unknown, o?: object) => string) => (v: unknown) =>
    dump(v, { lineWidth: -1, noRefs: true });

/** The lock's `presets` block. `dump` writes a value as YAML. */
export function pinLines(
  pins: Pinned[],
  dump: (v: unknown) => string,
): string[] {
  if (!pins.length) return ["presets: []"];
  const under = (key: string, lines: string[]) =>
    lines.length
      ? [`    ${key}:`, ...lines.map((l) => `      ${l}`)]
      : [`    ${key}: {}`];
  return [
    "presets:",
    ...pins.flatMap((p) => [
      `  - name: ${scalar(p.name)}`,
      `    commit: ${scalar(p.commit)}`,
      `    poller: ${p.poller}`,
      ...(p.pollerReads
        ? [
            `    poller-reads: # from ${PRESET_FILE} at that commit`,
            ...Object.entries(p.pollerReads).map(
              ([k, v]) => `      ${k}: ${scalar(v)}`,
            ),
          ]
        : []),
      ...under(
        "settings",
        Object.keys(p.settings).length
          ? dump(p.settings).trimEnd().split("\n")
          : [],
      ),
      ...under(
        "files",
        Object.entries(p.files).map(([f, h]) => `${scalar(f)}: ${h}`),
      ),
    ]),
  ];
}

/** A lock's text with `pins` as the presets it pins and everything else
 * as it was, for `lunamill sync` to bring the rest in step with. */
export function withPins(
  text: string | null,
  pins: Pinned[],
  dump: (v: unknown) => string,
): string {
  const block = pinLines(pins, dump);
  const lines = text === null ? [""] : text.split("\n");
  const start = lines.findIndex((l) => /^presets:/.test(l));
  if (start < 0) return [...block, ...lines].join("\n");
  const after = lines.findIndex((l, i) => i > start && /^\S/.test(l));
  return [
    ...lines.slice(0, start),
    ...block,
    ...(after < 0 ? [""] : lines.slice(after)),
  ].join("\n");
}

export type StaleDeps = {
  lock: string | null;
  own: string | null;
  choices: string | null;
  /** The files of the two that differ from the last commit, for naming the
   * one that changed. */
  changed: () => string[];
  load: (t: string) => unknown;
  /** The variables `.npmrc`'s sign-in lines read now. */
  npmrcNames?: string[];
};

/** Why the lock is stale, the first of: missing, unreadable, from an
 * earlier release, a settings file changed, `.npmrc`'s variables changed.
 * Null when it is current. */
export function staleReason(d: StaleDeps): string | null {
  if (d.lock === null) return staleMessages.missing;
  let lock: Lock;
  try {
    lock = readLock(d.lock, d.load);
  } catch {
    return staleMessages.unreadable;
  }
  if (!lock.settings) return staleMessages.earlier;
  if (lock.hash !== settingsHash(d.own, d.choices)) {
    const changed = d.changed();
    const choicesOnly =
      changed.includes(CHOICES_FILE) && !changed.includes(CONFIG_FILE);
    return staleMessages.changed(choicesOnly ? CHOICES_FILE : CONFIG_FILE);
  }
  const names = d.npmrcNames ?? [];
  const refused = names.map(refusal).find((r) => r !== null);
  if (refused) return refused;
  if (names.join("\n") !== lock.npmrcVariables.join("\n"))
    return staleMessages.changed(NPMRC);
  return null;
}
