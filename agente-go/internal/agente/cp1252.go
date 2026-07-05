// Codificación de texto a Windows-1252 (CP1252), la página de código que el
// agente activa en la impresora (ESC t 16, "WPC1252"). node-thermal-printer
// codifica cada carácter no-ASCII con iconv-lite 'CP1252'; esto lo replica.
//
// Rango cubierto:
//   - ASCII (0x00-0x7F): el mismo byte.
//   - U+00A0..U+00FF: byte = code point (coincide con Latin-1, que CP1252
//     hereda). Aquí caen todos los acentos y signos del español: á é í ó ú ñ Ñ
//     ü ¡ ¿ …, p. ej. ¡ (U+00A1) -> 0xA1 (verificado contra la salida Node).
//   - 0x80..0x9F: los caracteres "especiales" de CP1252 (€ ' ' " " – — … ™ …).
//   - Cualquier otro (Cirílico, CJK, emoji): '?' (0x3F).
//
// Nota de alcance: node-thermal-printer, ante un carácter que la página activa
// no puede imprimir, intenta TODAS las demás páginas y cambia de code page en
// caliente. Ese camino solo se dispara con texto fuera de CP1252 (que no
// aparece en un ticket de abarrotes en español, y que las reglas de marca del
// producto excluyen). Aquí ese caso cae a '?', como hace iconv-lite antes de su
// fallback multi-página. Para el español el resultado es idéntico byte a byte.
package agente

// especialesCP1252 mapea los code points Unicode del rango 0x80-0x9F de CP1252
// a su byte. Los huecos (0x81, 0x8D, 0x8F, 0x90, 0x9D) no existen en CP1252.
var especialesCP1252 = map[rune]byte{
	0x20AC: 0x80, // €
	0x201A: 0x82, // ‚
	0x0192: 0x83, // ƒ
	0x201E: 0x84, // „
	0x2026: 0x85, // …
	0x2020: 0x86, // †
	0x2021: 0x87, // ‡
	0x02C6: 0x88, // ˆ
	0x2030: 0x89, // ‰
	0x0160: 0x8A, // Š
	0x2039: 0x8B, // ‹
	0x0152: 0x8C, // Œ
	0x017D: 0x8E, // Ž
	0x2018: 0x91, // ‘
	0x2019: 0x92, // ’
	0x201C: 0x93, // “
	0x201D: 0x94, // ”
	0x2022: 0x95, // •
	0x2013: 0x96, // –
	0x2014: 0x97, // —
	0x02DC: 0x98, // ˜
	0x2122: 0x99, // ™
	0x0161: 0x9A, // š
	0x203A: 0x9B, // ›
	0x0153: 0x9C, // œ
	0x017E: 0x9E, // ž
	0x0178: 0x9F, // Ÿ
}

// codificarCP1252 convierte un string UTF-8 a bytes CP1252.
func codificarCP1252(s string) []byte {
	out := make([]byte, 0, len(s))
	for _, r := range s {
		switch {
		case r <= 0x7F:
			out = append(out, byte(r))
		case r >= 0xA0 && r <= 0xFF:
			out = append(out, byte(r))
		default:
			if b, ok := especialesCP1252[r]; ok {
				out = append(out, b)
			} else {
				out = append(out, '?')
			}
		}
	}
	return out
}
