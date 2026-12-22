const MIN_FONT_SIZE = 12

export function fitTerminalFont(
  width: number,
  height: number,
  gridWidth: number,
  gridHeight: number,
  fontSize: number,
  shellFontSize: number,
): number | null {
  if (width <= 0 || height <= 0 || gridWidth <= 0 || gridHeight <= 0) return null
  const scale = Math.min(width / gridWidth, height / gridHeight)
  const minimum = Math.max(MIN_FONT_SIZE, Math.floor(shellFontSize * 0.8))
  return Math.max(minimum, Math.floor(fontSize * scale))
}
