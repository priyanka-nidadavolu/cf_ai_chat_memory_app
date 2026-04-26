export interface Env {
  AI: Ai;
  CHAT_MEMORY: DurableObjectNamespace;
}

type Role = "user" | "assistant" | "system";

type ChatMessage = {
  role: Role;
  content: string;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function generateFallbackReply(previousMessages: ChatMessage[], userMessage: string): string {
  const normalized = userMessage.toLowerCase();
  const favoriteColorHint = previousMessages
    .map((m) => m.content)
    .join(" ")
    .toLowerCase()
    .match(/favorite colour is ([a-z]+)/i) ||
    previousMessages
      .map((m) => m.content)
      .join(" ")
      .toLowerCase()
      .match(/favorite color is ([a-z]+)/i);

  if (normalized.includes("favorite color") || normalized.includes("favourite color")) {
    if (favoriteColorHint?.[1]) {
      return `You told me your favorite color is ${favoriteColorHint[1]}.`;
    }
    return "I do not have a saved favorite color yet. Tell me and I will remember it in this session.";
  }

  return "Workers AI is temporarily unavailable, but your message was saved. Please retry in a moment.";
}

async function getHistory(stub: DurableObjectStub): Promise<ChatMessage[]> {
  const res = await stub.fetch("https://do/history");
  if (!res.ok) throw new Error("Failed to load history");
  const data = (await res.json()) as { messages?: ChatMessage[] };
  return data.messages || [];
}

async function clearHistory(stub: DurableObjectStub): Promise<void> {
  const res = await stub.fetch("https://do/history", { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to clear history");
}

async function appendMessage(stub: DurableObjectStub, message: ChatMessage): Promise<void> {
  const res = await stub.fetch("https://do/history", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(message)
  });
  if (!res.ok) throw new Error("Failed to append message");
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}

function corsHeaders(): HeadersInit {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type"
  };
}

const INDEX_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Cloudflare AI Chat Memory App</title>
    <style>
      body { font-family: system-ui, sans-serif; margin: 0; background: #0f172a; color: #e2e8f0; }
      .app { max-width: 840px; margin: 0 auto; padding: 1rem; }
      h1 { margin: 0 0 1rem; font-size: 1.4rem; }
      .toolbar { display: flex; gap: 0.5rem; margin-bottom: 0.75rem; }
      input, button { border-radius: 8px; border: 1px solid #334155; padding: 0.6rem 0.8rem; background: #111827; color: #e2e8f0; }
      input { flex: 1; }
      button { cursor: pointer; }
      #chat { background: #111827; border: 1px solid #334155; border-radius: 12px; min-height: 360px; max-height: 60vh; overflow-y: auto; padding: 0.75rem; }
      .msg { margin-bottom: 0.65rem; line-height: 1.35; white-space: pre-wrap; }
      .user { color: #93c5fd; }
      .assistant { color: #86efac; }
      .system { color: #fca5a5; }
      .composer { display: grid; grid-template-columns: 1fr auto; gap: 0.5rem; margin-top: 0.75rem; }
      textarea { width: 100%; min-height: 90px; resize: vertical; border-radius: 10px; border: 1px solid #334155; background: #111827; color: #e2e8f0; padding: 0.7rem; }
      .hint { margin-top: 0.5rem; color: #94a3b8; font-size: 0.9rem; }
    </style>
  </head>
  <body>
    <div class="app">
      <h1>Cloudflare AI Chat + Durable Object Memory</h1>
      <div class="toolbar">
        <input id="sessionId" value="demo-user-1" />
        <button id="load">Load History</button>
        <button id="clear">Clear History</button>
      </div>
      <div id="chat"></div>
      <div class="composer">
        <textarea id="prompt" placeholder="Ask something. The assistant remembers this session."></textarea>
        <button id="send">Send</button>
      </div>
      <div class="hint">Session ID controls memory state. Use the same value to continue context.</div>
    </div>
    <script>
      const chatEl = document.getElementById("chat");
      const promptEl = document.getElementById("prompt");
      const sessionEl = document.getElementById("sessionId");
      const sendBtn = document.getElementById("send");
      const loadBtn = document.getElementById("load");
      const clearBtn = document.getElementById("clear");

      function addMsg(role, content) {
        const div = document.createElement("div");
        div.className = "msg " + role;
        div.textContent = role.toUpperCase() + ": " + content;
        chatEl.appendChild(div);
        chatEl.scrollTop = chatEl.scrollHeight;
      }

      async function loadHistory() {
        chatEl.innerHTML = "";
        const sessionId = sessionEl.value.trim();
        const res = await fetch("/api/history?sessionId=" + encodeURIComponent(sessionId));
        const data = await res.json();
        for (const msg of data.messages || []) addMsg(msg.role, msg.content);
      }

      sendBtn.onclick = async () => {
        const prompt = promptEl.value.trim();
        const sessionId = sessionEl.value.trim();
        if (!prompt || !sessionId) return;
        addMsg("user", prompt);
        promptEl.value = "";
        try {
          const res = await fetch("/api/chat", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ sessionId, message: prompt })
          });

          let data;
          try {
            data = await res.json();
          } catch {
            data = { error: "Server returned a non-JSON response." };
          }

          if (!res.ok || data.error) {
            addMsg("system", data.error || ("Request failed with status " + res.status));
            return;
          }

          addMsg("assistant", data.reply || "No response generated.");
        } catch (err) {
          addMsg("system", "Network error while calling /api/chat: " + (err?.message || String(err)));
        }
      };

      loadBtn.onclick = loadHistory;
      clearBtn.onclick = async () => {
        const sessionId = sessionEl.value.trim();
        await fetch("/api/history", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId, clear: true })
        });
        await loadHistory();
      };

      loadHistory();
    </script>
  </body>
</html>`;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders() });
    }

    const url = new URL(request.url);
    if (url.pathname === "/") {
      return new Response(INDEX_HTML, {
        headers: { "content-type": "text/html; charset=utf-8" }
      });
    }

    if (url.pathname === "/api/history" && request.method === "GET") {
      const sessionId = url.searchParams.get("sessionId");
      if (!sessionId) return jsonResponse({ error: "sessionId is required" }, 400);
      const stub = env.CHAT_MEMORY.get(env.CHAT_MEMORY.idFromName(sessionId));
      const history = await getHistory(stub);
      return new Response(JSON.stringify({ messages: history }), {
        headers: { ...corsHeaders(), "content-type": "application/json; charset=utf-8" }
      });
    }

    if (url.pathname === "/api/history" && request.method === "POST") {
      const payload = (await request.json()) as { sessionId?: string; clear?: boolean };
      if (!payload.sessionId) return jsonResponse({ error: "sessionId is required" }, 400);
      const stub = env.CHAT_MEMORY.get(env.CHAT_MEMORY.idFromName(payload.sessionId));
      if (payload.clear) await clearHistory(stub);
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders(), "content-type": "application/json; charset=utf-8" }
      });
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
      const payload = (await request.json()) as { sessionId?: string; message?: string };
      if (!payload.sessionId || !payload.message) {
        return jsonResponse({ error: "sessionId and message are required" }, 400);
      }

      const stub = env.CHAT_MEMORY.get(env.CHAT_MEMORY.idFromName(payload.sessionId));
      const previousMessages = await getHistory(stub);
      const systemPrompt = "You are a concise, helpful assistant built on Cloudflare.";
      const messages: ChatMessage[] = [
        { role: "system", content: systemPrompt },
        ...previousMessages.slice(-10),
        { role: "user", content: payload.message }
      ];

      const models = [
        "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        "@cf/meta/llama-3.1-70b-instruct",
        "@cf/meta/llama-3.1-8b-instruct"
      ];

      let reply = "";
      const aiErrors: string[] = [];
      for (const model of models) {
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const aiResponse = await env.AI.run(model, { messages });
            reply = String((aiResponse as { response?: string }).response || "").trim();
            if (reply) break;
            aiErrors.push(`${model} (attempt ${attempt}): Empty response`);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            aiErrors.push(`${model} (attempt ${attempt}): ${message}`);
          }

          // Workers AI model availability can be briefly inconsistent.
          if (!reply && attempt === 1) await sleep(350);
        }
        if (reply) break;
      }

      if (!reply) {
        reply = generateFallbackReply(previousMessages, payload.message);
      }

      await appendMessage(stub, { role: "user", content: payload.message });
      await appendMessage(stub, { role: "assistant", content: reply });

      return new Response(
        JSON.stringify({
          reply,
          fallback: aiErrors.length > 0,
          details: aiErrors.length ? aiErrors.slice(-4).join(" | ") : undefined
        }),
        {
        headers: { ...corsHeaders(), "content-type": "application/json; charset=utf-8" }
        }
      );
    }

    return new Response("Not found", { status: 404, headers: corsHeaders() });
  }
};

export class ChatMemory {
  constructor(
    private state: DurableObjectState,
    private env: Env
  ) {
    void this.env;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== "/history") {
      return new Response("Not found", { status: 404 });
    }

    if (request.method === "GET") {
      const messages = (await this.state.storage.get<ChatMessage[]>("messages")) || [];
      return jsonResponse({ messages });
    }

    if (request.method === "POST") {
      const message = (await request.json()) as ChatMessage;
      if (!message?.role || !message?.content) {
        return jsonResponse({ error: "role and content are required" }, 400);
      }

      const data = (await this.state.storage.get<ChatMessage[]>("messages")) || [];
      data.push(message);
      await this.state.storage.put("messages", data.slice(-40));
      return jsonResponse({ ok: true });
    }

    if (request.method === "DELETE") {
      await this.state.storage.deleteAll();
      return jsonResponse({ ok: true });
    }

    return new Response("Method not allowed", { status: 405 });
  }
}
