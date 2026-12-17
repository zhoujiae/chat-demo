/**
 * 封装axios请求，添加token、管理取消控制器、重复请求去重
 */
import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios"

// token 暂定为空，后续接入登录后替换为真实取值（如 localStorage.getItem('token')）
const TOKEN = ""

interface ApiResponse<T = unknown> {
	code: number
	data: T
	message?: string
	msg?: string
}

type RequestConfig = InternalAxiosRequestConfig & {
	_key?: string
	_controller?: AbortController
}

const service = axios.create({
	baseURL: "/api",
	timeout: 60000,
})

// 正在进行中的请求：key -> AbortController
const pendingMap = new Map<string, AbortController>()

// 稳定序列化，保证对象属性顺序不同也能得到相同的 key
const stableStringify = (value: unknown): string => {
	if (value === null || typeof value !== "object") {
		return JSON.stringify(value)
	}
	if (Array.isArray(value)) {
		return `[${value.map(stableStringify).join(",")}]`
	}
	const obj = value as Record<string, unknown>
	return `{${Object.keys(obj)
		.sort()
		.map((key) => `${JSON.stringify(key)}:${stableStringify(obj[key])}`)
		.join(",")}}`
}

const getRequestKey = (config: InternalAxiosRequestConfig): string => {
	return [
		config.method?.toLowerCase(),
		config.url,
		stableStringify(config.params),
		stableStringify(config.data),
	].join("&")
}

const removePending = (config?: RequestConfig) => {
	if (!config?._key || !config._controller) return
	if (pendingMap.get(config._key) === config._controller) {
		pendingMap.delete(config._key)
	}
}

// 请求拦截：添加 token、管理取消控制器、重复请求去重
service.interceptors.request.use((config) => {
	const cfg = config as RequestConfig

	cfg.headers.set("token", TOKEN)

	const key = getRequestKey(cfg)

	// 同一个接口、同样的请求参数如果还在请求中，先取消旧请求
	const controller = new AbortController()
	const existing = pendingMap.get(key)
	if (existing) {
		existing.abort()
	}

	cfg._key = key
	cfg._controller = controller
	cfg.signal = controller.signal
	pendingMap.set(key, controller)

	return cfg
})

// 响应拦截：code 错误拦截、清理 pending 记录
service.interceptors.response.use(
	(response) => {
		const cfg = response.config as RequestConfig
		removePending(cfg)

		const body = response.data as ApiResponse<{ msg?: string }> | undefined
		if (
			body &&
			typeof body === "object" &&
			"code" in body &&
			body.code !== 200
		) {
			const message =
				body.data?.msg ||
				body.message ||
				body.msg ||
				`请求失败（code: ${body.code}）`
			return Promise.reject(new Error(message))
		}

		return response.data
	},
	(error: AxiosError<ApiResponse<{ msg?: string }>>) => {
		const cfg = error.config as RequestConfig | undefined
		removePending(cfg)

		if (axios.isCancel(error) || error.code === "ERR_CANCELED") {
			return Promise.reject(new Error("请求已取消"))
		}

		const status = error.response?.status
		const statusMessages: Record<number, string> = {
			400: "请求参数错误",
			401: "未授权，请重新登录",
			403: "没有权限访问",
			404: "请求地址不存在",
			500: "服务器内部错误",
		}

		const message =
			error.response?.data?.data?.msg ||
			error.response?.data?.message ||
			error.response?.data?.msg ||
			(status ? statusMessages[status] : "") ||
			error.message ||
			"网络异常"

		return Promise.reject(new Error(message))
	},
)

// 取消所有进行中的请求（如路由切换、组件卸载时调用）
export const cancelAllRequests = () => {
	pendingMap.forEach((controller) => controller.abort())
	pendingMap.clear()
}

export const request = service
export default service
