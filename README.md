# Agent development squad — v0.4

A template repository. Point `/squad` at a repo, give it a sketch, and a seven-role agent pipeline
turns it into a deployed application.

Intake is whatever you have: a repo, a design, a brief, a sketch and a voice note, or one line
naming an idea. A kickoff interview reads it, then asks you the rest one question at a time, each
on a card with a recommended answer. Output is a running app with a
binding technical contract, a test suite generated from that contract, a security review and a
deploy record.

---

## Using it

`/squad` is the only way in. The template's own "Use this template" button makes a fork that records
no version, cannot upgrade and never sends its learnings back, so it is not used.

1. **New app:** create an empty private GitHub repo and open it in a local Claude Code session: a
   local thread in a Claude project, with Worktree on, or a terminal. **Existing app:** open its
   repo the same way, with a clean working tree. Never a cloud thread: it runs none of the repo's
   hooks, so the squad checks would block nothing.
2. Run `/squad`. It stamps the pipeline into `.squad/` at the current release, installs the git
   guard and the squad checks, and commits them. Restart the session so the hooks load.
3. **New app:** give it whatever you have, down to a single line naming the idea. **Existing app:**
   it surveys the code first. Either way the kickoff interview reads what exists, then asks only
   what it cannot answer, one card at a time. Scope, out of scope, whether this needs to be software
   at all, its format, the design round, voice, banned words and figure sources are asked every
   time. From a bare idea it starts with the problem, the user and the one number that should move,
   and drafts every answer for you to confirm.
4. It runs. It pings you only when a halt trigger fires.
5. After the build, `/squad port` sends that repo's new learnings back here.

**Briefing a build that has a design** (WW-1). Name the design of record once, in one line, and
point every later message at that line:

```
Design of record: Figma <key>, page "<name>" (<date>), plus route pages <list>.
design.md must index exactly this.
```

An addendum restates that line unchanged, or says "Design of record unchanged". It never names a
different page. When you draw a new round, say so in the brief and ask for a re-index before any
screen is built.

```
your-app/                      the host repo
├── .squad/                    the pipeline, stamped at a pinned version
│   ├── CLAUDE.md              Orchestrator brief — run order, halt triggers, caps
│   ├── LEARNINGS.md           Why each version differs from the last
│   ├── VERSION                template, ref, commit and stamp time
│   ├── agents/                One file per role, plus _common.md, which every stage loads
│   │   ├── surveyor.md        0.25 · brownfield audit
│   │   ├── preflight.md       0.5  · tooling probe
│   │   ├── architect.md       1    · the binding contract
│   │   ├── architect.brownfield.md   brownfield-only Architect rules
│   │   ├── copywriter.md      1.5  · every string, figures marked
│   │   ├── designer.md        2    · UI, tokens, components, motion
│   │   ├── engineer.md        3    · implementation
│   │   ├── qa.md              4    · tests generated from the contract
│   │   ├── security.md        5a/5b · pre- and post-deploy
│   │   ├── devops.md          6    · deploy and rollback
│   │   └── retro.md           7    · writes learnings back
│   ├── skills/                Invoked by path during a build, never auto-triggered
│   ├── checks/                the squad checks: a hook that blocks a broken rule, and its tests
│   ├── state/                 tasks.md template; <build-name>.md while a build runs
│   └── builds/<build-name>/   One folder per build — the audit trail
├── .claude/hooks/             the git guard
├── .claude/agents/            squad-<role>.md: one subagent per stage, each with its default model
├── docs/adr/                  decisions the Architect records
└── …                          the app itself
```

The template repository also holds `BLUEPRINT.md`, `PRIOR-ART.md` and `GLOSSARY.md`. No stage
loads them, so `/squad` does not stamp them.

---

## The three ideas it runs on

**The contract binds.** Stage 1 produces exact schema, exact routes, exact function signatures.
Every later stage is held to it, and inference is banned as a way to resolve ambiguity — an
Engineer who is unsure asks the Architect rather than guessing.

**Narrow context per stage.** Each stage runs as its own subagent, loaded with that agent's file,
the shared rules in `agents/_common.md`, the contract files that stage names and the state file.
Never the whole repo. It keeps each agent sharp and cheap. One tier runs on the most capable
model, and it is the Orchestrator, which plans and reviews every stage's output at its gate. Every
stage runs a tier below it, on the model its row in the build's model table names (*Models* in
`CLAUDE.md`), and a check refuses a stage fired any other way.

**Loops are capped, and state lives in a file.** Every fix loop has an iteration limit, and hitting
it halts with full context rather than retrying forever. Progress lives in the build's own
`state/<build-name>.md`, so a run survives a dropped session, a model swap or a restart.

---

## What v0.4 changed

No build drove v0.4. An audit of the template found 2,325 lines of stage files with 10 rule sets
repeated across 3 to 8 files, one of them already drifted. v0.4 makes each stage read less and
makes the rules agents skipped impossible to skip.

**The contract is a folder.** One file per part: spec, bindings, data model, API, platform,
amendments. Each stage names the files it loads, so the Designer reads 2 of them, not all 6.

**Shared rules live once.** `agents/_common.md` loads with every stage and holds what was copied
into many: what counts as a loop iteration, how a fact is known, the test target.

**Rules that broke before are now blocked.** A hook runs before every tool call and refuses a
malformed state file, a Designer starting on unverified figures, an Engineer starting while the
contract, copy and design disagree, a push to `main` with an amendment unbuilt, and a commit under
a running stage. Only Joel can waive one, per build. The checks have tests, run in CI.

**Motion and accessibility.** The Designer specifies hover tones, a delayed spinner and quick
entrances within fixed limits; QA measures them, and runs axe on every screen.

---

## What v0.3 changed

v0.2 then ran on three more apps, two of them brownfield builds through `/squad`, and their
learnings piled up on three branches unapplied. v0.3 consolidates all 51 into
[LEARNINGS.md](LEARNINGS.md), under IDs by app, and applies every one. The load-bearing ones:

**Every screen is compared with its drawing.** A build passed every test and shipped the wrong
navigation shell, because no stage looked at a screen. The Designer now indexes a frame per
surface, and the Engineer and QA each check the built screen against it.

**Nothing tests on production.** The contract names a test target that is never the project
production reads, and previews point at it too.

**The contract binds how state comes to exist.** A writers table names what creates, changes and
ends every table and column; one build could manage clients it had no way to create.

**Evidence has to be able to fail.** A test counts only once seen red, a smoke check is shown
failing on the previous deployment, and a privilege is proven by attempting the write.

**One state file per build, and learnings go home.** Each build keeps its own state file, and
`/squad port` carries a host run's learnings back to this template, with a gap row for each.

---

## What v0.2 changed

v0.1 shipped a real application end to end and produced a list of defects in itself. All of them
are in [LEARNINGS.md](LEARNINGS.md) with evidence. The load-bearing ones:

**Flow bindings are mandatory.** v0.1's contract described flows in prose and routes in tables.
Prose is not testable, so QA tested the tables — every route responded, every screen rendered, 31
tests passed, and the deployed app could not create a quote, because nothing wired the button to
the route. The contract now binds flow → screen → control → route → post-condition as a table QA
can drive.

**Preflight runs before the Architect.** v0.1 discovered missing tooling at the moment each stage
needed it. Preflight probes it in seconds and records plan tiers, because a service's plan changes
what later stages can do.

**Caps count code defects, not environmental ones.** Two of v0.1's fix-loop failures were stale
builds, not bugs. A cap that counts those escalates working builds.

**Security runs twice.** Its first-pass tool is hosted-only and Stage 5 is pre-deploy. Those facts
are incompatible, so the stage splits either side of the deploy.

**Silent passing is banned.** An absent tool and a clean tool look identical, and that fails toward
a false pass. Every check now reports what it ran, not only what it found.

---

## Default stack

Next.js on Vercel, Supabase for database, auth and storage, 21st.dev for components in production
mode. Deviating requires an escalation trigger to have fired and a written justification — see
`skills/stack-decision.md`.
