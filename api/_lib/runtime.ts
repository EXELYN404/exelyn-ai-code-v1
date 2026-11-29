/**
 * EXELYN AI serverless agent runtime.
 *
 * Speaks the subset of the OpenHands agent-server REST contract the UI needs,
 * without a container: one HTTP request performs one reasoning step, state
 * lives in Supabase, files live in Supabase, commands run on Piston.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type Json = Record<string, unknown>;

const SUPABASE_URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const LLM_BASE_URL = (process.env.LLM_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, "");
const LLM_MODEL = process.env.LLM_MODEL ?? "gpt-4o-mini";
const MAX_STEPS_PER_REQUEST = 1;
const MAX_EVENTS_FOR_PROMPT = 60;

export const SERVER_VERSION = "1.46.0";
export const SERVER_NAME = "exelyn-serverless";

const CAPABILITIES = ["idempotent_conversation_create_v1", "events_search", "workspace_files_v1"];

let cached: SupabaseClient | null = null;
function db(): SupabaseClient {
  cached ??= createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

interface Req {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}
interface Res {
  status(code: number): Res;
  json(body: unknown): void;
  end(): void;
  setHeader(name: string, value: string): void;
}

const json = (res: Res, code: number, body: unknown) => res.status(code).json(body);

const header = (req: Req, name: string): string => {
  const value = req.headers[name.toLowerCase()] ?? req.headers[name];
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
};

const parseBody = (req: Req): Json => {
  if (!req.body) return {};
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body) as Json;
    } catch {
      return {};
    }
  }
  if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString("utf8")) as Json;
  return req.body as Json;
};

async function resolveUserId(req: Req): Promise<string | null> {
  const bearer = header(req, "authorization");
  const token = bearer.startsWith("Bearer ")
    ? bearer.slice(7).trim()
    : header(req, "x-session-api-key").trim();
  if (!token) return null;
  const { data, error } = await db().auth.getUser(token);
  if (error || !data.user) return null;
  return data.user.id;
}

/* ----------------------------------------------------------------- events */

const newId = () => crypto.randomUUID();
const now = () => new Date().toISOString();

type EventRecord = Json & { id: string; timestamp: string; source: string; kind: string };

function userMessage(text: string): EventRecord {
  return {
    id: newId(),
    timestamp: now(),
    source: "user",
    kind: "MessageEvent",
    llm_message: { role: "user", content: [{ type: "text", text }] },
    activated_skills: [],
    extended_content: [],
  };
}

function agentMessage(text: string): EventRecord {
  return {
    id: newId(),
    timestamp: now(),
    source: "agent",
    kind: "MessageEvent",
    llm_message: { role: "assistant", content: [{ type: "text", text }] },
    activated_skills: [],
    extended_content: [],
  };
}

function actionEvent(input: {
  toolName: string;
  toolCallId: string;
  action: Json;
  thought?: string;
}): EventRecord {
  return {
    id: newId(),
    timestamp: now(),
    source: "agent",
    kind: "ActionEvent",
    thought: input.thought ? [{ type: "text", text: input.thought }] : [],
    thinking_blocks: [],
    action: input.action,
    tool_name: input.toolName,
    tool_call_id: input.toolCallId,
  };
}

function observationEvent(input: {
  toolName: string;
  toolCallId: string;
  actionId: string;
  observation: Json;
}): EventRecord {
  return {
    id: newId(),
    timestamp: now(),
    source: "environment",
    kind: "ObservationEvent",
    tool_name: input.toolName,
    tool_call_id: input.toolCallId,
    action_id: input.actionId,
    observation: input.observation,
  };
}

async function appendEvents(conversationId: string, userId: string, events: EventRecord[]) {
  if (!events.length) return;
  const { data: last } = await db()
    .from("conversation_events")
    .select("seq")
    .eq("conversation_id", conversationId)
    .order("seq", { ascending: false })
    .limit(1);
  let seq = Number(last?.[0]?.seq ?? 0);
  const rows = events.map((event) => ({
    id: event.id,
    conversation_id: conversationId,
    user_id: userId,
    seq: ++seq,
    event,
  }));
  const { error } = await db().from("conversation_events").insert(rows);
  if (error) throw new Error(`event insert failed: ${error.message}`);
  await db().from("conversations").update({ updated_at: now() }).eq("id", conversationId);
}

async function listEvents(conversationId: string): Promise<EventRecord[]> {
  const { data, error } = await db()
    .from("conversation_events")
    .select("event, seq")
    .eq("conversation_id", conversationId)
    .order("seq", { ascending: true });
  if (error) throw new Error(`event read failed: ${error.message}`);
  return (data ?? []).map((row) => row.event as EventRecord);
}

/* -------------------------------------------------------------------- llm */

const SYSTEM_PROMPT = `You are EXELYN AI, an autonomous software engineering agent running on serverless infrastructure.

You work in a persistent workspace stored in Supabase. Tools:
- execute_bash: run a shell command on a sandboxed Linux container (Piston). That container does not share the user's workspace, so use it for computation, not for reading files.
- file_editor: list, read, create and edit files in the user's workspace (command = list|view|create|str_replace|insert|delete).
- finish: reply to the user when the task is complete.

Rules:
- Take exactly one action per turn; after a tool result you get another turn.
- Read before you edit and keep diffs minimal.
- When done, call finish with a concise summary.`;

interface ToolCall {
  id: string;
  function: { name: string; arguments: string };
}

function toChatMessages(events: EventRecord[]) {
  const messages: Json[] = [{ role: "system", content: SYSTEM_PROMPT }];
  for (const event of events.slice(-MAX_EVENTS_FOR_PROMPT)) {
    if (event.kind === "MessageEvent") {
      const message = event.llm_message as
        | { role?: string; content?: Array<{ text?: string }> }
        | undefined;
      const text = (message?.content ?? []).map((part) => part.text ?? "").join("");
      if (!text) continue;
      messages.push({ role: message?.role === "user" ? "user" : "assistant", content: text });
    } else if (event.kind === "ActionEvent") {
      messages.push({
        role: "assistant",
        content: null,
        tool_calls: [
          {
            id: event.tool_call_id,
            type: "function",
            function: { name: event.tool_name, arguments: JSON.stringify(event.action ?? {}) },
          },
        ],
      });
    } else if (event.kind === "ObservationEvent") {
      messages.push({
        role: "tool",
        tool_call_id: event.tool_call_id,
        content: JSON.stringify(event.observation ?? {}).slice(0, 6000),
      });
    }
  }
  return messages;
}

const TOOLS = [
  {
    type: "function",
    function: {
      name: "execute_bash",
      description: "Execute a bash command in a sandboxed Linux container (Piston).",
      parameters: {
        type: "object",
        properties: { command: { type: "string", description: "The command to run." } },
        required: ["command"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "file_editor",
      description:
        "Inspect and modify the user's workspace files. command = list|view|create|str_replace|insert|delete.",
      parameters: {
        type: "object",
        properties: {
          command: {
            type: "string",
            enum: ["list", "view", "create", "str_replace", "insert", "delete"],
          },
          path: { type: "string", description: "Workspace-relative file path." },
          file_text: { type: "string", description: "Full content for command=create." },
          old_str: { type: "string", description: "Exact text to replace for command=str_replace." },
          new_str: { type: "string", description: "Replacement or inserted text." },
          insert_line: { type: "number", description: "Line number for command=insert." },
        },
        required: ["command"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "finish",
      description: "Reply to the user and end the turn.",
      parameters: {
        type: "object",
        properties: { message: { type: "string", description: "Final answer for the user." } },
        required: ["message"],
      },
    },
  },
];

async function callLlm(messages: Json[]): Promise<{ content: string; toolCall: ToolCall | null }> {
  const apiKey = process.env.LLM_API_KEY ?? process.env.OPENAI_API_KEY ?? "";
  if (!apiKey) {
    return {
      content: [
        "EXELYN AI needs an LLM key before it can think.",
        "",
        "Add `LLM_API_KEY` in Vercel → Settings → Environment Variables (optionally `LLM_BASE_URL` and `LLM_MODEL` for any OpenAI-compatible provider), then redeploy. Files, events and conversations already run on Supabase + Piston, so nothing else is required.",
      ].join("\n"),
      toolCall: null,
    };
  }
  const response = await fetch(`${LLM_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: LLM_MODEL,
      messages,
      tools: TOOLS,
      tool_choice: "auto",
      temperature: 0.2,
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    return {
      content: `LLM request failed (${response.status}): ${detail.slice(0, 400)}`,
      toolCall: null,
    };
  }
  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null; tool_calls?: ToolCall[] } }>;
  };
  const message = payload.choices?.[0]?.message;
  return { content: message?.content ?? "", toolCall: message?.tool_calls?.[0] ?? null };
}

/* ------------------------------------------------------------------ tools */

const PISTON_URL = "https://emkc.org/api/v2/piston/execute";
const PISTON_LANGUAGE = process.env.PISTON_LANGUAGE ?? "bash";

interface ToolResult {
  text: string;
  extra?: Json;
}

async function executeBash(command: string): Promise<ToolResult> {
  try {
    const response = await fetch(PISTON_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        language: PISTON_LANGUAGE,
        version: "*",
        files: [{ name: "main.sh", content: command }],
        run_timeout: 10000,
      }),
    });
    if (!response.ok) return { text: `Piston rejected the command (${response.status}).` };
    const payload = (await response.json()) as {
      run?: { stdout?: string; stderr?: string; code?: number | null };
    };
    const stdout = payload.run?.stdout ?? "";
    const stderr = payload.run?.stderr ?? "";
    return {
      text: ([stdout, stderr].filter(Boolean).join("\n") || "(no output)").slice(0, 6000),
      extra: { command, exit_code: payload.run?.code ?? 0, stdout, stderr },
    };
  } catch (error) {
    return { text: `Piston request failed: ${(error as Error).message}` };
  }
}

async function readFile(userId: string, path: string) {
  const { data } = await db()
    .from("workspace_files")
    .select("content")
    .eq("user_id", userId)
    .eq("path", path)
    .maybeSingle();
  return data?.content ?? null;
}

async function writeFile(userId: string, path: string, content: string) {
  const { error } = await db()
    .from("workspace_files")
    .upsert({ user_id: userId, path, content, updated_at: now() });
  if (error) throw new Error(error.message);
}

async function runFileEditor(userId: string, args: Json): Promise<ToolResult> {
  const command = String(args.command ?? "view");
  const path = typeof args.path === "string" ? args.path : "";
  if (command === "list") {
    const { data } = await db()
      .from("workspace_files")
      .select("path")
      .eq("user_id", userId)
      .limit(200);
    const paths = (data ?? []).map((row) => row.path).sort();
    return { text: paths.length ? paths.join("\n") : "(workspace is empty)" };
  }
  if (!path) return { text: "path is required" };
  if (command === "view") {
    const content = await readFile(userId, path);
    return { text: content === null ? `File not found: ${path}` : content || "(empty file)" };
  }
  if (command === "create") {
    await writeFile(userId, path, String(args.file_text ?? ""));
    return { text: `Created ${path}` };
  }
  if (command === "delete") {
    await db().from("workspace_files").delete().eq("user_id", userId).eq("path", path);
    return { text: `Deleted ${path}` };
  }
  const current = await readFile(userId, path);
  if (current === null) return { text: `File not found: ${path}` };
  if (command === "str_replace") {
    const oldStr = String(args.old_str ?? "");
    if (!oldStr) return { text: "old_str is required" };
    if (!current.includes(oldStr)) return { text: `old_str not found in ${path}` };
    await writeFile(userId, path, current.replace(oldStr, String(args.new_str ?? "")));
    return { text: `Edited ${path}` };
  }
  if (command === "insert") {
    const line = Number(args.insert_line ?? 0);
    const lines = current.split("\n");
    lines.splice(Math.max(0, Math.min(line, lines.length)), 0, String(args.new_str ?? ""));
    await writeFile(userId, path, lines.join("\n"));
    return { text: `Edited ${path}` };
  }
  return { text: `Unknown command: ${command}` };
}

async function executeTool(userId: string, name: string, args: Json): Promise<ToolResult> {
  if (name === "execute_bash") return executeBash(String(args.command ?? ""));
  if (name === "file_editor") return runFileEditor(userId, args);
  if (name === "finish") return { text: String(args.message ?? "") };
  return { text: `Unknown tool: ${name}` };
}

/* -------------------------------------------------------------- execution */

interface ConversationRow {
  id: string;
  user_id: string;
  title: string | null;
  model: string | null;
  agent_state: Json | null;
}

async function loadConversation(id: string, userId: string): Promise<ConversationRow | null> {
  const { data } = await db()
    .from("conversations")
    .select("id, user_id, title, model, agent_state")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  return (data as ConversationRow | null) ?? null;
}

async function runStep(conversation: ConversationRow) {
  const events = await listEvents(conversation.id);
  const { content, toolCall } = await callLlm(toChatMessages(events));

  if (!toolCall) {
    await appendEvents(conversation.id, conversation.user_id, [agentMessage(content || "…")]);
    await db()
      .from("conversations")
      .update({ agent_state: { ...(conversation.agent_state ?? {}), pending: false, updated: now() } })
      .eq("id", conversation.id);
    return { status: "finished" };
  }

  let args: Json = {};
  try {
    args = JSON.parse(toolCall.function.arguments || "{}") as Json;
  } catch {
    args = {};
  }

  const action = actionEvent({
    toolName: toolCall.function.name,
    toolCallId: toolCall.id,
    thought: content || undefined,
    action:
      toolCall.function.name === "execute_bash"
        ? { kind: "ExecuteBashAction", command: String(args.command ?? ""), is_input: false }
        : toolCall.function.name === "finish"
          ? { kind: "FinishAction", message: String(args.message ?? "") }
          : { kind: "FileEditorAction", ...args },
  });
  await appendEvents(conversation.id, conversation.user_id, [action]);

  const result = await executeTool(conversation.user_id, toolCall.function.name, args);
  await appendEvents(conversation.id, conversation.user_id, [
    observationEvent({
      toolName: toolCall.function.name,
      toolCallId: toolCall.id,
      actionId: action.id,
      observation: {
        kind:
          toolCall.function.name === "execute_bash"
            ? "ExecuteBashObservation"
            : toolCall.function.name === "finish"
              ? "FinishObservation"
              : "FileEditorObservation",
        content: [{ type: "text", text: result.text }],
        is_error: false,
        ...(result.extra ?? {}),
      },
    }),
  ]);

  const finished = toolCall.function.name === "finish";
  if (finished) {
    await appendEvents(conversation.id, conversation.user_id, [agentMessage(result.text)]);
  }
  await db()
    .from("conversations")
    .update({
      agent_state: { ...(conversation.agent_state ?? {}), pending: !finished, updated: now() },
    })
    .eq("id", conversation.id);
  return { status: finished ? "finished" : "continued" };
}

/* ----------------------------------------------------------------- routes */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const publicConversation = (row: any) => ({
  ...row,
  title: row.title ?? "Untitled conversation",
  status: (row.agent_state as Json | null)?.pending ? "running" : "idle",
});

async function handleConversations(req: Req, res: Res, userId: string, rest: string[]) {
  const method = req.method ?? "GET";
  const query = req.query ?? {};

  // `/conversations/search` and `/conversations/count` are collection routes,
  // not conversation ids, so they must be matched before the id branch.
  if (method === "GET" && rest[0] === "search") {
    const { data, error } = await db()
      .from("conversations")
      .select("id, title, created_at, updated_at, agent_state")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(Number(query.limit ?? 50));
    if (error) return json(res, 500, { detail: error.message });
    return json(res, 200, {
      conversations: (data ?? []).map((row) => publicConversation(row)),
      next_page_id: null,
    });
  }

  if (method === "GET" && rest[0] === "count") {
    const { count } = await db()
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    return json(res, 200, { count: count ?? 0 });
  }

  const id = rest[0];

  if (id) {
    const conversation = await loadConversation(id, userId);
    if (!conversation) return json(res, 404, { detail: "Conversation not found" });
    const section = rest[1];

    if (!section && method === "GET") return json(res, 200, publicConversation(conversation));
    if (!section && method === "PATCH") {
      const body = parseBody(req);
      const patch: Json = {};
      if (typeof body.title === "string") patch.title = body.title;
      if (typeof body.model === "string") patch.model = body.model;
      if (Object.keys(patch).length) {
        await db().from("conversations").update({ ...patch, updated_at: now() }).eq("id", id);
      }
      return json(res, 200, publicConversation({ ...conversation, ...patch }));
    }
    if (!section && method === "DELETE") {
      await db().from("conversations").delete().eq("id", id).eq("user_id", userId);
      return json(res, 200, { success: true });
    }
    if (section === "runtime" && method === "GET") {
      return json(res, 200, {
        status: "running",
        runtime_id: `serverless-${id}`,
        runtime_type: "serverless",
        workspace_dir: `/workspace/${id}`,
      });
    }
    if (section === "events") {
      const action = rest[2] ?? "";
      if (method === "GET" && action === "search") {
        return json(res, 200, { events: await listEvents(id), next_page_id: null });
      }
      if (method === "GET" && action === "count") {
        return json(res, 200, { count: (await listEvents(id)).length });
      }
      if (method === "POST" && action === "batch") {
        const ids = Array.isArray(req.body) ? (req.body as string[]) : [];
        const byId = new Map((await listEvents(id)).map((event) => [event.id, event]));
        return json(res, 200, ids.map((eventId) => byId.get(eventId) ?? null));
      }
      if (method === "POST" && !action) {
        const body = parseBody(req) as {
          llm_message?: { content?: Array<{ text?: string }> };
          run?: boolean;
        };
        const text = (body.llm_message?.content ?? []).map((part) => part.text ?? "").join("");
        if (text) await appendEvents(id, userId, [userMessage(text)]);
        let status = "idle";
        if (body.run !== false) {
          for (let step = 0; step < MAX_STEPS_PER_REQUEST; step += 1) {
            const result = await runStep(conversation);
            status = result.status;
            if (result.status === "finished") break;
          }
        }
        return json(res, 200, { status });
      }
    }
    if (method === "POST" && (section === "run" || section === "resume")) {
      let status = "idle";
      for (let step = 0; step < MAX_STEPS_PER_REQUEST; step += 1) {
        const result = await runStep(conversation);
        status = result.status;
        if (result.status === "finished") break;
      }
      return json(res, 200, { status });
    }
    if (method === "POST" && (section === "pause" || section === "interrupt")) {
      await db()
        .from("conversations")
        .update({ agent_state: { ...(conversation.agent_state ?? {}), pending: false } })
        .eq("id", id);
      return json(res, 200, { status: "paused" });
    }
    return json(res, 404, { detail: `Unsupported conversation route: ${rest.join("/")}` });
  }

  if (method === "GET" && rest[0] === "search") {
    const { data, error } = await db()
      .from("conversations")
      .select("id, title, created_at, updated_at, agent_state")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(Number(query.limit ?? 50));
    if (error) return json(res, 500, { detail: error.message });
    return json(res, 200, {
      conversations: (data ?? []).map((row) => publicConversation(row as Json)),
      next_page_id: null,
    });
  }

  if (method === "GET" && rest[0] === "count") {
    const { count } = await db()
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    return json(res, 200, { count: count ?? 0 });
  }

  if (method === "GET") {
    const ids = typeof query.ids === "string" ? query.ids.split(",").filter(Boolean) : [];
    let request = db()
      .from("conversations")
      .select("id, title, created_at, updated_at, agent_state")
      .eq("user_id", userId)
      .limit(99);
    if (ids.length) request = request.in("id", ids);
    const { data, error } = await request;
    if (error) return json(res, 500, { detail: error.message });
    return json(res, 200, (data ?? []).map((row) => publicConversation(row as Json)));
  }

  if (method === "POST") {
    const body = parseBody(req) as Json & { conversation_id?: string; initial_message?: string };
    const id = body.conversation_id ?? newId();
    const { data, error } = await db()
      .from("conversations")
      .insert({
        id,
        user_id: userId,
        title: typeof body.title === "string" ? body.title : "New conversation",
        model: typeof body.model === "string" ? body.model : LLM_MODEL,
        agent_state: {},
      })
      .select("id, title, created_at, updated_at, agent_state")
      .single();
    if (error) return json(res, 500, { detail: error.message });
    if (typeof body.initial_message === "string" && body.initial_message.trim()) {
      await appendEvents(id, userId, [userMessage(body.initial_message)]);
      await runStep({ ...(data as unknown as ConversationRow), user_id: userId });
    }
    return json(res, 200, publicConversation(data as Json));
  }

  return json(res, 405, { detail: "Method not allowed" });
}

export async function handle(req: Req, res: Res): Promise<void> {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "authorization, content-type, x-session-api-key");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  const url = new URL(req.url ?? "/", "https://placeholder.local");
  const rawPath = (url.searchParams.get("path") ?? url.pathname).replace(/^\/+/, "");
  const segments = rawPath.split("/").filter(Boolean);
  if (segments[0] === "api") segments.shift();

  if (!SUPABASE_URL || !SERVICE_KEY) {
    return json(res, 500, {
      detail: "Serverless runtime is missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.",
    });
  }

  if (segments.join("/") === "server_info" || segments[0] === "health") {
    return json(res, 200, {
      name: SERVER_NAME,
      version: SERVER_VERSION,
      capabilities: CAPABILITIES,
      status: "ok",
      runtime: "serverless",
      storage: "supabase",
      executor: "piston",
    });
  }

  const userId = await resolveUserId(req);
  if (!userId) {
    return json(res, 401, { detail: "Sign in to EXELYN AI first (Supabase session required)." });
  }

  if (segments[0] === "options") {
    if (segments[1] === "models") {
      return json(res, 200, { models: [{ name: LLM_MODEL, provider: "openai" }] });
    }
    if (segments[1] === "agents") return json(res, 200, { agents: [] });
    return json(res, 200, {});
  }

  if (segments[0] === "settings") {
    const { data } = await db()
      .from("user_settings")
      .select("settings, default_model")
      .eq("user_id", userId)
      .maybeSingle();
    if (req.method === "GET") {
      return json(res, 200, {
        ...(data?.settings ?? {}),
        llm_model: data?.default_model ?? LLM_MODEL,
        runtime: "serverless",
      });
    }
    const body = parseBody(req);
    await db()
      .from("user_settings")
      .upsert({ user_id: userId, settings: body, updated_at: now() }, { onConflict: "user_id" });
    return json(res, 200, body);
  }


  if (segments[0] === "workspaces") {
    const defaultWorkspace = {
      id: "default",
      name: "EXELYN workspace",
      path: "/workspace",
    };
    if (req.method === "GET") {
      return json(res, 200, { workspaces: [defaultWorkspace], workspaceParents: [] });
    }
    if (req.method === "POST") {
      const body = parseBody(req) as { workspaces?: unknown[]; parents?: unknown[] };
      const extra = Array.isArray(body.workspaces) ? body.workspaces : [];
      return json(res, 200, {
        workspaces: [defaultWorkspace, ...(extra as never[])],
        workspaceParents: [],
      });
    }
    if (req.method === "DELETE") {
      return json(res, 200, { deleted: true });
    }
    return json(res, 405, { detail: "Method not allowed" });
  }

  if (segments[0] === "secrets") return json(res, 200, { secrets: [] });
  if (segments[0] === "user") {
    return json(res, 200, { id: userId, name: "EXELYN AI user", runtime: "serverless" });
  }
  if (segments[0] === "conversations") {
    return handleConversations(req, res, userId, segments.slice(1));
  }

  return json(res, 404, { detail: `Not implemented: /${segments.join("/")}` });
}
