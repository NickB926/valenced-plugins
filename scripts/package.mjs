// Packages every JS-only plugin into dist/pool/<id>@<version>.zip (manifest.json + index.js
// [+ assets/]), the same layout the Valenced Gradle template produces. Run `bun run build` first.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { zipSync } from 'fflate'

const out = process.argv[2] ?? 'dist/pool'
mkdirSync(out, { recursive: true })

function addDir(files, dir, prefix) {
	for (const name of readdirSync(dir)) {
		const full = join(dir, name)
		if (statSync(full).isDirectory()) addDir(files, full, prefix)
		else files[`${prefix}/${relative(dir, full)}`.replace(/\\/g, '/')] = readFileSync(full)
	}
}

for (const name of readdirSync('plugins')) {
	const dir = join('plugins', name)
	const manifestPath = join(dir, 'manifest.json')
	if (!existsSync(manifestPath)) continue
	const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
	const script = manifest.dist?.script
	const bundle = join(dir, 'build/js/index.js')
	if (script && !existsSync(bundle)) throw new Error(`${name}: missing ${bundle}, run the build first`)

	const files = { 'manifest.json': readFileSync(manifestPath) }
	if (script) files[script] = readFileSync(bundle)
	if (existsSync(join(dir, 'assets'))) addDir(files, join(dir, 'assets'), 'assets')

	const file = `${manifest.id}@${manifest.version}.zip`
	// Fixed mtime so a rebuild of unchanged sources gives the same bytes (and SHA-256).
	writeFileSync(join(out, file), zipSync(files, { mtime: new Date('2026-01-01T00:00:00Z') }))
	console.log(`Packaged ${file}`)
}
