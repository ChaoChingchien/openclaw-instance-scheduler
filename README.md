# 部署指南

## 快速启动（开发）

```bash
# 1. 安装依赖
npm install

# 2. 构建 shared 包
npm run build -w packages/shared

# 3. 初始化数据库
npm run db:migrate

# 4. 创建初始账号（管理员 + 演示团队）
npm run db:seed

# 5. 启动（后端 + 前端同时启动）
npm run dev
```

启动后：
- 管理面板: http://localhost:3000
- API 服务: http://localhost:3001
- WebSocket: ws://localhost:3001/ws

## 演示账号

| 角色 | 邮箱 | 密码 |
|------|------|------|
| 超级管理员 | admin@openclaw.local | admin123 |
| 团队管理员 | demo@openclaw.local | demo123 |

## Docker 部署

```bash
# 构建并启动
docker compose up -d --build

# 查看日志
docker compose logs -f

# 初始化数据库 + 种子数据
docker compose exec server npm run db:migrate
docker compose exec server npm run db:seed

# 停止
docker compose down
```

## 项目结构

```
packages/
  shared/      # 共享类型定义和常量
  server/      # 后端 API + 调度引擎
  web/         # 前端面板 (Next.js)
```

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| SERVER_PORT | 3001 | API 服务器端口 |
| DATABASE_PATH | ./data/scheduler.db | SQLite 数据库路径 |
| WORKSPACE_BASE | ./data/workspaces | 用户文件存储目录 |
| DOCKER_SOCKET | /var/run/docker.sock | Docker 套接字路径 |
| AUTH_SECRET | (开发用) | 加密密钥 |
| LOG_LEVEL | info | 日志级别 |
| NEXT_PUBLIC_API_URL | http://localhost:3001 | 前端访问的 API 地址 |
| NEXT_PUBLIC_WS_URL | ws://localhost:3001/ws | 前端 WebSocket 地址 |
| SEED_SUPER_PASSWORD | admin123 | 种子数据管理员密码 |
