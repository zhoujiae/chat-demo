/* 服务端接口
使用express框架搭建
可单独启动监听端口：3000
也可被Vite配置引入，跟随前端项目挂载到Vite开发服务器上 */
import express, {
	type Express,
	type Request,
	type Response,
	type NextFunction,
} from "express"
import { fileURLToPath } from "node:url"
import handleChat from "./chart.ts"

const app: Express = express()
const port = 3000

// 日志中间件：每次请求都会打印方法和路径
app.use((req: Request, res: Response, next: NextFunction) => {
	console.log(`[LOG] ${req.method} ${req.url}`)
	next()
})
// 解析 JSON 请求体
app.use(express.json())

// /chat接口
app.post("/chat", handleChat)

// 兜底，404 Not Found 中间件
app.use((req: Request, res: Response, next: NextFunction) => {
	res.status(404).json({
		message: "Not Found",
		url: req.url,
		method: req.method,
	})
})

const isMain = process.argv[1] === fileURLToPath(import.meta.url)

// 直接执行本文件时才独立监听 3000 端口；被 Vite 配置引入时挂载到 Vite 开发服务器
if (isMain) {
	app.listen(port, () => {
		console.log(`Server is running on port ${port}`)
	})
}

export default app
