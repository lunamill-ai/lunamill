import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  commandsIn,
  opener,
  runsIn,
  type Run,
  type Where,
} from "../src/lib/runs.mts";
import type { AgentMeta, TranscriptFile } from "../src/lib/usage.mts";

const REPO = "/work/app";
const where = (over: Partial<Where> = {}): Where => ({
  repo: REPO,
  lunamillSkills: new Set(["lunamill-build", "lunamill-refine"]),
  lunamillAgents: new Set(["lunamill-test-reviewer"]),
  repoAgents: new Set(["docs-reader"]),
  plugins: [
    {
      plugin: "acme",
      marketplace: "official",
      installPath: "/home/me/.claude/plugins/cache/official/acme/1.0.0",
    },
  ],
  ...over,
});

/** A transcript built line by line, one second apart. */
class Transcript {
  private lines: string[] = [];
  private second = 0;
  private n = 0;
  constructor(private start = Date.UTC(2026, 11, 2, 22, 0, 0)) {}

  /** The time of the next entry. */
  get next(): string {
    return new Date(this.start + this.second * 1000).toISOString();
  }

  private push(o: Record<string, unknown>): string {
    const timestamp = this.next;
    this.second++;
    this.lines.push(JSON.stringify({ uuid: `e${this.n++}`, timestamp, ...o }));
    return timestamp;
  }

  private call(name: string, id: string, input: Record<string, unknown>) {
    return this.push({
      type: "assistant",
      message: {
        content: [{ type: "tool_use", id, name, input }],
      },
    });
  }

  private result(id: string, content: string, isError = false) {
    return this.push({
      type: "user",
      message: {
        content: [
          {
            type: "tool_result",
            tool_use_id: id,
            content,
            ...(isError ? { is_error: true } : {}),
          },
        ],
      },
    });
  }

  private loaded(dir: string, text: string, source?: string) {
    return this.push({
      type: "user",
      isMeta: true,
      ...(source ? { sourceToolUseID: source } : {}),
      message: {
        content: [
          {
            type: "text",
            text: `Base directory for this skill: ${dir}\n\n${text}`,
          },
        ],
      },
    });
  }

  /** A `Skill` call that loads the skill from `dir`; its time. */
  skill(
    id: string,
    name: string,
    o: { dir?: string; marked?: boolean } = {},
  ): string {
    const at = this.call("Skill", id, { skill: name });
    this.result(id, `Launching skill: ${name}`);
    this.loaded(
      o.dir ?? `${REPO}/.claude/skills/${name}`,
      o.marked ? `Run lunamill skill end ${name} at the end.` : "Do it.",
      id,
    );
    return at;
  }

  failedSkill(id: string, name: string): string {
    const at = this.call("Skill", id, { skill: name });
    this.result(id, `Unknown skill: ${name}`, true);
    return at;
  }

  /** A `Skill` call whose result is an error, with instructions after it. */
  erroredSkill(id: string, name: string): void {
    this.call("Skill", id, { skill: name });
    this.result(id, "Interrupted", true);
    this.loaded(`${REPO}/.claude/skills/${name}`, "Do it.", id);
  }

  /** A `Skill` call that answers and loads no instructions. */
  emptySkill(id: string, name: string): void {
    this.call("Skill", id, { skill: name });
    this.result(id, `Launching skill: ${name}`);
  }

  /** A skill a person typed; the time of their entry. */
  typed(name: string, o: { dir?: string; marked?: boolean } = {}): string {
    const at = this.push({
      type: "user",
      message: {
        content: `<command-name>/${name}</command-name>\n<command-message>${name}</command-message>`,
      },
    });
    this.loaded(
      o.dir ?? `${REPO}/.claude/skills/${name}`,
      o.marked ? `lunamill skill end ${name}` : "Do it.",
    );
    return at;
  }

  /** A shell command, with its output unless `running`; the call's time. */
  bash(
    id: string,
    command: string,
    output?: string,
    o: { background?: boolean } = {},
  ): string {
    const at = this.call("Bash", id, {
      command,
      ...(o.background ? { run_in_background: true } : {}),
    });
    if (output !== undefined) this.result(id, output);
    return at;
  }

  agent(id: string): string {
    return this.call("Agent", id, { subagent_type: "Explore", prompt: "go" });
  }

  /** A message that came in: a person's, or one marked `isMeta`. */
  message(text = "go on", o: { meta?: boolean } = {}): string {
    return this.push({
      type: "user",
      ...(o.meta ? { isMeta: true } : {}),
      message: { content: text },
    });
  }

  /** A message the owner sent at `timestamp`, as Claude Code copies it to
   * the top of an agent's transcript. */
  forwarded(text: string, timestamp: string): void {
    this.push({
      type: "attachment",
      timestamp,
      attachment: { type: "queued_command", prompt: text, timestamp },
    });
  }

  say(text = "ok"): string {
    return this.push({
      type: "assistant",
      message: { content: [{ type: "text", text }] },
    });
  }

  get text(): string {
    return this.lines.join("\n");
  }
}

const main = (t: Transcript): TranscriptFile => ({
  path: "/p/s.jsonl",
  text: t.text,
  agent: null,
  meta: null,
});
const sub = (
  id: string,
  t: Transcript,
  meta: AgentMeta | null,
): TranscriptFile => ({
  path: `/p/s/subagents/agent-${id}.jsonl`,
  text: t.text,
  agent: id,
  meta,
});

const byRun = (runs: Run[]) => new Map(runs.map((r) => [r.run, r]));
const endOf = (r: Run | undefined) => r?.ends.at(-1) ?? null;

describe("where a run starts", () => {
  it("starts a skill at its Skill call, named by the call, once its instructions load", () => {
    const t = new Transcript();
    const at = t.skill("toolu_s1", "lunamill-refine", { marked: true });
    const [run] = runsIn([main(t)], where());
    expect(run).toEqual({
      run: "toolu_s1",
      kind: "skill",
      name: "lunamill-refine",
      source: "lunamill",
      parent: null,
      at,
      ends: [],
    });
  });

  it("starts a skill a person typed at their entry, by its ID", () => {
    const t = new Transcript();
    const at = t.typed("ticket-order");
    expect(runsIn([main(t)], where())).toMatchObject([
      { run: "e0", name: "ticket-order", source: "repository", at },
    ]);
  });

  it("starts no run for a Skill call that failed, or that loaded nothing", () => {
    const t = new Transcript();
    t.failedSkill("toolu_x", "nope");
    t.bash("toolu_b", "ls", "a");
    expect(runsIn([main(t)], where())).toEqual([]);
  });

  it("starts no run for a Skill call whose result is an error, though instructions follow it", () => {
    const t = new Transcript();
    t.erroredSkill("toolu_x", "lint");
    expect(runsIn([main(t)], where())).toEqual([]);
  });

  it("starts no run for a Skill call that answers and loads no instructions", () => {
    const t = new Transcript();
    t.emptySkill("toolu_x", "lint");
    t.bash("toolu_b", "ls", "a");
    expect(runsIn([main(t)], where())).toEqual([]);
  });

  it("starts an agent at its transcript's first entry, named by its type, and ends it exactly at its last", () => {
    const t = new Transcript();
    t.agent("toolu_a1");
    const a = new Transcript(Date.UTC(2026, 11, 2, 22, 0, 5));
    const first = a.say();
    a.say();
    const last = a.say();
    const runs = runsIn(
      [
        main(t),
        sub("x1", a, {
          agentType: "Explore",
          isBuiltIn: true,
          toolUseId: "toolu_a1",
        }),
      ],
      where(),
    );
    expect(runs).toEqual([
      {
        run: "toolu_a1",
        kind: "agent",
        name: "Explore",
        source: "built-in",
        parent: null,
        at: first,
        ends: [{ at: last, ended: "exact" }],
      },
    ]);
  });

  it("starts an agent when it began, not at a message sent before it that its transcript opens with", () => {
    const a = new Transcript(Date.UTC(2026, 11, 2, 22, 0, 5));
    a.forwarded("Picks stand", "2026-12-02T16:30:00.000Z");
    const first = a.message("Look it up");
    const last = a.say();

    const [run] = runsIn(
      [sub("x1", a, { agentType: "Explore", toolUseId: "toolu_a1" })],
      where(),
    );
    expect(run).toMatchObject({
      at: first,
      ends: [{ at: last, ended: "exact" }],
    });
  });
});

describe("where a run comes from", () => {
  const skillFrom = (dir: string, name: string) => {
    const t = new Transcript();
    t.skill("toolu_s", name, { dir });
    return runsIn([main(t)], where())[0]!;
  };

  it("is lunamill for one of Lunamill's own in the repository, and repository for any other there", () => {
    expect(
      skillFrom(`${REPO}/.claude/skills/lunamill-build`, "lunamill-build"),
    ).toMatchObject({ source: "lunamill", name: "lunamill-build" });
    expect(skillFrom(`${REPO}/.claude/skills/deploy`, "deploy")).toMatchObject({
      source: "repository",
      name: "deploy",
    });
  });

  it("is plugin, named plugin:skill, for a skill an allowed plugin installed", () => {
    expect(
      skillFrom(
        "/home/me/.claude/plugins/cache/official/acme/1.0.0/skills/lint",
        "acme:lint",
      ),
    ).toMatchObject({ source: "plugin", name: "acme:lint" });
  });

  it("names an allowed plugin's skill plugin:skill when it was called by its bare name", () => {
    expect(
      skillFrom(
        "/home/me/.claude/plugins/cache/official/acme/1.0.0/skills/lint",
        "lint",
      ),
    ).toMatchObject({ source: "plugin", name: "acme:lint" });
  });

  it("is built-in for a skill from a bundled-skills folder", () => {
    expect(
      skillFrom("/opt/claude/bundled-skills/dataviz", "dataviz"),
    ).toMatchObject({ source: "built-in", name: "dataviz" });
  });

  it("is personal, with no name, anywhere else", () => {
    const run = skillFrom("/home/me/.claude/skills/client-x", "client-x");
    expect(run.source).toBe("personal");
    expect(run).not.toHaveProperty("name");
  });

  const agentFrom = (meta: AgentMeta | null) => {
    const a = new Transcript();
    a.say();
    return runsIn([sub("x1", a, meta)], where())[0]!;
  };

  it.each<[string, AgentMeta, string]>([
    [
      "one of Lunamill's agents",
      { agentType: "lunamill-test-reviewer", isBuiltIn: false },
      "lunamill",
    ],
    [
      "the repository's own",
      { agentType: "docs-reader", isBuiltIn: false },
      "repository",
    ],
    [
      "one marked built in",
      { agentType: "Explore", isBuiltIn: true },
      "built-in",
    ],
    [
      "the coding agent's own with no isBuiltIn",
      { agentType: "general-purpose" },
      "built-in",
    ],
    [
      "an allowed plugin's",
      { agentType: "acme:checker", isBuiltIn: false },
      "plugin",
    ],
  ])("gives %s its source", (_, meta, source) => {
    expect(agentFrom(meta)).toMatchObject({ source, name: meta.agentType });
  });

  it.each([
    "general-purpose",
    "Explore",
    "Plan",
    "fork",
    "web-fetch",
    "claude-code-guide",
    "statusline-setup",
  ])(
    "is built-in for the coding agent's own %s with no isBuiltIn",
    (agentType) => {
      expect(agentFrom({ agentType })).toMatchObject({
        source: "built-in",
        name: agentType,
      });
    },
  );

  it("is personal for an agent with one of those names that is marked not built in", () => {
    const run = agentFrom({ agentType: "Explore", isBuiltIn: false });
    expect(run.source).toBe("personal");
    expect(run.name).toBeUndefined();
  });

  it.each<[string, AgentMeta | null]>([
    ["an unknown agent", { agentType: "mine", isBuiltIn: false }],
    [
      "a plugin agent from no allowed marketplace",
      { agentType: "other:checker", isBuiltIn: false },
    ],
    ["an agent with no .meta.json", null],
  ])("sends %s as personal, with no name", (_, meta) => {
    const run = agentFrom(meta);
    expect(run.source).toBe("personal");
    expect(run).not.toHaveProperty("name");
  });

  it("runs an agent with no .meta.json under its own ID", () => {
    expect(agentFrom(null).run).toBe("agent:x1");
  });

  it("is personal for a plugin agent two allowed marketplaces install", () => {
    const a = new Transcript();
    a.say();
    const plugins = [
      { plugin: "acme", marketplace: "one", installPath: "/a" },
      { plugin: "acme", marketplace: "two", installPath: "/b" },
    ];
    const [run] = runsIn(
      [sub("x1", a, { agentType: "acme:checker", isBuiltIn: false })],
      where({ plugins }),
    );
    expect(run!.source).toBe("personal");
  });
});

describe("where a skill ends", () => {
  it("ends a marked skill at its end mark's call, and what is open inside it there too, by rule", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.skill("toolu_d", "deploy-preview", { marked: true });
    const mark = t.bash(
      "toolu_m",
      "lunamill skill end lunamill-build && lunamill pr cost 3",
      "ended lunamill-build\nposted",
    );
    const runs = byRun(runsIn([main(t)], where()));
    expect(endOf(runs.get("toolu_b"))).toEqual({
      at: mark,
      ended: "skill-end",
    });
    expect(endOf(runs.get("toolu_d"))).toEqual({ at: mark, ended: "rule" });
  });

  it("counts an end mark from its call while the command is still running", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    const mark = t.bash(
      "toolu_m",
      "lunamill skill end lunamill-build && lunamill pr cost 3",
    );
    expect(endOf(runsIn([main(t)], where())[0])).toEqual({
      at: mark,
      ended: "skill-end",
    });
  });

  it("does not count an end mark whose result does not say it ended", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.bash(
      "toolu_m",
      "lunamill skill end lunamill-build",
      'Lunamill has no command "skill end".',
    );
    expect(runsIn([main(t)], where())[0]!.ends).toEqual([]);
  });

  it.each([
    [
      'grep "lunamill skill end lunamill-build" SKILL.md',
      "Run lunamill skill end lunamill-build at the end.",
    ],
    [
      "echo 'x; lunamill skill end lunamill-build'",
      "x; lunamill skill end lunamill-build",
    ],
    [
      "cat skills/lunamill skill end lunamill-build",
      "cat: skills/lunamill: No such file or directory",
    ],
  ])(
    "does not count a command that only mentions it: %s",
    (command, output) => {
      for (const result of [output, undefined]) {
        const t = new Transcript();
        t.skill("toolu_b", "lunamill-build", { marked: true });
        t.bash("toolu_m", command, result);
        expect(runsIn([main(t)], where())[0]!.ends).toEqual([]);
      }
    },
  );

  it.each([
    ["typed through node", "node bin/lunamill.js skill end lunamill-build"],
    [
      "with a redirect after the name",
      "lunamill skill end lunamill-build 2>&1",
    ],
    [
      "after a here-document",
      "cat > notes.md <<'EOF'\nit's done\nEOF\nlunamill skill end lunamill-build",
    ],
    ["with its name in a variable", 'lunamill skill end "$SKILL"'],
  ])("counts an end mark %s, by the line its result holds", (_, command) => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    const mark = t.bash("toolu_m", command, "ended lunamill-build");
    expect(endOf(runsIn([main(t)], where())[0])).toEqual({
      at: mark,
      ended: "skill-end",
    });
  });

  it("counts a mark for each line a result holds", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.skill("toolu_t", "lunamill-trace", { marked: true });
    const mark = t.bash(
      "toolu_m",
      "node bin/lunamill.js skill end lunamill-trace && node bin/lunamill.js skill end lunamill-build",
      "ended lunamill-trace\nended lunamill-build",
    );
    const runs = byRun(runsIn([main(t)], where()));
    for (const id of ["toolu_b", "toolu_t"])
      expect(endOf(runs.get(id))).toEqual({ at: mark, ended: "skill-end" });
  });

  it.each(["2>&1", ">/dev/null", "> /dev/null"])(
    "counts an end mark with no result yet, and a redirect %s after the name, from its command",
    (redirect) => {
      const t = new Transcript();
      t.skill("toolu_b", "lunamill-build", { marked: true });
      const mark = t.bash(
        "toolu_m",
        `lunamill skill end lunamill-build ${redirect}`,
      );
      expect(endOf(runsIn([main(t)], where())[0])).toEqual({
        at: mark,
        ended: "skill-end",
      });
    },
  );

  it("does not count an end mark typed through node from its command alone, with no result yet", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.bash("toolu_m", "node bin/lunamill.js skill end lunamill-build");
    expect(runsIn([main(t)], where())[0]!.ends).toEqual([]);
  });

  it("counts a background end mark from its command, not the notice in its result", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    const mark = t.bash(
      "toolu_m",
      "lunamill skill end lunamill-build && lunamill pr watch 7",
      "Command running in background with ID: b1",
      { background: true },
    );
    expect(endOf(runsIn([main(t)], where())[0])).toEqual({
      at: mark,
      ended: "skill-end",
    });
  });

  it.each(['grep -c "ended lunamill-build" log.txt', "cat log.txt"])(
    "does not count a command without the words skill end, whatever it prints: %s",
    (command) => {
      const t = new Transcript();
      t.skill("toolu_b", "lunamill-build", { marked: true });
      t.bash("toolu_m", command, "ended lunamill-build");
      expect(runsIn([main(t)], where())[0]!.ends).toEqual([]);
    },
  );

  it.each(["&&", "||", ";", "|", "\n"])(
    "counts an end mark after %j",
    (sep) => {
      const t = new Transcript();
      t.skill("toolu_b", "lunamill-build", { marked: true });
      const mark = t.bash(
        "toolu_m",
        `true ${sep} lunamill skill end lunamill-build`,
        "ended lunamill-build",
      );
      expect(endOf(runsIn([main(t)], where())[0])).toEqual({
        at: mark,
        ended: "skill-end",
      });
    },
  );

  it("ends the innermost open run of the name when two are open", () => {
    const t = new Transcript();
    t.skill("toolu_1", "lunamill-build", { marked: true });
    t.skill("toolu_2", "deploy", { marked: true });
    t.skill("toolu_3", "deploy", { marked: true });
    t.bash("toolu_m", "lunamill skill end deploy", "ended deploy");
    const runs = byRun(runsIn([main(t)], where()));
    expect(endOf(runs.get("toolu_3"))?.ended).toBe("skill-end");
    // The second run of a marked skill ended the first.
    expect(endOf(runs.get("toolu_2"))?.ended).toBe("rule");
    expect(runs.get("toolu_1")!.ends).toEqual([]);
  });

  it("ends a marked skill when the same skill starts again", () => {
    const t = new Transcript();
    t.skill("toolu_1", "lunamill-build", { marked: true });
    const again = t.skill("toolu_2", "lunamill-build", { marked: true });
    expect(endOf(byRun(runsIn([main(t)], where())).get("toolu_1"))).toEqual({
      at: again,
      ended: "rule",
    });
  });

  it("ignores an end mark naming no skill", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.bash("toolu_m", "lunamill skill end nothing-open", "ended nothing-open");
    expect(runsIn([main(t)], where())[0]!.ends).toEqual([]);
  });

  it("ends an unmarked skill at the next lunamill command, or the next skill, by rule", () => {
    const t = new Transcript();
    t.skill("toolu_d", "dataviz", { dir: "/opt/bundled-skills/dataviz" });
    t.bash("toolu_ls", "ls", "a");
    const gate = t.bash("toolu_g", "cd app && lunamill gate", "ok");
    t.skill("toolu_x", "lint");
    const next = t.skill("toolu_y", "format");
    const runs = byRun(runsIn([main(t)], where()));
    expect(endOf(runs.get("toolu_d"))).toEqual({ at: gate, ended: "rule" });
    expect(endOf(runs.get("toolu_x"))).toEqual({ at: next, ended: "rule" });
  });

  it("keeps one of Lunamill's own skills open past a lunamill command when the copy that loaded holds no end mark", () => {
    const t = new Transcript();
    t.skill("toolu_r", "lunamill-refine");
    t.bash("toolu_p", "lunamill plugins refiner", "none");
    expect(runsIn([main(t)], where())[0]!.ends).toEqual([]);
  });

  it("moves an unmarked skill's end to a later end mark naming it", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.skill("toolu_p", "acme-builder");
    t.bash("toolu_g", "lunamill gate", "ok");
    const mark = t.bash(
      "toolu_m",
      "lunamill skill end acme-builder && lunamill gate",
      "ended acme-builder\nok",
    );
    const runs = byRun(runsIn([main(t)], where()));
    expect(endOf(runs.get("toolu_p"))).toEqual({
      at: mark,
      ended: "skill-end",
    });
    expect(runs.get("toolu_b")!.ends).toEqual([]);
  });

  it("moves the end of the latest run of that name only, when another started since", () => {
    const t = new Transcript();
    t.skill("toolu_p", "lint");
    const gate = t.bash("toolu_g", "lunamill gate", "ok");
    t.skill("toolu_p2", "lint");
    t.bash("toolu_g2", "lunamill gate", "ok");
    const mark = t.bash("toolu_m", "lunamill skill end lint", "ended lint");
    const runs = byRun(runsIn([main(t)], where()));
    expect(runs.get("toolu_p")!.ends).toEqual([{ at: gate, ended: "rule" }]);
    expect(runs.get("toolu_p2")!.ends).toEqual([
      { at: mark, ended: "skill-end" },
    ]);
  });

  it("ends every unmarked skill when a person types a skill, and leaves marked ones open", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.skill("toolu_d", "dataviz");
    const typed = t.typed("ticket-order");
    const runs = byRun(runsIn([main(t)], where()));
    expect(endOf(runs.get("toolu_d"))).toEqual({ at: typed, ended: "rule" });
    expect(runs.get("toolu_b")!.ends).toEqual([]);
  });

  it.each(["lunamill ticket claim 13", "lunamill ticket refining 13"])(
    "starts new work at %s: the skill running it has no parent, and what was open before it ends at its start",
    (command) => {
      const t = new Transcript();
      t.skill("toolu_r", "lunamill-refine", { marked: true });
      const b = t.skill("toolu_b", "lunamill-build", { marked: true });
      t.agent("toolu_a");
      t.bash("toolu_c", command, "ok");
      const runs = byRun(runsIn([main(t)], where()));
      expect(runs.get("toolu_b")!.parent).toBeNull();
      expect(runs.get("toolu_b")!.ends).toEqual([]);
      expect(endOf(runs.get("toolu_r"))).toEqual({ at: b, ended: "rule" });
    },
  );

  it("moves a marked skill's end to a second end mark naming it", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.bash(
      "toolu_m1",
      "lunamill skill end lunamill-build",
      "ended lunamill-build",
    );
    const second = t.bash(
      "toolu_m2",
      "lunamill skill end lunamill-build && lunamill pr cost 7",
      "ended lunamill-build\nposted",
    );
    expect(runsIn([main(t)], where())[0]!.ends).toEqual([
      { at: second, ended: "skill-end" },
    ]);
  });

  it("leaves a skill open at a command's send, and ends it at the session's last entry when the session has ended", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    const last = t.say();
    expect(runsIn([main(t)], where())[0]!.ends).toEqual([]);
    expect(runsIn([main(t)], where({ final: true }))[0]!.ends).toEqual([
      { at: last, ended: "rule" },
    ]);
  });

  it("ends a cloud run's own skill with the session, exactly, even after its end mark", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.bash(
      "toolu_m",
      "lunamill skill end lunamill-build && lunamill pr open",
      "ended lunamill-build",
    );
    const last = t.say("done");
    const [run] = runsIn(
      [main(t)],
      where({ cloudSkill: "lunamill-build", final: true }),
    );
    expect(run!.ends).toEqual([{ at: last, ended: "exact" }]);
  });
  it("ends the first run of a cloud run's own skill with the session, and a later run of it as any other", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.skill("toolu_b2", "lunamill-build", { marked: true });
    const mark = t.bash(
      "toolu_m",
      "lunamill skill end lunamill-build",
      "ended lunamill-build",
    );
    const last = t.say("done");
    const runs = byRun(
      runsIn([main(t)], where({ cloudSkill: "lunamill-build", final: true })),
    );
    expect(runs.get("toolu_b")!.ends).toEqual([{ at: last, ended: "exact" }]);
    expect(runs.get("toolu_b2")!.ends).toEqual([
      { at: mark, ended: "skill-end" },
    ]);
  });
});

describe("the skill that started a stage", () => {
  const before = (t: Transcript) =>
    new Date(Date.parse(t.next) - 1).toISOString();

  it("is the innermost skill open, when it started after the clock and no message came in since", () => {
    const t = new Transcript();
    const since = before(t);
    t.skill("toolu_r", "lunamill-refine", { marked: true });
    const at = t.skill("toolu_b", "lunamill-build", { marked: true });
    t.bash("toolu_v", "lunamill ticket view 7", "#7");
    t.message("<system-reminder>x</system-reminder>", { meta: true });
    expect(opener([main(t)], where(), since)).toBe(at);
  });

  it("is a skill a person typed, from their entry", () => {
    const t = new Transcript();
    const since = before(t);
    const at = t.typed("lunamill-build", { marked: true });
    expect(opener([main(t)], where(), since)).toBe(at);
  });

  it("is none when the skill started at or before the clock's start", () => {
    const t = new Transcript();
    const at = t.skill("toolu_b", "lunamill-build", { marked: true });
    t.say();
    expect(opener([main(t)], where(), at)).toBeNull();
  });

  it("is none when a message came in after the skill started", () => {
    const t = new Transcript();
    const since = before(t);
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.message("now refine 9");
    expect(opener([main(t)], where(), since)).toBeNull();
  });

  it("is none when no skill is open", () => {
    const t = new Transcript();
    const since = before(t);
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.bash(
      "toolu_m",
      "lunamill skill end lunamill-build",
      "ended lunamill-build",
    );
    expect(opener([main(t)], where(), since)).toBeNull();
  });

  it("is not a skill an agent started", () => {
    const t = new Transcript();
    const since = before(t);
    const a = new Transcript(Date.parse(t.next));
    a.skill("toolu_s", "lunamill-build", { marked: true });
    expect(
      opener(
        [main(t), sub("a1", a, { agentType: "Explore", toolUseId: "toolu_a" })],
        where(),
        since,
      ),
    ).toBeNull();
  });
});

describe("what a run ran inside", () => {
  it("nests a skill under the innermost open marked skill, and under nothing with none open", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.skill("toolu_d", "dataviz");
    t.skill("toolu_e", "deploy");
    const runs = byRun(runsIn([main(t)], where()));
    expect(runs.get("toolu_d")!.parent).toBe("toolu_b");
    // dataviz is unmarked: deploy nests under the build, not under it.
    expect(runs.get("toolu_e")!.parent).toBe("toolu_b");
    const u = new Transcript();
    u.skill("toolu_x", "lint");
    expect(runsIn([main(u)], where())[0]!.parent).toBeNull();
  });

  it("nests an agent under the innermost skill open where it was called, marked or not", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.skill("toolu_d", "dataviz");
    t.agent("toolu_a");
    const a = new Transcript(Date.UTC(2026, 11, 2, 22, 1, 0));
    a.say();
    const runs = byRun(
      runsIn(
        [main(t), sub("x", a, { agentType: "Explore", toolUseId: "toolu_a" })],
        where(),
      ),
    );
    expect(runs.get("toolu_a")!.parent).toBe("toolu_d");
  });

  it("nests an agent under the agent that called it with no skill open", () => {
    const t = new Transcript();
    t.agent("toolu_a");
    const a = new Transcript(Date.UTC(2026, 11, 2, 23, 0, 0));
    a.agent("toolu_a2");
    const a2 = new Transcript(Date.UTC(2026, 11, 2, 23, 5, 0));
    a2.say();
    const runs = byRun(
      runsIn(
        [
          main(t),
          sub("x", a, { agentType: "Explore", toolUseId: "toolu_a" }),
          sub("y", a2, { agentType: "Plan", toolUseId: "toolu_a2" }),
        ],
        where(),
      ),
    );
    expect(runs.get("toolu_a")!.parent).toBeNull();
    expect(runs.get("toolu_a2")!.parent).toBe("toolu_a");
  });

  it("nests a skill or agent an agent started under that agent, and keeps a background agent's parent after its skill ends", () => {
    const t = new Transcript();
    t.skill("toolu_b", "lunamill-build", { marked: true });
    t.agent("toolu_a");
    t.bash(
      "toolu_m",
      "lunamill skill end lunamill-build",
      "ended lunamill-build",
    );
    const a = new Transcript(Date.UTC(2026, 11, 2, 23, 0, 0));
    a.skill("toolu_s", "lint");
    a.agent("toolu_a2");
    const a2 = new Transcript(Date.UTC(2026, 11, 2, 23, 5, 0));
    a2.say();
    const runs = byRun(
      runsIn(
        [
          main(t),
          sub("x", a, { agentType: "Explore", toolUseId: "toolu_a" }),
          sub("y", a2, { agentType: "Plan", toolUseId: "toolu_a2" }),
        ],
        where(),
      ),
    );
    expect(runs.get("toolu_a")!.parent).toBe("toolu_b");
    // The agent outlives the build that launched it.
    expect(Date.parse(endOf(runs.get("toolu_a"))!.at)).toBeGreaterThan(
      Date.parse(endOf(runs.get("toolu_b"))!.at),
    );
    expect(runs.get("toolu_s")!.parent).toBe("toolu_a");
    expect(runs.get("toolu_a2")!.parent).toBe("toolu_s");
  });
});

describe("commandsIn", () => {
  it("splits at separators outside quotes, and marks a quoted word", () => {
    expect(commandsIn(`a "b && c" && d; e | f || g\nh`)).toEqual([
      ["a", "\0b && c"],
      ["d"],
      ["e"],
      ["f"],
      ["g"],
      ["h"],
    ]);
  });
});

describe("the end mark in each skill's text", () => {
  const ROOT = join(import.meta.dirname, "..");
  const skills = [
    ...readdirSync(join(ROOT, "skills")).map((n) => join("skills", n)),
    ".claude/skills/dx-first",
    ".claude/skills/ticket-order",
  ].filter((dir) => existsSync(join(ROOT, dir, "SKILL.md")));
  /** Each command the skill's text shows, in a code block or a code span. */
  const shown = (text: string) =>
    [...text.matchAll(/```(?:bash|sh)\n([\s\S]*?)```|`([^`\n]+)`/g)].flatMap(
      (m) => commandsIn((m[1] ?? m[2]!).replace(/^\s+/gm, "")),
    );

  it("finds Lunamill's skills and this repository's own", () => {
    expect(skills).toEqual(
      expect.arrayContaining([
        "skills/lunamill-build",
        ".claude/skills/dx-first",
        ".claude/skills/ticket-order",
      ]),
    );
  });

  it.each(skills)("%s runs lunamill skill end with its own name", (dir) => {
    const text = readFileSync(join(ROOT, dir, "SKILL.md"), "utf8");
    const name = /^name: (.+)$/m.exec(text)![1]!.trim();

    expect(
      shown(text).filter(
        (c) => c.slice(0, 3).join(" ") === "lunamill skill end",
      ),
    ).toContainEqual(["lunamill", "skill", "end", name]);
  });

  it("notes a build's cost behind its end mark, once the pull request is marked ready", () => {
    const text = readFileSync(
      join(ROOT, "skills/lunamill-build/SKILL.md"),
      "utf8",
    );
    const block = [...text.matchAll(/```bash\n([\s\S]*?)```/g)]
      .map((m) => m[1]!)
      .find((b) => b.includes("lunamill pr ready PR"))!;

    expect(
      block
        .trim()
        .split("\n")
        .map((l) => l.split("#")[0]!.trim()),
    ).toEqual([
      "lunamill pr wait-checks PR",
      "lunamill pr ready PR",
      "lunamill skill end lunamill-build && lunamill pr cost PR",
    ]);
  });
});
