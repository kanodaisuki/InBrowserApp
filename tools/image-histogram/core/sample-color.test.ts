import { describe, expect, it } from "vitest"
import {
  colorWheelPosition,
  imageContentRect,
  locatePixel,
  readPixel,
  rgbToHex,
  rgbToHsv,
} from "./sample-color"

describe("sample color", () => {
  it("reads an RGBA pixel from image data", () => {
    const data = Uint8ClampedArray.of(10, 20, 30, 40, 50, 60, 70, 80)

    expect(readPixel(data, 2, 1, 0)).toEqual({
      r: 50,
      g: 60,
      b: 70,
      a: 80,
    })
  })

  it("formats RGB as uppercase hex", () => {
    expect(rgbToHex(255, 128, 0)).toBe("#FF8000")
    expect(rgbToHex(0, 10, 255)).toBe("#000AFF")
  })

  it("converts RGB to HSV across hue sectors and neutral colors", () => {
    expect(rgbToHsv(255, 0, 0)).toEqual({
      hue: 0,
      saturation: 1,
      value: 1,
    })
    expect(rgbToHsv(255, 0, 128)).toEqual({
      hue: 330,
      saturation: 1,
      value: 1,
    })
    expect(rgbToHsv(0, 255, 0)).toEqual({
      hue: 120,
      saturation: 1,
      value: 1,
    })
    expect(rgbToHsv(0, 255, 255)).toEqual({
      hue: 180,
      saturation: 1,
      value: 1,
    })
    expect(rgbToHsv(0, 0, 255)).toEqual({
      hue: 240,
      saturation: 1,
      value: 1,
    })
    expect(rgbToHsv(255, 0, 1)).toEqual({
      hue: 0,
      saturation: 1,
      value: 1,
    })
    expect(rgbToHsv(128, 128, 128)).toEqual({
      hue: null,
      saturation: 0,
      value: 128 / 255,
    })
    expect(rgbToHsv(0, 0, 0)).toEqual({
      hue: null,
      saturation: 0,
      value: 0,
    })
    expect(rgbToHsv(255, 255, 255)).toEqual({
      hue: null,
      saturation: 0,
      value: 1,
    })
  })

  it("positions hues and saturation on the color wheel", () => {
    expect(colorWheelPosition({ hue: 0, saturation: 1, value: 1 })).toEqual({
      left: 50,
      top: 0,
    })
    const yellow = colorWheelPosition({ hue: 60, saturation: 1, value: 1 })
    expect(yellow.left).toBeCloseTo(93.301, 2)
    expect(yellow.top).toBeCloseTo(25, 2)
    expect(colorWheelPosition({ hue: null, saturation: 0, value: 1 })).toEqual({
      left: 50,
      top: 50,
    })
  })

  it("fits the image within the container without distortion", () => {
    expect(
      imageContentRect({ width: 200, height: 100 }, { width: 50, height: 100 })
    ).toEqual({
      left: 75,
      top: 0,
      width: 50,
      height: 100,
    })
    expect(
      imageContentRect({ width: 100, height: 200 }, { width: 200, height: 100 })
    ).toEqual({
      left: 0,
      top: 75,
      width: 100,
      height: 50,
    })
  })

  it("maps pointer positions to preview pixels and ignores letterboxing", () => {
    const image = { width: 2, height: 1 }
    const container = { width: 200, height: 100 }

    expect(locatePixel(container, image, 0, 0)).toEqual({ x: 0, y: 0 })
    expect(locatePixel(container, image, 199, 99)).toEqual({ x: 1, y: 0 })
    expect(locatePixel(container, image, -1, 50)).toBeNull()
    expect(locatePixel(container, image, 50, -1)).toBeNull()
    expect(locatePixel(container, image, 200, 50)).toBeNull()
    expect(locatePixel(container, image, 50, 100)).toBeNull()

    expect(
      locatePixel({ width: 200, height: 100 }, { width: 1, height: 1 }, 20, 50)
    ).toBeNull()
    expect(
      locatePixel({ width: 200, height: 100 }, { width: 1, height: 1 }, 120, 50)
    ).toEqual({ x: 0, y: 0 })
    expect(
      locatePixel({ width: 100, height: 200 }, { width: 1, height: 1 }, 50, 20)
    ).toBeNull()
  })
})
