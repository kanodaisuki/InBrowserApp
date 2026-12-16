export type Size = { width: number; height: number }

export type ContentRect = {
  left: number
  top: number
  width: number
  height: number
}

export type PixelPoint = { x: number; y: number }

export type Rgba = { r: number; g: number; b: number; a: number }

export type Hsv = {
  hue: number | null
  saturation: number
  value: number
}

export function readPixel(
  data: Uint8ClampedArray,
  width: number,
  x: number,
  y: number
): Rgba {
  const offset = (y * width + x) * 4
  return {
    r: data[offset]!,
    g: data[offset + 1]!,
    b: data[offset + 2]!,
    a: data[offset + 3]!,
  }
}

export function rgbToHex(r: number, g: number, b: number) {
  return `#${[r, g, b]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`.toUpperCase()
}

export function rgbToHsv(r: number, g: number, b: number): Hsv {
  const red = r / 255
  const green = g / 255
  const blue = b / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const delta = max - min
  const saturation = max === 0 ? 0 : delta / max

  if (delta === 0) return { hue: null, saturation, value: max }

  let sector: number
  if (max === red) {
    sector = (green - blue) / delta
  } else if (max === green) {
    sector = (blue - red) / delta + 2
  } else {
    sector = (red - green) / delta + 4
  }

  const degrees = sector * 60
  const hue = Math.round(degrees < 0 ? degrees + 360 : degrees) % 360
  return { hue, saturation, value: max }
}

export function colorWheelPosition({ hue, saturation }: Hsv) {
  const radians = ((hue ?? 0) * Math.PI) / 180
  const radius = saturation * 50
  return {
    left: 50 + Math.sin(radians) * radius,
    top: 50 - Math.cos(radians) * radius,
  }
}

export function imageContentRect(container: Size, image: Size): ContentRect {
  const scale = Math.min(
    container.width / image.width,
    container.height / image.height
  )
  const width = image.width * scale
  const height = image.height * scale
  return {
    left: (container.width - width) / 2,
    top: (container.height - height) / 2,
    width,
    height,
  }
}

export function locatePixel(
  container: Size,
  image: Size,
  x: number,
  y: number
): PixelPoint | null {
  const rect = imageContentRect(container, image)
  const localX = x - rect.left
  const localY = y - rect.top
  if (
    localX < 0 ||
    localY < 0 ||
    localX >= rect.width ||
    localY >= rect.height
  ) {
    return null
  }
  return {
    x: Math.min(
      image.width - 1,
      Math.floor((localX / rect.width) * image.width)
    ),
    y: Math.min(
      image.height - 1,
      Math.floor((localY / rect.height) * image.height)
    ),
  }
}
