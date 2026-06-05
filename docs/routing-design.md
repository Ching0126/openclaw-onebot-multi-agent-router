# Routing Design

## Problem

A single OneBot/NapCat account can receive messages from many QQ groups. If all groups share one OpenClaw channel account, multiple agents may receive mixed contexts.

## Solution

Use a local routing middleware to split one physical OneBot connection into many logical OpenClaw OneBot accounts.

```text
Physical account:
  NapCat ws://127.0.0.1:3001

Logical OpenClaw accounts:
  t01 -> ws://127.0.0.1:3002 -> tutor01
  t02 -> ws://127.0.0.1:3003 -> tutor02
  t03 -> ws://127.0.0.1:3004 -> tutor03
```

## Message Flow

1. NapCat emits a OneBot group message.
2. Middleware reads `group_id`.
3. Middleware looks up target route.
4. Middleware forwards the raw OneBot payload to one local WebSocket server.
5. OpenClaw OneBot account receives the message.
6. The bound Tutor Agent responds.
7. Middleware forwards the response payload back to NapCat.

## Why Use Ports

OpenClaw account binding works naturally with account-level configuration. Assigning each logical account an independent local WebSocket port keeps the integration simple:

- No change to Tutor prompt or memory model.
- No shared context between groups.
- Easy to inspect and restart one route.
- Easy to scale by adding more route entries.

## Manager / Tutor Isolation

Recommended rules:

- Tutor uses OneBot group channel only.
- Manager uses QQBot/admin channel.
- Tutor sends reports to Manager through agent-to-agent messaging.
- Manager sends final reports to administrators.

