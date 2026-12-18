/**
 * Small Kettu/Vendetta compatibility layer on top of the Valenced API, so the
 * AutoCompress logic could be ported unchanged. Only what this plugin uses.
 */
import { ToastActionCreators } from '@valenced/discord/actions'
import { lookupModule } from '@valenced/modules/finders'
import { withName, withProps } from '@valenced/modules/finders/filters'
import { instead as vInstead } from '@valenced/patcher'
import { React as VReact, ReactNative as VReactNative } from '@valenced/react'
import type { JsonStorage } from '@valenced/json-storage'

export const React = VReact
export const ReactNative = VReactNative
export const toasts = ToastActionCreators

// ---------------------------------------------------------------- finders

export function findByProps(...props: string[]): any {
	try {
		const [first, ...rest] = props
		const [exports] = lookupModule((withProps as any)(first, ...rest))
		return exports ?? undefined
	} catch {
		return undefined
	}
}

export function findByName(name: string, _defaultExport = true): any {
	try {
		const [exports] = lookupModule(withName(name))
		return exports ?? undefined
	} catch {
		return undefined
	}
}

// ---------------------------------------------------------------- patcher
// Vendetta argument order: (method, parent, callback). Both are built on
// Valenced `instead` so the callback gets the real `this`, as on Kettu.

type Unpatch = () => void

export function instead(
	method: string,
	parent: any,
	cb: (this: any, args: any[], orig: (...a: any[]) => any) => any,
): Unpatch {
	return vInstead(parent, method, function (this: any, args: any[], orig: any) {
		return cb.call(this, args, orig)
	} as any)
}

export function before(
	method: string,
	parent: any,
	cb: (this: any, args: any[]) => any[] | void,
): Unpatch {
	return vInstead(parent, method, function (this: any, args: any[], orig: any) {
		const next = cb.call(this, args)
		return Reflect.apply(orig, this, Array.isArray(next) ? next : args)
	} as any)
}

// ---------------------------------------------------------------- toasts

let toastSeq = 0
export function showToast(msg: string): void {
	try {
		ToastActionCreators.open(`autocompress-${++toastSeq}`, { text: String(msg) })
	} catch {}
}

// ---------------------------------------------------------------- logger

export const logger = {
	log: (...a: unknown[]) => console.log(...a),
	warn: (...a: unknown[]) => console.warn(...a),
	error: (...a: unknown[]) => console.error(...a),
}

// ---------------------------------------------------------------- storage
// Kettu's `storage` is a plain object you read and assign to. This proxy reads
// from the Valenced JSON storage and writes changes back to it.

let backing: JsonStorage<Record<string, any>> | undefined
const pending: Record<string, any> = {}

export function bindStorage(js: JsonStorage<any>): void {
	backing = js
}

function current(): Record<string, any> {
	return { ...(backing?.cache ?? {}), ...pending }
}

export const storage: Record<string, any> = new Proxy({} as Record<string, any>, {
	get(_, key) {
		if (typeof key !== 'string') return undefined
		return key in pending ? pending[key] : backing?.cache?.[key]
	},
	set(_, key, value) {
		if (typeof key !== 'string') return false
		pending[key] = value
		backing
			?.set({ [key]: value })
			.catch(() => {})
			.finally(() => {
				if (pending[key] === value) delete pending[key]
			})
		return true
	},
	deleteProperty(_, key) {
		if (typeof key !== 'string') return true
		const data = current()
		if (!(key in data)) return true
		delete data[key]
		delete pending[key]
		backing?.set(data, true).catch(() => {})
		return true
	},
	has(_, key) {
		return typeof key === 'string' && key in current()
	},
	ownKeys() {
		return Reflect.ownKeys(current())
	},
	getOwnPropertyDescriptor(_, key) {
		const data = current()
		if (typeof key !== 'string' || !(key in data)) return undefined
		return { value: data[key], writable: true, enumerable: true, configurable: true }
	},
})
