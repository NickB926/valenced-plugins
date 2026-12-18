import { ToastActionCreators } from '@valenced/discord/actions'
import { instead } from '@valenced/patcher'
import { React, ReactNative } from '@valenced/react'
import type { FC } from 'react'

// Discord 359+ toasts want open(key, { text, icon: <component> }). Old code
// (ported Vendetta/Kettu plugins) still calls open({ content, icon: <asset id> }),
// and drawing a number as a component crashes the app. This converts the old shape.

const iconCache = new Map<number, FC<any>>()
function assetIcon(id: number): FC<any> {
	let Icon = iconCache.get(id)
	if (!Icon) {
		Icon = (props: any) =>
			React.createElement(ReactNative.Image, {
				source: id,
				resizeMode: 'contain',
				style: [{ width: 18, height: 18 }, props?.style],
			})
		iconCache.set(id, Icon)
	}
	return Icon
}

function fix(t: any): any {
	if (!t || typeof t !== 'object') return t
	const out = { ...t }
	if (out.text == null && out.content != null) out.text = String(out.content)
	const icon = out.icon
	if (typeof icon === 'number') out.icon = assetIcon(icon)
	else if (icon != null && typeof icon !== 'function' && typeof icon !== 'object')
		delete out.icon
	if (out.icon == null) delete out.icon
	delete out.content
	delete out.source
	return out
}

export default plugin({
	start({ cleanup }) {
		const toasts = ToastActionCreators as any
		if (typeof toasts?.open !== 'function') return

		cleanup(
			instead(toasts, 'open', function (args: any[], orig: any) {
				// Old callers: open(toast). Discord would show `undefined` and crash.
				if (args.length === 1 && args[0] && typeof args[0] === 'object') {
					const t = fix(args[0])
					return Reflect.apply(orig, this, [t.key ?? `toastfix-${Date.now()}`, t])
				}
				if (args[1] && typeof args[1] === 'object') args[1] = fix(args[1])
				return Reflect.apply(orig, this, args)
			}),
		)
	},
})
