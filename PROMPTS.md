# PROMPTS.md

This file records AI-assisted prompts used during development, as required.

## Prompt 1
- Tool: Cursor Agent
- Purpose: Generate initial Cloudflare Worker scaffold with chat endpoint
- Prompt:
  - "Create a Cloudflare Worker TypeScript starter with a `/api/chat` endpoint that accepts `sessionId` and `message`."
- How used:
  - Adapted the generated endpoint shape and strengthened input validation.

## Prompt 2
- Tool: Cursor Agent
- Purpose: Add persistent memory with Durable Objects
- Prompt:
  - "Add a Durable Object to persist chat history per session id and expose methods to append, fetch, and clear messages."
- How used:
  - Implemented `ChatMemory` durable object with bounded history retention.

## Prompt 3
- Tool: Cursor Agent
- Purpose: Integrate Workers AI model invocation
- Prompt:
  - "Wire Workers AI using Llama 3.3 and send system prompt + recent history + latest user message."
- How used:
  - Added model call in `POST /api/chat` with limited context window.

## Prompt 4
- Tool: Cursor Agent
- Purpose: Build simple chat UI
- Prompt:
  - "Create a minimal HTML chat UI with session id input, send button, load history, and clear history controls."
- How used:
  - Added single-page UI served by the Worker root route.

## Prompt 5
- Tool: Cursor Agent
- Purpose: Draft assignment-ready README
- Prompt:
  - "Write a README with architecture mapping to assignment requirements and clear local/deploy run steps."
- How used:
  - Documentation was reviewed and edited for exact submission compliance.
