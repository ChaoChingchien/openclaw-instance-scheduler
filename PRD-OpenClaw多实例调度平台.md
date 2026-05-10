# OpenClaw 多实例调度平台 — 产品需求文档

> 版本：v1.0
> 日期：2026-05-01
> 状态：需求草稿

---

## 一、产品概述

### 1.1 产品定位

一个基于 OpenClaw 的多租户 AI Agent 管理平台，支持：

- **单机部署 N 个 OpenClaw 实例**，分别隔离给不同用户
- **用户可自注册、自管理**自己的 Agent
- **用户自带模型**（BYOK — Bring Your Own Key）
- **墓碑式生命周期调度**，最大化资源利用率
- **统一的管理面板 + 用户自助面板**

### 1.2 核心理念

> **"一个机器跑 N 个 Agent，只有被激活时才占用资源。"**

### 1.3 产品愿景

成为 OpenClaw 生态的 "PaaS 层"——让非技术用户也能拥有专属 AI Agent，让运维人员在一台机器上管理上百个实例。

---

## 二、用户故事

### 2.1 管理员

- 作为管理员，我可以在面板上看到所有用户的 Agent 实例状态
- 作为管理员，我可以手动暂停/恢复/销毁任何实例
- 作为管理员，我可以创建/删除/禁用用户
- 作为管理员，我可以设置全局资源上限和调度策略
- 作为管理员，我可以看到每台机器的资源使用情况
- 作为管理员，我可以通过 Telegram Bot 远程管理集群

### 2.2 普通用户

- 作为用户，我可以注册账号并登录面板
- 作为用户，我可以在面板上配置自己的 LLM API Key（BYOK）
- 作为用户，我可以在面板上直接与我的 Agent 对话
- 作为用户，我可以查看 Agent 状态和对话历史
- 作为用户，**我不需要关心底层基础设施**

### 2.3 开发者

- 作为开发者，我可以将墓碑调度做成 Plugin/Skill 安装到 OpenClaw
- 作为开发者，我可以通过 REST API 管理实例
- 作为开发者，我可以自定义调度策略

---

## 三、核心技术架构

### 3.1 整体架构

```
┌──────────────────────────────────────────────────────────┐
│                    用户 Web 面板                          │
│  登录/注册 · Agent配置 · 对话 · 历史 · 用量统计          │
└────────────────────────┬─────────────────────────────────┘
                         │ HTTP/WS
┌────────────────────────▼─────────────────────────────────┐
│                CleoClaw 控制面板（借壳）                   │
│  多组织 · 角色管理 · RBAC · Gateway 管理                 │
├──────────────────────────────────────────────────────────┤
│              墓碑调度 Plugin（核心创新）                   │
│  状态机 · 生命周期 · 自动调度 · 资源监控                 │
├──────────────────────────────────────────────────────────┤
│           OpenClaw Multi-Tenant API（官方）                │
│  BYOK · 租户隔离 · Session管理 · 加密存储                │
├──────────────────────────────────────────────────────────┤
│                Docker 容器层                              │
│  cgroup · port mapping · volumes · networking            │
└──────────────────────────────────────────────────────────┘
```

### 3.2 墓碑生命周期（核心创新）

```
                    RUNNING ──── 任务完成 ────▶  PAUSED
                       ▲                              │
                       │                         超时(10min)
                       │                              ▼
                   新消息到达                    TOMBSTONE(墓碑)
                       ▲                              │
                       │                         久未活动(N天)
                       │                              ▼
                       └──────────────────     ARCHIVED(归档)
                                              (数据保留，完全释放)
```

| 状态 | CPU | 内存 | 唤醒时间 | 说明 |
|------|-----|------|---------|------|
| **RUNNING** | 使用中 | 使用中 | — | 正在处理消息 |
| **PAUSED** | **0%** | ⏳ 保留 | **~5ms** | `docker pause`，进程冻结 |
| **TOMBSTONE** | **0%** | **0 (释放)** | **~3-5s** | 容器停止，元数据保留 |
| **ARCHIVED** | 0% | 0 | 手动 | 长期不活跃，归档 |

### 3.3 自适应调度策略

```
if 内存使用率 < 60%:
    return PAUSED            # 内存充裕，保留在内存
elif 内存使用率 < 80%:
    if 用户最近活跃:
        return PAUSED        # 活跃用户保留
    else:
        return TOMBSTONE     # 不活跃用户释放内存
else:
    return TOMBSTONE         # 谁都别占内存
```

### 3.4 墓碑注册表（Registry）

每个用户实例对应一个注册表条目，用 SQLite 存储：

```json
{
  "zhangsan": {
    "status": "tombstone",
    "lastActive": "2026-05-01T10:30:00Z",
    "tombstoneAt": "2026-05-01T11:00:00Z",
    "totalSessions": 47,
    "totalRuntime": 32400,
    "config": {
      "port": 18789,
      "workspace": "/data/openclaw/zhangsan",
      "model": "claude-sonnet-4-6"
    },
    "stats": {
      "avgMemUsage": 480,
      "avgCpuUsage": 0.12
    }
  }
}
```

---

## 四、功能清单

### 4.1 管理员面板功能

| 功能 | 优先级 | 说明 |
|------|--------|------|
| 用户管理 | P0 | 创建/删除/禁用用户 |
| 实例列表 | P0 | 所有用户实例状态一览 |
| 资源监控 | P0 | 总 CPU/内存/磁盘，每实例用量 |
| 手动控制 | P0 | 暂停/恢复/停止/删除实例 |
| 全局策略配置 | P1 | 默认资源上限、超时时间 |
| 审计日志 | P1 | 操作记录追踪 |
| Telegram 管理 Bot | P1 | 手机端远程管理 |
| 通知告警 | P2 | 资源不足告警 |

### 4.2 用户自助面板功能

| 功能 | 优先级 | 说明 |
|------|--------|------|
| 注册/登录 | P0 | 邮箱/密码注册 |
| BYOK 配置 | P0 | 填入自己的 LLM API Key |
| Agent 对话 | P0 | 面板内直接与 Agent 聊天 |
| 对话历史 | P1 | 查看历史消息 |
| 用量统计 | P1 | Token/费用估算 |
| 模型切换 | P1 | 在配置的模型间切换 |
| 个人设置 | P2 | 语言、主题等 |

### 4.3 墓碑调度引擎（Plugin）

| 功能 | 优先级 | 实现方式 |
|------|--------|---------|
| 任务完成通知 | P0 | Agent Hook → Controller |
| 自动暂停 | P0 | 空闲超时 → `docker pause` |
| 墓碑转换 | P0 | 暂停超时 → `docker stop` |
| 消息唤醒 | P0 | 新消息 → `docker unpause/start` |
| 动态资源调整 | P1 | 负载感知 → 改 cgroup 限制 |
| 自适应策略 | P1 | 多级内存水位降级 |
| 池化预热 | P2 | Warm Pool 高频用户 |

### 4.4 配套 Skill（用户 Agent 侧）

| Skill | 作用 |
|-------|------|
| `tombstone_task_done` | 通知调度器任务完成 |
| `tombstone_status` | 查询所有实例状态 |
| `tombstone_pause` | 手动暂停 |
| `tombstone_resume` | 手动恢复 |
| `tombstone_set_limit` | 动态调整资源限制 |

---

## 五、技术选型

### 5.1 推荐技术栈

| 层 | 推荐技术 | 理由 |
|----|---------|------|
| 面板前端 | Next.js + Tailwind CSS + shadcn/ui | CleoClaw 已验证 |
| 面板后端 | Node.js/Next.js API Routes | 与 OpenClaw 同语言 |
| 认证 | Better Auth | 本地化，无需外部服务 |
| 数据库 | SQLite（轻量）/ PostgreSQL（生产） | 灵活选择 |
| 容器运行时 | Docker + Dockerode | 原生 pause/unpause 支持 |
| OpenClaw 集成 | 官方 Multi-Tenant API（`OPENCLAW_MULTITENANT=1`） | BYOK 开箱即用 |
| Plugin 形态 | OpenClaw Plugin + SKILL.md | 原生生态集成 |
| 部署 | Docker Compose | 单机最简单 |

### 5.2 可选替代方案

| 方案 | 适用场景 | 局限 |
|------|---------|------|
| Clawflux + K8s | 大规模生产 | 太重，需 K8s 运维 |
| Claworc | 快速小规模 | 无用户自注册 |
| CleoClaw + 墓碑 Plugin | ⭐ 中等规模推荐 | 需二次开发 |
| AWS 多租户平台 | AWS 客户 | 锁定 AWS |

### 5.3 关键依赖

| 依赖 | 版本要求 | 说明 |
|------|---------|------|
| Docker Engine | 24+ | 容器运行时，pause/unpause |
| Node.js | 22+ | OpenClaw 运行时 |
| OpenClaw | latest | 包含 Multi-Tenant API |
| Docker Compose | v2+ | 单机编排 |

---

## 六、开发路线图

### Phase 1：墓碑调度引擎（第1-2周）

| 周次 | 任务 | 产出 |
|------|------|------|
| 周1 | Controller 守护进程 | 核心 API 框架 |
| 周1 | Docker lifecycle 管理 | pause/stop/start 封装 |
| 周1 | 墓碑注册表 | SQLite 存储层 |
| 周1 | 基础调度策略 | 定时检查 + 自动降级 |
| 周2 | Plugin 化 | 包装为 OpenClaw Plugin |
| 周2 | 工具注册 | task_done, status, pause, resume |
| 周2 | Task Hook 集成 | 任务完成自动通知 |
| 周2 | E2E 测试 | 完整生命周期验证 |

### Phase 2：多租户 + 用户系统（第3-4周）

| 周次 | 任务 | 产出 |
|------|------|------|
| 周3 | 注册/登录 | Better Auth 集成 |
| 周3 | 角色管理 | Admin / User 角色 |
| 周3 | 组织隔离 | 数据域隔离 |
| 周3 | 接入官方 API | `OPENCLAW_MULTITENANT=1` |
| 周4 | BYOK 加密存储 | AES-256-GCM 加密 |
| 周4 | 独立 Workspace | 租户目录隔离 |
| 周4 | Agent 配置面板 | 模型选择、Key 管理 |

### Phase 3：Web 面板（第5-6周）

| 周次 | 任务 | 产出 |
|------|------|------|
| 周5 | 全局概览 Dashboard | 实例状态、资源使用率 |
| 周5 | 用户列表管理 | CRUD + 状态筛选 |
| 周5 | 实例状态监控 | 状态卡片、热力图 |
| 周5 | 资源使用率图表 | CPU/内存/磁盘 时序图 |
| 周6 | Agent 对话界面 | 流式消息、代码高亮 |
| 周6 | BYOK 配置页面 | Key 输入、验证、加密存储 |
| 周6 | 对话历史 | 分页、搜索、导出 |
| 周6 | 个人设置 | 语言、主题 |

### Phase 4：高阶功能（持续迭代）

- 自适应调度策略优化
- Telegram 管理 Bot
- 用量统计 + 费用追踪
- 消息路由器（长连接分离）
- 多机分布式部署
- 公开注册 + 邀请码
- 数据导出 / 迁移

---

## 七、与现有生态的整合方案

| 现有项目 | 怎么借用 | 需要改什么 |
|---------|---------|-----------|
| **CleoClaw** | 面板框架、用户认证、组织管理 | 加墓碑状态视图 |
| **官方 PR#15334** | Multi-Tenant API + BYOK | 直接启用 feature flag |
| **Command Center** | 系统监控指标 | 复用指标采集逻辑 |
| **SwarmClaw** | 多 Agent 管理 CLI | 加墓碑控制命令 |
| **openclawMU** | 租户隔离模式 | 参考其实现 |
| **Managed Agents** | 容器 Warm Pool | 参考池化策略 |

---

## 八、资源估算

### 8.1 单机容量参考（8 核 32GB）

| 场景 | 同时活跃 | 暂停态 | 墓碑态 | 总用户容量 |
|------|---------|--------|--------|-----------|
| 轻量（512MB/实例） | 5 | 15 | 无限 | 20+ |
| 常规（1GB/实例） | 5 | 10 | 无限 | 15+ |
| 重度（2GB/实例） | 3 | 5 | 无限 | 8+ |

### 8.2 基础设施需求

| 资源 | 要求 | 说明 |
|------|------|------|
| Docker | 24+ | 容器运行时 |
| Node.js | 22+ | OpenClaw 运行时 |
| 磁盘 | 50GB+ SSD | 用户数据 + 日志 |
| 网络 | 公网 IP / 域名 | 用户访问面板 |
| 操作系统 | Linux（推荐 Ubuntu 22.04+） | Docker 原生性能 |

### 8.3 成本估算

| 项目 | 月费 | 说明 |
|------|------|------|
| VPS（8核32G） | $40-80 | 可托管 15-20 个用户 |
| 域名 | $1-2 | 可选 |
| LLM API 费用 | 用户自理（BYOK） | 不产生平台成本 |
| **总计** | **$41-82/月** | 可服务 15-20 用户 |

---

## 九、风险与待决策

### 9.1 已知风险

| 风险 | 影响 | 缓解方案 |
|------|------|---------|
| Docker pause 保留内存 | PAUSED 实例太多可能 OOM | 设置 PAUSED 上限 + 自动降级 TOMBSTONE |
| 冷启动延迟 | 墓碑→活跃需 3-5s | Warm Pool 预加载高频用户 |
| Channel 长连接断开 | 暂停/停止时连接断 | 消息路由器常驻保持 |
| API Key 安全性 | 用户 Key 泄露 | AES-256-GCM 加密，不落日志 |
| OpenClaw 上游变更 | API 接口变化 | Plugin 适配层隔离 |

### 9.2 待决策项

- [ ] 数据库选型：SQLite（轻量）vs PostgreSQL（生产）？
- [ ] 面板框架：复用 CleoClaw 还是从零自建？
- [ ] 是否支持非 Docker 模式（systemd + cgroups）？
- [ ] 本项目走 Plugin 路线还是直接 Fork OpenClaw？
- [ ] 初次目标用户规模？（个人 / 小团队 / SaaS）
- [ ] 是否需要消息路由器组件？（Channel 长连接分离）
- [ ] 定价模式：免费 / 订阅 / 按量？

---

## 十、架构分层接口定义

### 10.1 Controller REST API

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/task/done` | Agent 报告任务完成 |
| POST | `/api/user/message` | 用户新消息到达（唤醒） |
| GET | `/api/status` | 查询所有实例状态 |
| POST | `/api/control` | 手动控制（pause/resume/tombstone） |
| POST | `/api/user/create` | 创建新用户 |
| POST | `/api/limit/set` | 动态调整资源限制 |

### 10.2 Plugin 注册的工具

| 工具名 | 说明 | 调用方 |
|--------|------|--------|
| `tombstone_task_done` | 通知任务完成 | Agent 任务结束后 |
| `tombstone_status` | 查询调度状态 | 管理员 |
| `tombstone_pause` | 手动暂停实例 | 管理员 / 用户 |
| `tombstone_resume` | 手动恢复实例 | 管理员 / 用户 |
| `tombstone_set_limit` | 动态调整 CPU/内存 | 管理员 |

### 10.3 WebSocket 事件流

| 事件 | 方向 | 说明 |
|------|------|------|
| `instance:status_change` | Server→Client | 实例状态变更通知 |
| `instance:resource_update` | Server→Client | 资源使用率更新 |
| `system:alert` | Server→Client | 告警推送 |
| `user:message` | Client→Server | 用户消息（唤醒流程） |

---

## 十一、术语表

| 术语 | 定义 |
|------|------|
| **墓碑（TOMBSTONE）** | 实例已停止，元数据和配置保留，可快速复活 |
| **BYOK** | Bring Your Own Key，用户自带 LLM API Key |
| **Warm Pool** | 预启动的暂停态实例池，实现零延迟唤醒 |
| **消息路由器** | 常驻进程，统一维护所有用户 Channel 长连接 |
| **Controller** | 调度引擎，管理所有实例的生命周期 |
| **墓碑注册表** | 存储所有用户实例元数据的持久化存储 |
| **自适应调度** | 根据系统负载自动决策实例状态的策略引擎 |

---

## 十二、参考项目

| 项目 | 链接 | 用途 |
|------|------|------|
| OpenClaw | https://github.com/openclaw/openclaw | 基础平台 |
| PR#15334 Multi-Tenant | https://github.com/openclaw/openclaw/pull/15334 | 官方多租户 API |
| openclawMU | https://github.com/neul-labs/openclawmu | 多租户 Fork 参考 |
| CleoClaw | https://github.com/kryptobaseddev/cleoclaw | 面板 + 认证参考 |
| Clawflux | https://github.com/gauravprasadgp/clawflux | K8s 部署参考 |
| Claworc | https://github.com/RPLogic-Inc/claworc | 多实例管理参考 |
| Command Center | https://github.com/openclaw/skills (jontsai/command-center) | 监控面板参考 |
| AWS Multi-Tenant | https://github.com/aws-samples/sample-openclaw-multi-tenant-platform | 企业级架构参考 |
| Managed Agents | https://github.com/stainlu/openclaw-managed-agents | 容器池化参考 |
| SwarmClaw | https://github.com/swarmclawai/swarmclaw | Agent 编排参考 |
