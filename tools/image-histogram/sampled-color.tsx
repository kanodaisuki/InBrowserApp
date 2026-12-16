import { useMemo } from "react"
import {
  colorWheelPosition,
  rgbToHex,
  rgbToHsv,
  type Rgba,
} from "./core/sample-color"
import type { Messages } from "./types"

export function SampledColor({
  rgba,
  lang,
  messages: m,
}: {
  rgba: Rgba
  lang: string
  messages: Messages
}) {
  const number = useMemo(() => new Intl.NumberFormat(lang), [lang])
  const percent = useMemo(
    () =>
      new Intl.NumberFormat(lang, {
        style: "percent",
        maximumFractionDigits: 0,
      }),
    [lang]
  )

  if (rgba.a === 0) {
    return <p className="text-sm">{m.transparentPixel}</p>
  }

  const hsv = rgbToHsv(rgba.r, rgba.g, rgba.b)
  const wheel = colorWheelPosition(hsv)
  const hex = rgbToHex(rgba.r, rgba.g, rgba.b)

  return (
    <div
      role="group"
      aria-label={m.sampledColor}
      className="flex flex-wrap items-center gap-3"
    >
      <div
        aria-hidden="true"
        data-testid="color-wheel"
        className="relative size-28 shrink-0 rounded-full border border-border"
        style={{
          backgroundImage:
            "radial-gradient(circle, #fff 0%, rgba(255,255,255,0) 100%), conic-gradient(from 0deg, #ff0000, #ffff00 60deg, #00ff00 120deg, #00ffff 180deg, #0000ff 240deg, #ff00ff 300deg, #ff0000 360deg)",
        }}
      >
        <span
          data-testid="wheel-marker"
          className="absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(15,23,42,0.9)]"
          style={{
            left: `${wheel.left}%`,
            top: `${wheel.top}%`,
            backgroundColor: hex,
          }}
        />
      </div>
      <div className="min-w-0 flex-1 basis-36">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="grid size-6 shrink-0 place-items-center overflow-hidden rounded border bg-[repeating-conic-gradient(var(--muted)_0%_25%,var(--background)_0%_50%)] bg-size-[8px_8px]"
          >
            <span
              className="block size-full"
              style={{
                backgroundColor: `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${rgba.a / 255})`,
              }}
            />
          </span>
          <bdi dir="ltr" className="font-mono text-sm font-medium">
            {hex}
          </bdi>
        </div>
        <dl className="mt-2 grid gap-1.5 text-xs">
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {(
              [
                ["red", rgba.r],
                ["green", rgba.g],
                ["blue", rgba.b],
              ] as const
            ).map(([key, value]) => (
              <div key={key} className="flex items-baseline gap-1">
                <dt className="text-muted-foreground">{m[key]}</dt>
                <dd className="tabular-nums">
                  <bdi>{number.format(value)}</bdi>
                </dd>
              </div>
            ))}
            {rgba.a < 255 && (
              <div className="flex items-baseline gap-1">
                <dt className="text-muted-foreground">{m.alpha}</dt>
                <dd className="tabular-nums">
                  <bdi>{percent.format(rgba.a / 255)}</bdi>
                </dd>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            <div className="flex items-baseline gap-1">
              <dt className="text-muted-foreground">{m.hue}</dt>
              <dd className="tabular-nums">
                <bdi>
                  {hsv.hue === null ? "—" : `${number.format(hsv.hue)}°`}
                </bdi>
              </dd>
            </div>
            <div className="flex items-baseline gap-1">
              <dt className="text-muted-foreground">{m.saturation}</dt>
              <dd className="tabular-nums">
                <bdi>{percent.format(hsv.saturation)}</bdi>
              </dd>
            </div>
            <div className="flex items-baseline gap-1">
              <dt className="text-muted-foreground">{m.value}</dt>
              <dd className="tabular-nums">
                <bdi>{percent.format(hsv.value)}</bdi>
              </dd>
            </div>
          </div>
        </dl>
      </div>
    </div>
  )
}
