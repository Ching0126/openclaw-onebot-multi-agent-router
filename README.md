# OpenClaw OneBot Multi-Agent Router

OpenClaw OneBot 单账号多群、多通道、多 Agent 路由方案。

本项目从一个物联网课程多智能体助教系统中抽取而来，重点解决：

- 一个 QQ / NapCat / OneBot 账号同时接入多个 QQ 群。
- 不同 QQ 群分别绑定到不同 OpenClaw Agent。
- Tutor Agent 之间互不串扰。
- Manager Agent 与 Tutor Agent 分层通信。
- 中间件根据 `group_id` 精准转发消息和回复。

> 本仓库是公开发布版，所有真实 QQ 号、群号、Token、服务器地址和学生信息均已脱敏。

## 背景

OpenClaw 的通道绑定通常以 `channel + accountId` 作为匹配条件。如果一个 OneBot 账号接入多个 QQ 群，默认情况下多个群可能共享同一个通道上下文，容易导致：

- 群 A 的消息进入群 B 对应的 Agent。
- 多个 Tutor Agent 共用上下文。
- 同一 Agent 同时处理多个群，出现回复串扰。
- 管理端和教学端权限混在一起。

本项目通过两层设计解决这个问题：

1. **OneBot 插件层**：支持 `channels.onebot.accounts` 多账号配置，让 OpenClaw 可以把不同 `accountId` 绑定到不同 Agent。
2. **中间件路由层**：即使底层只有一个真实 OneBot/NapCat 账号，也可以根据 QQ `group_id` 转发到不同本地 WebSocket 端口；每个端口在 OpenClaw 中配置成一个独立 OneBot account。

## 架构

```mermaid
flowchart LR
    QQ[Single QQ Account / Multiple Groups] --> NapCat[NapCat OneBot WS]
    NapCat --> Router[Routing Middleware]
    Router --> P1[Port 3002 / account t01]
    Router --> P2[Port 3003 / account t02]
    Router --> Pn[Port 30xx / account tXX]
    P1 --> A1[Tutor01 Agent]
    P2 --> A2[Tutor02 Agent]
    Pn --> An[TutorXX Agent]
    A1 --> P1
    A2 --> P2
    An --> Pn
    Router --> NapCat
    Manager[Manager Agent] <--> A1
    Manager <--> A2
    Manager <--> An
```

## 目录结构

```text
.
├── README.md
├── package.json
├── tsconfig.json
├── config
│   ├── openclaw.example.json
│   └── route.example.json
├── docs
│   └── routing-design.md
└── src
    ├── middleware
    │   └── group-router.js
    └── plugin
        ├── channel.ts
        ├── config.ts
        └── types.ts
```

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置 NapCat

确保 NapCat / OneBot 反向 WebSocket 已启动，例如：

```text
ws://127.0.0.1:3001/?access_token=YOUR_TOKEN
```

### 3. 配置群路由

复制配置：

```bash
cp config/route.example.json config/route.local.json
```

示例：

```json
{
  "napcat": {
    "url": "ws://127.0.0.1:3001",
    "accessTokenEnv": "NAPCAT_TOKEN"
  },
  "routes": {
    "GROUP_ID_01": {
      "port": 3002,
      "accountId": "t01",
      "agentId": "tutor01"
    },
    "GROUP_ID_02": {
      "port": 3003,
      "accountId": "t02",
      "agentId": "tutor02"
    }
  }
}
```

### 4. 启动路由中间件

```bash
export NAPCAT_TOKEN="replace-me"
npm start
```

中间件会监听多个本地端口：

```text
3002 -> Tutor01
3003 -> Tutor02
...
```

### 5. 配置 OpenClaw

在 OpenClaw 配置里把每个本地端口映射成一个 OneBot account：

```json
{
  "bindings": [
    {
      "agentId": "tutor01",
      "match": {
        "channel": "onebot",
        "accountId": "t01"
      }
    },
    {
      "agentId": "tutor02",
      "match": {
        "channel": "onebot",
        "accountId": "t02"
      }
    }
  ],
  "channels": {
    "onebot": {
      "enabled": true,
      "accounts": {
        "t01": {
          "type": "forward-websocket",
          "host": "127.0.0.1",
          "port": 3002,
          "accessToken": "replace-me"
        },
        "t02": {
          "type": "forward-websocket",
          "host": "127.0.0.1",
          "port": 3003,
          "accessToken": "replace-me"
        }
      }
    }
  }
}
```

## 核心机制

### OneBot 插件多账号

插件支持：

- `listAccountIds(cfg)`：读取 `channels.onebot.accounts`，返回所有 OneBot accountId。
- `resolveAccount(cfg, accountId)`：按 accountId 解析 wsUrl、httpUrl、accessToken。
- `startAccount(ctx)`：OpenClaw 为每个 accountId 启动独立网关。
- `bindings`：通过 `channel=onebot + accountId=tXX` 绑定不同 Agent。

### 中间件群路由

中间件维护路由表：

```js
const ROUTES = {
  "GROUP_ID_01": { port: 3002, accountId: "t01", clients: new Set() },
  "GROUP_ID_02": { port: 3003, accountId: "t02", clients: new Set() }
};
```

收到 NapCat 群消息后：

1. 解析 `group_id`。
2. 查询路由表。
3. 只把消息发送给对应端口的 OpenClaw OneBot account。
4. OpenClaw Agent 回复后，中间件再转发回 NapCat。

## 适用场景

- 教学助教系统：多个班级/实验组分别绑定不同 Tutor Agent。
- 社群运营：一个 QQ 机器人账号服务多个群，每个群不同 Agent。
- 企业内部群助手：不同部门群路由到不同业务 Agent。
- 实验对照研究：实验组启用 Agent，对照组只记录不干预。

## 和完整助教系统仓库的关系

本仓库只保留 OneBot 多 Agent 路由能力。完整教学系统包括：

- Tutor / Manager 角色设计。
- 发言量统计。
- 讨论开始/结束状态机。
- 低活跃成员提醒。
- 讨论报告和可视化图表。

这些内容可见完整项目仓库：`openclaw-iot-tutor-agent`。

## 安全说明

不要提交：

- 真实 QQ 号、群号。
- OneBot accessToken。
- QQBot appId / clientSecret。
- OpenClaw gateway token。
- 真实聊天记录和日志。

## License

MIT

