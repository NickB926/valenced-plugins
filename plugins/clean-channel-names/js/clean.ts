export interface Settings {
	/** Turn fancy Unicode letters (bold/script/fullwidth/small caps…) into plain ones. */
	fonts: boolean
	/** Remove emojis and decorative symbols. */
	emojis: boolean
}

export const DefaultSettings: Settings = { fonts: true, emojis: true }

const A = 65
const a = 97

// Letterlike symbols that fill the holes in Unicode's math alphabets.
const LETTERLIKE: Record<number, string> = {
	0x210e: 'h', 0x212c: 'B', 0x2130: 'E', 0x2131: 'F', 0x210b: 'H', 0x2110: 'I', 0x2112: 'L',
	0x2133: 'M', 0x211b: 'R', 0x212f: 'e', 0x210a: 'g', 0x2134: 'o', 0x212d: 'C', 0x210c: 'H',
	0x2111: 'I', 0x211c: 'R', 0x2128: 'Z', 0x2102: 'C', 0x210d: 'H', 0x2115: 'N', 0x2119: 'P',
	0x211a: 'Q', 0x211d: 'R', 0x2124: 'Z',
}

const SMALL_CAPS: Record<string, string> = {
	ᴀ: 'a', ʙ: 'b', ᴄ: 'c', ᴅ: 'd', ᴇ: 'e', ꜰ: 'f', ɢ: 'g', ʜ: 'h', ɪ: 'i', ᴊ: 'j', ᴋ: 'k', ʟ: 'l',
	ᴍ: 'm', ɴ: 'n', ᴏ: 'o', ᴘ: 'p', ǫ: 'q', ʀ: 'r', ꜱ: 's', ᴛ: 't', ᴜ: 'u', ᴠ: 'v', ᴡ: 'w', ʏ: 'y',
	ᴢ: 'z',
}

/** Plain letter/digit for one fancy code point, or undefined if it isn't one. */
function plainChar(cp: number, ch: string): string | undefined {
	// Mathematical alphanumerics: 13 styles × 52 letters (bold, italic, script, fraktur, double-struck, sans, mono…)
	if (cp >= 0x1d400 && cp <= 0x1d6a3) {
		const i = (cp - 0x1d400) % 52
		return String.fromCharCode(i < 26 ? A + i : a + i - 26)
	}
	if (cp >= 0x1d7ce && cp <= 0x1d7ff) return String((cp - 0x1d7ce) % 10)
	if (LETTERLIKE[cp]) return LETTERLIKE[cp]
	// Fullwidth ＡＢＣ ａｂｃ １２３ and punctuation
	if (cp >= 0xff01 && cp <= 0xff5e) return String.fromCharCode(cp - 0xfee0)
	if (cp === 0x3000) return ' '
	// Circled Ⓐ ⓐ ① and parenthesized ⒜
	if (cp >= 0x24b6 && cp <= 0x24cf) return String.fromCharCode(A + cp - 0x24b6)
	if (cp >= 0x24d0 && cp <= 0x24e9) return String.fromCharCode(a + cp - 0x24d0)
	if (cp >= 0x2460 && cp <= 0x2468) return String(cp - 0x245f)
	if (cp === 0x24ea || cp === 0x24ff) return '0'
	if (cp >= 0x249c && cp <= 0x24b5) return String.fromCharCode(a + cp - 0x249c)
	// Squared 🄰, negative circled 🅐, negative squared 🅰
	for (const base of [0x1f130, 0x1f150, 0x1f170])
		if (cp >= base && cp < base + 26) return String.fromCharCode(A + cp - base)
	// Regional indicator letters 🇦 used as text (pairs that form flags are emojis; handled by caller)
	return SMALL_CAPS[ch]
}

// Emojis, pictographs, flags, keycaps, skin tones, joiners and variation selectors.
const EMOJI =
	/[\u{1F000}-\u{1F0FF}\u{1F190}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2300}-\u{23FF}\u{2190}-\u{21FF}\u{25A0}-\u{25FF}\u{3030}\u{303D}\u{3297}\u{3299}\u{1F1E6}-\u{1F1FF}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}\u{2122}\u{2139}]/gu

// Decorations popular in channel names: ・ ┃ │ ꒰꒱ ୨୧ ⋆ ˚ ₊ ⊹ ‧ • « » etc.
const DECOR =
	/[\u{2500}-\u{257F}\u{30FB}\u{FF65}\u{2022}\u{00B7}\u{2027}\u{22C6}\u{02DA}\u{208A}\u{208B}\u{22B9}\u{A830}-\u{A839}\u{A4F8}-\u{A4FF}\u{A490}-\u{A4CF}\u{0B68}\u{0B67}\u{FE31}\u{FE32}\u{FF5C}\u{00A6}\u{00AB}\u{00BB}\u{2039}\u{203A}\u{2E1D}\u{2E1C}\u{02D6}\u{2219}\u{2218}\u{2981}\u{29BF}\u{2726}-\u{2727}\u{2740}-\u{274B}\u{FE52}\u{3002}\u{FF61}\u{2234}\u{2235}\u{2058}\u{2059}\u{205B}\u{205C}\u{205D}\u{2E30}\u{300C}-\u{300F}\u{3010}\u{3011}\u{3014}-\u{301B}\u{FF62}\u{FF63}\u{2E28}\u{2E29}\u{27E6}-\u{27EF}\u{2985}\u{2986}]/gu

/** Channel name in plain text, or the original if nothing would be left. */
export function cleanName(name: string, s: Settings): string {
	let out = name
	if (s.fonts) {
		let plain = ''
		for (const ch of out) {
			const cp = ch.codePointAt(0)!
			plain += plainChar(cp, ch) ?? ch
		}
		out = plain
	}
	if (s.emojis) {
		out = out.replace(EMOJI, '').replace(DECOR, ' ')
		// Leftover separators at the ends ("・general", "┃-gaming-┃") and doubled ones.
		out = out
			.replace(/\s+/g, ' ')
			.replace(/^[\s\-_.|:,~]+|[\s\-_.|:,~]+$/g, '')
			.replace(/\s*-\s*/g, '-')
			.replace(/-{2,}/g, '-')
	}
	out = out.trim()
	return out.length ? out : name
}

/** How many channel names were found / changed this session (shown in settings). */
export const stats = { found: 0, changed: 0, source: '', guilds: 0, learned: 0 }
