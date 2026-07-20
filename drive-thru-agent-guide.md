# Drive-Through Order-Taking Voice Agent — Build Guide (Node.js)

A step-by-step path for the Week 2 required build. This is a **map, not a solution**: each step tells you what to build, what to read, and gives hints — but you write the code. No copy-paste implementations here on purpose.

**The build (from the curriculum):** a drive-through order-taking voice agent with a menu exposed as function tools (add item, modify, total), graceful interruption/barge-in handling, and models via LiveKit Inference. Then deploy it and order lunch from it through the **web Agent Console**.

> **"Console" clarification:** "through the console" means the **web Agent Console** in the Cloud dashboard (Launch Console → Start a session → mic), *not* a CLI command and *not* `console` startup mode. `console` mode is Python-only; on Node.js you run `lk agent dev` (or deploy) and talk to the agent from the web console. Agent Console needs Node.js Agents SDK ≥ 1.2.4.

---

## Definition of done

Work toward the buddy-review bar, plus this build's specifics:

- [ ] Agent runs and takes a spoken order end-to-end.
- [ ] Three working tools: add item, modify item, get total.
- [ ] Order state persists across turns (adding a second item remembers the first).
- [ ] Barge-in works: I can interrupt the agent mid-sentence and it stops.
- [ ] A mutating tool (e.g. placing/confirming an order) is *not* left half-done when I interrupt.
- [ ] STT / LLM / TTS all go through Inference, and I can swap one by changing a descriptor string.
- [ ] Deployed to Cloud and I ordered lunch from the Agent Console.

---

## Phase 0 — Scaffold

**Do:** Create the project from the Node.js starter template with the CLI, install deps, and confirm it runs before you change anything.

- Requirements & CLI setup, and the `lk agent init … --template agent-starter-node` flow: https://docs.livekit.io/agents/start/voice-ai
- Node.js starter template (README has the same steps if you prefer "Use this template" on GitHub): https://github.com/livekit-examples/agent-starter-node

**Hints:**
- Node ≥ 20 and pnpm ≥ 10.15.0. The CLI writes your `.env.local` for you during init.
- Get the stock assistant answering in `dev` mode first. Don't touch the menu until the plain agent works — you want a known-good baseline to diff against.
- Note the **agent name** the init step sets (default `my-agent`). You'll need to type that exact name into the Agent Console later.

---

## Phase 1 — Understand the moving parts (read before you build)

You'll go faster if you can picture the loop before writing tools. Skim these; you don't need to memorize them.

- **Agent anatomy** — `AgentSession`, the `Agent` (instructions/persona), the worker/entry point: https://docs.livekit.io/agents/logic/sessions
- **Pipeline: chained vs realtime** — you want the **STT-LLM-TTS chained** pipeline here (you need discrete tool-call turns and per-stage control): https://docs.livekit.io/agents/models/pipelines
- **Pipeline nodes & lifecycle hooks** — where the greeting and turn boundaries live (`on_enter`, the STT/LLM/TTS nodes): https://docs.livekit.io/agents/logic/nodes

**Mental model to hold:** STT turns speech into a transcript, the LLM decides *which tool to call with what arguments*, the framework validates those arguments and runs your tool, your tool mutates the order and returns a short string, then the LLM speaks a confirmation via TTS. You are not parsing text yourself — the LLM does the unstructured→structured step.

---

## Phase 2 — Design the menu and the order state

Before tools, decide your data shapes. This is design work, not LiveKit-specific.

**Do:**
- Define a small menu (5–8 items is plenty) with names, prices, and maybe sizes/modifiers.
- Decide the shape of an "order" — a list of line items, each with an id, item name, quantity, and options.
- Decide *where the order lives*. It should be session-scoped state that every tool can read and mutate, not a module global.

**Read:**
- **RunContext / userdata & state within a session** — how a tool reaches shared, per-session state: https://docs.livekit.io/agents/logic/tools/definition (see the RunContext section) and https://docs.livekit.io/agents/logic/workflows

**Hints:**
- Put the order object on the session's user data and read it back inside each tool through the run context passed to your tool's `execute`. That's what keeps state coherent across turns without globals.
- Give each line item a stable id at add-time. "Modify item" and "remove item" get much easier when the LLM can refer to an id rather than re-describing the item.

---

## Phase 3 — The three function tools

This is the heart of the build. In Node.js you define tools with the `tool()` helper and describe their parameters with a **Zod schema** (or a raw JSON schema). The parameter names, types, and descriptions you write *become the schema the LLM sees* — so treat them as prompt surface, not just types.

**Read:**
- **Function tools (definition, arguments, return values, error handling)** — the Node.js tab shows `tool()` + Zod: https://docs.livekit.io/agents/logic/tools/definition
- **Tasks** (optional, if you want multi-step flows like "confirm order"): https://docs.livekit.io/agents/logic/tasks/

**Build these three:**

1. **add_item** — args like item name, quantity, options. Look up the item in your menu, append a line item to the order, return a short confirmation string.
2. **modify_item** — target an existing line item (by id is easiest) and change quantity/options, or remove it. Return what changed.
3. **get_total** — no args (or a flag for itemized vs total). Compute from the order and return a spoken-friendly summary.

**Hints:**
- Write a real, specific description for each tool and each argument. A good description is the difference between the LLM calling `add_item("burger")` correctly vs. guessing. The docs' "best practices" callout is worth taking literally.
- Return **strings the LLM can speak**, not raw objects. The return value is fed back to the LLM to generate its reply.
- For "item not on the menu," throw the framework's tool-error type with a helpful message rather than returning silently — the LLM will relay it and can recover. (See "Error handling" on the tools page.)
- Keep prices/lookup logic in plain helper functions your tools call. Only the LiveKit-facing wrapper needs to know about tools.
- You can attach tools on the `Agent` or pass them into the session. Start simple with one agent that owns all three.

---

## Phase 4 — Greeting + turn-taking (barge-in)

**Do:** Make the agent greet the customer first ("Welcome, what can I get you?"), then make sure it waits for the customer to finish before replying, and that the customer can interrupt it.

**Read:**
- **Turn detection & endpointing overview** — the concepts: https://docs.livekit.io/agents/logic/turns
- **Turn-detector model vs VAD (Silero)** — what each does: https://docs.livekit.io/agents/logic/turns/turn-detector · https://docs.livekit.io/agents/logic/turns/vad
- **Lifecycle hooks for the greeting** (`on_enter`, `session.say` / `generateReply`): https://docs.livekit.io/agents/logic/nodes

**Hints:**
- The starter already wires a turn detector via `turnHandling`. For the greeting, trigger a reply once when the agent enters — either in the entry function after connect, or via the `on_enter` hook.
- Do the Week 2 tuning exercise here as a learning loop: push endpointing delays so the agent interrupts too eagerly, then so it lags, and note which knob (VAD vs turn-detector vs min/max delay) caused which behavior. Then set it somewhere sensible for a noisy drive-through.
- Barge-in is on by default. Verify it by talking over the agent and watching it stop.

---

## Phase 5 — Make interruptions *safe* on mutating tools

Barge-in has a sharp edge: **an interrupted tool's result is discarded, but the code keeps running.** For a read-only tool (get_total) that's fine. For anything that commits state or hits an external system (a "confirm/place order" step), an interruption mid-write can leave things half-applied.

**Read:**
- **Interruptions** and the "disable interruptions for mutating calls" guidance on the tools page: https://docs.livekit.io/agents/logic/tools/definition
- **Async tools / cancellation** (the `abortSignal` in Node): https://docs.livekit.io/agents/logic/tools/async

**Hints:**
- On any tool that mutates or confirms, turn off interruptions at the top of `execute` (in Node, set the speech handle's `allowInterruptions` to false).
- For read-only lookups you'd rather cancel than finish, use the `abortSignal` passed to `execute` and forward it to your async work.
- Watch the "tool call discarded on barge-in" behavior yourself in the Events pane of the Agent Console — it's the Week 2 exercise and it makes the concept click.

---

## Phase 6 — Models via Inference

The build requires models through **LiveKit Inference** (the gateway), not direct provider plugins. The starter already does this — your job is to understand it and be able to swap.

**Read:**
- **LiveKit Inference** (gateway vs direct plugins, descriptor strings like `deepgram/nova-3`): https://docs.livekit.io/agents/models/inference
- **Models overview** and the STT/LLM/TTS model lists: https://docs.livekit.io/agents/models
- **Fallback providers** (optional, and the Week 2 exercise): https://docs.livekit.io/agents/logic/fallback-strategies

**Hints:**
- Confirm your STT, LLM, and TTS are all constructed via the Inference classes with descriptor strings. Swapping a model should be a one-string change.
- No extra API keys are needed for Inference models on Cloud — that's the point of the gateway.
- If you see `403` / `429` / `RESOURCE_EXHAUSTED` from the gateway, that's the quota-vs-billing-vs-auth distinction from the Week 2 notes, not a bug in your code.

---

## Phase 7 — Run it and order lunch (dev + Agent Console)

**Do:** Run in `dev` mode, open the Agent Console, and place a full order out loud.

- Server startup modes (why `dev`, and why there's no `console` mode on Node): https://docs.livekit.io/agents/server/startup-modes/
- Agent Console — the panes you'll actually use (Events, Audio, Metrics): https://docs.livekit.io/agents/start/console

**Hints:**
- `lk agent dev` connects your local agent to Cloud so the web console can reach it.
- In the console, set the **Agent name** to the exact name from Phase 0, then **Start a session** and use the mic.
- Order two items, modify one, ask for the total. Watch tool calls and arguments stream in the **Events** pane — that's your proof the speech→tool mapping works.

---

## Phase 8 — Deploy to Cloud

**Read:**
- Deployment quickstart (`lk agent create`, then `status` / `logs`): https://docs.livekit.io/deploy/agents/quickstart
- CLI agent command reference: https://docs.livekit.io/reference/developer-tools/livekit-cli/agent

**Do:**
- From the project dir, `lk agent create` to build and deploy (the CLI generates a `Dockerfile` and `livekit.toml` if you don't have them).
- `lk agent status` to confirm it's running; `lk agent logs` to tail.
- Reopen the Agent Console against the deployed agent and order lunch again — that's the build's actual finish line.

**Hints:**
- Deployment keeps your agent's dispatch name from the code, so the name you use in the console is unchanged.
- If a model call works locally but fails deployed, check secrets/quota first, not your code.

---

## Suggested reading order (if you'd rather read first, build second)

1. sessions → 2. pipelines → 3. nodes (hooks) → 4. tools/definition → 5. turns (+ turn-detector, vad) → 6. tools/async → 7. models/inference → 8. start/console → 9. deploy/quickstart

## Common gotchas

- **Node has no `console` startup mode.** Use `lk agent dev` + the web Agent Console. (Agent Console needs Node SDK ≥ 1.2.4.)
- **Vague tool/argument descriptions** are the #1 cause of the LLM calling the wrong tool or mangling arguments. Write them like instructions.
- **State in module globals** breaks across sessions/replicas. Keep the order in session user data.
- **Interrupting a mutating tool** silently discards its result while the work keeps running — disable interruptions on those tools.
- **Returning objects instead of strings** from tools gives the LLM nothing natural to say. Return spoken-friendly text.
