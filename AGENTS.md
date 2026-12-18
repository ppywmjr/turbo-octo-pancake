<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Background processes
Any long-running process you start during a task (dev servers, watchers,
Prisma Studio, etc.) must be stopped before the task ends. After stopping,
verify the port is free (e.g. `lsof -nP -iTCP:<port> -sTCP:LISTEN`).
If you need a process to persist beyond the session, ask the user first
and tell them how to stop it (PID and command).

## Git
Do not commit to git or push unless explicitly requested by the user.
