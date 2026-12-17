export interface ResponseType<T> {
	code: number
	data?: T | null
	msg?: string
}
