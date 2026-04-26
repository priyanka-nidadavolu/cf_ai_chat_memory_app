# cf_ai_chat_memory_app

Cloudflare AI chat application with persistent memory using Workers AI (Llama 3.3), a Worker for orchestration, and Durable Objects for state.

## Assignment Requirement Mapping

- **LLM:** Cloudflare Workers AI using Llama 3.3 (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`)
- **Workflow/coordination:** Cloudflare Worker API layer coordinates UI, memory, and LLM calls
- **User input:** Browser chat UI served at `/`
- **Memory/state:** Durable Object stores per-session conversation history

## Architecture

1. User enters a message in the chat UI (`/`).
2. Worker endpoint `POST /api/chat` receives `{ sessionId, message }`.
3. Worker fetches prior session history from Durable Object.
4. Worker sends system + history + new user input to Workers AI.
5. Worker stores user message and assistant response back to Durable Object.
6. UI displays model response and can reload/clear session history.

## Project Structure

```text
cf_ai_chat_memory_app/
  src/
    index.ts
  package.json
  tsconfig.json
  wrangler.toml
  README.md
  PROMPTS.md
```

## Prerequisites

- Node.js 18+
- npm
- Cloudflare account
- Wrangler authenticated (`npx wrangler login`)

## Run Locally

```bash
npm install
npm run dev
```

Then open the local URL shown by Wrangler, usually `http://127.0.0.1:8787`.

## Deploy

```bash
npm run deploy
```

Deployed production URL:

- `https://cf_ai_chat_memory_app.pnidadavolu.workers.dev`

After deploy, open the Worker URL from Wrangler output and test:

- `GET /` for UI
- `POST /api/chat` for chat
- `GET /api/history?sessionId=demo-user-1` for persisted history

## API Examples

Chat request (production):

```bash
curl -X POST "https://cf_ai_chat_memory_app.pnidadavolu.workers.dev/api/chat" \
  -H "content-type: application/json" \
  -d '{"sessionId":"demo-user-1","message":"Remember that my favorite color is blue."}'
```

Chat request (local):

```bash
curl -X POST http://127.0.0.1:8787/api/chat \
  -H "content-type: application/json" \
  -d '{"sessionId":"demo-user-1","message":"Remember that my favorite color is blue."}'
```

History request (local):

```bash
curl "http://127.0.0.1:8787/api/history?sessionId=demo-user-1"
```

## Reliability Notes

- The Worker tries multiple Workers AI models with brief retries to reduce transient failures.
- If all model calls fail temporarily, `/api/chat` still returns a helpful fallback reply and persists memory.
- In fallback cases, the JSON response includes `"fallback": true` and a `details` field with recent model errors.

## Notes for Reviewers

- Use the same `sessionId` in UI to verify memory across turns.
- Click **Load History** to reload persisted state.
- Click **Clear History** to reset Durable Object state for that session.

## Originality and Submission Compliance

- Repository naming format: `cf_ai_*` (this repo: `cf_ai_chat_memory_app`)
- Includes required docs: `README.md` and `PROMPTS.md`
- This submission is original work and not copied from other candidate submissions.
