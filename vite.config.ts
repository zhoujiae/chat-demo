import { fileURLToPath, URL } from "node:url"

import { defineConfig } from "vite"
import vue from "@vitejs/plugin-vue"
import vueJsx from "@vitejs/plugin-vue-jsx"
import vueDevTools from "vite-plugin-vue-devtools"
import AutoImport from "unplugin-auto-import/vite"
import Components from "unplugin-vue-components/vite"
import { ElementPlusResolver } from "unplugin-vue-components/resolvers"
import apiApp from "./server/index.ts"

// 把后端 Express 应用挂载到 Vite 开发服务器，与前端共用 5173 端口
function apiServer() {
	return {
		name: "api-server",
		configureServer(server: {
			middlewares: { use: (path: string, handler: unknown) => void }
		}) {
			server.middlewares.use("/api", apiApp)
		},
	}
}

// https://vite.dev/config/
export default defineConfig({
	plugins: [
		vue(),
		vueJsx(),
		// vueDevTools(),
		apiServer(),
		AutoImport({
			resolvers: [ElementPlusResolver()],
		}),
		Components({
			resolvers: [ElementPlusResolver()],
		}),
	],
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url)),
		},
	},
	// 原来的跨域代理配置（当前已改为挂载到 Vite 中间件，需要独立后端时再取消注释）
	// server: {
	// 	proxy: {
	// 		"/api": {
	// 			target: "http://localhost:3000",
	// 			changeOrigin: true,
	// 			rewrite: (path) => path.replace(/^\/api/, ""),
	// 		},
	// 	},
	// },
})
