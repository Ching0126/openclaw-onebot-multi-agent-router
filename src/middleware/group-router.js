const fs = require("fs");
const path = require("path");
const WebSocket = require("ws");

const CONFIG_PATH = process.env.ROUTE_CONFIG || path.join(__dirname, "../../config/route.example.json");
const config = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));

const napcatUrl = config.napcat.url;
const tokenEnv = config.napcat.accessTokenEnv || "NAPCAT_TOKEN";
const token = process.env[tokenEnv] || "";
const napcatWsUrl = token
  ? `${napcatUrl}${napcatUrl.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(token)}`
  : napcatUrl;

const routes = {};
for (const [groupId, route] of Object.entries(config.routes)) {
  routes[groupId] = {
    ...route,
    clients: new Set()
  };
}

const groupInFlight = {};
const groupQueues = {};
const GROUP_TASK_TIMEOUT_MS = Number(process.env.GROUP_TASK_TIMEOUT_MS || 5 * 60 * 1000);
const MAX_GROUP_QUEUE = Number(process.env.MAX_GROUP_QUEUE || 100);
let taskSeq = 0;
let napcatWs = null;

function log(message) {
  process.stdout.write(`[${new Date().toISOString()}] ${message}\n`);
}

function groupIdFromPayload(payload) {
  try {
    const obj = typeof payload === "string" ? JSON.parse(payload) : payload;
    return String(
      obj.group_id ||
      (obj.params && obj.params.group_id) ||
      ""
    );
  } catch {
    return "";
  }
}

function getPortGroups() {
  const portGroups = {};
  for (const [groupId, route] of Object.entries(routes)) {
    const port = String(route.port);
    if (!portGroups[port]) portGroups[port] = [];
    portGroups[port].push(groupId);
  }
  return portGroups;
}

function enqueue(groupId, payload) {
  if (!groupQueues[groupId]) groupQueues[groupId] = [];
  const queue = groupQueues[groupId];

  if (queue.length >= MAX_GROUP_QUEUE) {
    queue.shift();
  }

  taskSeq += 1;
  queue.push({
    taskId: taskSeq,
    payload,
    queuedAt: Date.now()
  });

  dispatchNext(groupId);
}

function dispatchNext(groupId) {
  if (groupInFlight[groupId]) return;

  const queue = groupQueues[groupId] || [];
  if (queue.length === 0) return;

  const route = routes[groupId];
  if (!route) {
    log(`route missing for group=${groupId}`);
    return;
  }

  if (route.clients.size === 0) {
    log(`no OpenClaw client connected for group=${groupId}, port=${route.port}`);
    return;
  }

  const task = queue.shift();
  groupInFlight[groupId] = {
    taskId: task.taskId,
    sentAt: Date.now()
  };

  for (const client of route.clients) {
    try {
      client.send(task.payload);
    } catch (error) {
      log(`send to OpenClaw failed: group=${groupId}, error=${error.message}`);
    }
  }

  setTimeout(() => {
    if (groupInFlight[groupId] && groupInFlight[groupId].taskId === task.taskId) {
      log(`task timeout, release group=${groupId}, task=${task.taskId}`);
      delete groupInFlight[groupId];
      dispatchNext(groupId);
    }
  }, GROUP_TASK_TIMEOUT_MS);
}

function startLocalServers() {
  const portGroups = getPortGroups();

  for (const [port, groupIds] of Object.entries(portGroups)) {
    const server = new WebSocket.Server({ port: Number(port) });

    server.on("connection", (ws) => {
      for (const groupId of groupIds) {
        routes[groupId].clients.add(ws);
      }

      log(`OpenClaw connected: port=${port}, groups=${groupIds.join(",")}`);

      ws.on("message", (data) => {
        const raw = data.toString();
        const groupId = groupIdFromPayload(raw);

        if (groupId) {
          delete groupInFlight[groupId];
          dispatchNext(groupId);
        }

        if (napcatWs && napcatWs.readyState === WebSocket.OPEN) {
          napcatWs.send(raw);
        } else {
          log("NapCat not connected, cannot forward OpenClaw reply");
        }
      });

      ws.on("close", () => {
        for (const groupId of groupIds) {
          routes[groupId].clients.delete(ws);
        }
        log(`OpenClaw disconnected: port=${port}`);
      });
    });

    log(`listening local port=${port}, groups=${groupIds.join(",")}`);
  }
}

function connectNapCat() {
  napcatWs = new WebSocket(napcatWsUrl);

  napcatWs.on("open", () => {
    log("connected to NapCat");
  });

  napcatWs.on("message", (data) => {
    const raw = data.toString();

    try {
      const obj = JSON.parse(raw);

      if (obj.post_type === "meta_event") {
        for (const route of Object.values(routes)) {
          for (const client of route.clients) {
            client.send(raw);
          }
        }
        return;
      }

      if (obj.post_type === "message" && obj.message_type === "group") {
        const groupId = String(obj.group_id);
        const route = routes[groupId];

        if (!route) {
          log(`ignore unregistered group=${groupId}`);
          return;
        }

        enqueue(groupId, raw);
        log(`queued group=${groupId}, port=${route.port}, account=${route.accountId}, agent=${route.agentId}`);
      }
    } catch (error) {
      log(`parse NapCat message failed: ${error.message}`);
    }
  });

  napcatWs.on("close", () => {
    log("NapCat disconnected, reconnecting in 5 seconds");
    setTimeout(connectNapCat, 5000);
  });

  napcatWs.on("error", (error) => {
    log(`NapCat error: ${error.message}`);
  });
}

startLocalServers();
connectNapCat();
setInterval(() => log("router alive"), 60 * 1000);

