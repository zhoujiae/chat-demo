# chat-demo

基于 Vue 3 + Vite + TypeScript + Element Plus 的 AI 问答页面，配合 Express 提供 `/chat` 接口（支持 DeepSeek 联网检索问答，也支持 Mock 模式）。

前端与接口共用同一个 Vite 开发服务器端口（默认 `5173`），无需单独启动后端进程。

## 项目启动

### 环境要求

- Node.js：`^22.18.0 || >=24.12.0`
- 包管理器：yarn / npm 任选其一（项目已有 `yarn.lock`，推荐 yarn）

### 安装依赖

```bash
cd chat-demo
yarn
```

> 如果因 `npm-run-all2` 的 `engines` 校验失败，可临时执行 `yarn --ignore-engines`，或升级 Node.js 至 `24.15.0+`。

### 启动开发环境

```bash
yarn dev
```

启动后访问：<http://localhost:5173>

此时前端页面与 `/api/*` 接口都运行在 `5173` 端口。

### 环境变量

在项目根目录的 `.env` 中配置：

```dotenv
# 是否强制使用 Mock 回复
USE_MOCK=false
# DeepSeek API Key，未配置时自动走 Mock 模式
DEEPSEEK_API_KEY=your-api-key
# DeepSeek模型
DEEPSEEK_MODEL=deepseek-flash
```

### 其他命令

```bash
# 单独启动后端（监听 3000 端口，仅调试接口时使用）
node server/index.ts

# 类型检查
yarn type-check

# 生产构建
yarn build

# 预览构建产物
yarn preview
```

## 目录结构

```text
chat-demo/
├── server/                     # 服务端（Express）
│   ├── index.ts                # Express 应用入口：中间件、路由注册、可选独立监听 3000
│   ├── chart.ts                # /chat 处理函数：校验参数、调用搜索与模型、返回结果
│   └── types/
│       └── response.ts         # 统一响应类型 ResponseType<T>
├── src/                        # 前端（Vue 3）
│   ├── App.vue                 # 聊天页面：消息列表、输入框、复制/编辑、请求调用
│   ├── main.ts                 # Vue 应用入口
│   └── utils/
│       └── request.ts          # Axios 封装：token、code 拦截、取消请求、重复请求去重
├── public/
│   └── favicon.ico             # 站点图标
├── .env                        # 环境变量（API Key、Mock 开关）
├── vite.config.ts              # Vite 配置：插件、别名、接口中间件挂载 / 代理配置
├── package.json                # 项目依赖与脚本
├── tsconfig.json               # TS 根配置（引用 app / node 两份配置）
├── tsconfig.app.json           # 前端 TS 配置
├── tsconfig.node.json          # Node 侧（vite.config 等）TS 配置
├── auto-imports.d.ts           # unplugin-auto-import 自动生成的声明文件
├── components.d.ts             # unplugin-vue-components 自动生成的组件声明文件
├── index.html                  # 页面入口 HTML
└── yarn.lock                   # 依赖锁文件
```

## 接口配置与挂载（重点）

### 整体链路

```text
浏览器请求 http://localhost:5173/api/chat
        │
        ▼
Vite 开发服务器（5173）
        │  apiServer 插件通过 configureServer 挂载 Express
        │  server.middlewares.use("/api", apiApp)
        ▼
Express 应用（server/index.ts）
        │  去掉 /api 前缀后匹配到 app.post("/chat", handleChat)
        ▼
handleChat（server/chart.ts）
        │  校验参数 → 搜索 → 调用模型 → 返回统一响应
        ▼
{ code: 200, data: { answer, sources }, msg: "success" }
```

### 1. Express 应用入口：`server/index.ts`

- 创建 `express()` 应用并注册中间件：
  1. 日志中间件：打印 `[LOG] 方法 路径`
  2. `express.json()`：解析 JSON 请求体
  3. `app.post("/chat", handleChat)`：聊天接口
  4. 兜底 404 中间件
- 通过 `isMain` 判断是否直接执行：

```ts
const isMain = process.argv[1] === fileURLToPath(import.meta.url)

if (isMain) {
	app.listen(port, () => {
		console.log(`Server is running on port ${port}`)
	})
}

export default app
```

- 直接运行 `node server/index.ts` 时监听 `3000`
- 被 Vite 配置 `import` 时**不会**调用 `listen`，而是作为中间件挂载到 Vite 开发服务器，与前端共享 `5173` 端口

### 2. Vite 挂载配置：`vite.config.ts`

```ts
import apiApp from "./server/index.ts"

function apiServer() {
	return {
		name: "api-server",
		configureServer(server) {
			server.middlewares.use("/api", apiApp)
		},
	}
}
```

- `apiServer()` 是自定义 Vite 插件
- `configureServer` 在 Vite 启动开发服务器时执行
- `server.middlewares.use("/api", apiApp)` 把 Express 应用挂载到 `/api` 前缀下
- 因此前端只需请求 `/api/chat`，就会被转发到 Express 的 `/chat` 路由
- **注意**：必须引入 `server/index.ts` 导出的 Express `app`

### 3. 独立后端代理方案（已注释）

`vite.config.ts` 中保留了原来的代理配置：

```ts
// server: {
//   proxy: {
//     "/api": {
//       target: "http://localhost:3000",
//       changeOrigin: true,
//       rewrite: (path) => path.replace(/^\/api/, ""),
//     },
//   },
// },
```

如需改为「前端 5173 + 独立后端 3000」模式：

1. 取消 `server.proxy` 注释
2. 移除 `plugins` 中的 `apiServer()` 及 `apiApp` 引入
3. 单独执行 `node server/index.ts` 启动 3000 端口后端

### 4. 接口实现：`server/chart.ts`

- 导出 `handleChat`，类型为 `RequestHandler<Record<string, never>, ResponseType<ChatResponse>, ChatRequest>`
- 请求体：

```ts
{
	question: string
	search: "强制搜索" | "仅问答" | "自动"
}
```

- 响应体：

```ts
{
  code: number
  data?: { answer?: string; sources?: { title: string; url: string }[] } | null
  msg?: string
}
```

- `强制搜索`：调用deepseek搜索工具接口 `仅问答`：仅根据已有知识回答 `自动`：使用tools，根据模型判断是否联网搜索
- `设置最大轮循次数`： 3 轮
- 未配置 `DEEPSEEK_API_KEY` 或 `USE_MOCK=true` 时返回 Mock 结果

### 5. 前端请求封装：`src/utils/request.ts`

- `baseURL` 为 `/api`，因此调用 `request.post('/chat', { question })` 实际请求 `/api/chat`
- 请求头添加 `token`（当前 `TOKEN` 为空字符串，接入登录后替换）
- 响应拦截：
  - 当返回体 `code !== 200` 时，提取 `msg` 并 reject
  - 返回 `response.data`，业务代码可直接拿到接口数据
- 请求取消：为每个请求创建 `AbortController`，可调用 `cancelAllRequests()` 取消全部进行中的请求
- 重复请求去重：按「方法 + URL + params + data」生成 key，同一请求尚在进行时先取消旧请求
