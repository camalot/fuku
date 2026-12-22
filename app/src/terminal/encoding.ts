const CP437_HIGH =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0'

/** Leave C0 control bytes intact for the terminal parser. */
export function decodeCp437(bytes: Uint8Array): string {
  let result = ''
  for (const byte of bytes) result += byte < 128 ? String.fromCharCode(byte) : CP437_HIGH[byte - 128]
  return result
}

export function encodeCp437(text: string): Uint8Array<ArrayBuffer> | null {
  const bytes: number[] = []
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0
    if (code < 128) bytes.push(code)
    else {
      const index = CP437_HIGH.indexOf(char)
      if (index < 0) return null
      bytes.push(index + 128)
    }
  }
  return Uint8Array.from(bytes)
}
