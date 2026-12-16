import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type SyntheticEvent,
} from "react"
import {
  imageContentRect,
  locatePixel,
  readPixel,
  type PixelPoint,
  type Rgba,
  type Size,
} from "./core/sample-color"
import { SampledColor } from "./sampled-color"
import type { Messages } from "./types"

type Sample = PixelPoint & { rgba: Rgba }

export function PreviewSampler({
  src,
  name,
  width,
  height,
  lang,
  messages: m,
  pickable,
}: {
  src: string
  name: string
  width: number
  height: number
  lang: string
  messages: Messages
  pickable: boolean
}) {
  const stage = useRef<HTMLDivElement>(null)
  const pixels = useRef<ImageData | null>(null)
  const [natural, setNatural] = useState<Size | null>(null)
  const [stageSize, setStageSize] = useState<Size>({ width: 0, height: 0 })
  const [sample, setSample] = useState<Sample | null>(null)
  const hintId = useId()
  const number = useMemo(() => new Intl.NumberFormat(lang), [lang])

  function measureStage() {
    const element = stage.current
    if (!element) return
    setStageSize({ width: element.clientWidth, height: element.clientHeight })
  }

  useEffect(() => {
    measureStage()
    const observer = new ResizeObserver(measureStage)
    observer.observe(stage.current!)
    return () => observer.disconnect()
  }, [])

  function loadPixels(event: SyntheticEvent<HTMLImageElement>) {
    measureStage()
    if (!pickable) return
    const image = event.currentTarget
    const canvas = document.createElement("canvas")
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext("2d", { willReadFrequently: true })
    if (!context) return
    context.drawImage(image, 0, 0)
    pixels.current = context.getImageData(0, 0, canvas.width, canvas.height)
    setNatural({ width: canvas.width, height: canvas.height })
  }

  function sampleAt(clientX: number, clientY: number, target: Element) {
    const imageData = pixels.current
    if (!natural || !imageData) return
    const rect = target.getBoundingClientRect()
    const point = locatePixel(
      { width: rect.width, height: rect.height },
      natural,
      clientX - rect.left,
      clientY - rect.top
    )
    if (!point) return
    setSample({
      ...point,
      rgba: readPixel(imageData.data, natural.width, point.x, point.y),
    })
  }

  function moveSample(event: KeyboardEvent<HTMLButtonElement>) {
    const imageData = pixels.current
    if (!natural || !imageData) return
    const start = sample ?? {
      x: Math.floor((natural.width - 1) / 2),
      y: Math.floor((natural.height - 1) / 2),
    }
    let next: PixelPoint
    switch (event.key) {
      case "ArrowLeft":
        next = { x: Math.max(0, start.x - 1), y: start.y }
        break
      case "ArrowRight":
        next = { x: Math.min(natural.width - 1, start.x + 1), y: start.y }
        break
      case "ArrowUp":
        next = { x: start.x, y: Math.max(0, start.y - 1) }
        break
      case "ArrowDown":
        next = { x: start.x, y: Math.min(natural.height - 1, start.y + 1) }
        break
      default:
        return
    }
    event.preventDefault()
    setSample({
      ...next,
      rgba: readPixel(imageData.data, natural.width, next.x, next.y),
    })
  }

  const content =
    natural && stageSize.width > 0 && stageSize.height > 0
      ? imageContentRect(stageSize, natural)
      : null
  const marker =
    content && natural && sample
      ? {
          left:
            content.left + ((sample.x + 0.5) / natural.width) * content.width,
          top:
            content.top + ((sample.y + 0.5) / natural.height) * content.height,
        }
      : null

  return (
    <figure className="min-w-0 overflow-hidden rounded-lg border bg-card">
      <div className="grid h-36 place-items-center bg-muted sm:h-64">
        <div
          ref={stage}
          className="relative grid h-full w-full place-items-center overflow-hidden"
        >
          <img
            src={src}
            alt={m.preview}
            onLoad={loadPixels}
            className="pointer-events-none h-full min-h-0 w-full object-contain"
          />
          {marker && (
            <span
              aria-hidden="true"
              data-testid="sample-marker"
              className="pointer-events-none absolute z-20 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(15,23,42,0.9)]"
              style={marker}
            />
          )}
          {pickable && (
            <button
              type="button"
              aria-label={m.pickColor}
              aria-describedby={hintId}
              className="absolute inset-0 z-10 cursor-crosshair focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
              onPointerMove={(event: PointerEvent<HTMLButtonElement>) => {
                if (event.pointerType === "mouse") {
                  sampleAt(event.clientX, event.clientY, event.currentTarget)
                }
              }}
              onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
                sampleAt(event.clientX, event.clientY, event.currentTarget)
              }}
              onKeyDown={moveSample}
            />
          )}
        </div>
      </div>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 py-3 text-sm">
        <bdi className="min-w-0 font-medium [overflow-wrap:anywhere]">
          {name}
        </bdi>
        <span dir="ltr" className="text-muted-foreground tabular-nums">
          {number.format(width)} × {number.format(height)}
        </span>
      </figcaption>
      {pickable && (
        <div className="border-t px-4 py-3">
          <p id={hintId} className="text-xs text-muted-foreground">
            {m.pickColorHint}
          </p>
          <div aria-live="polite" className="mt-2">
            {sample && (
              <SampledColor rgba={sample.rgba} lang={lang} messages={m} />
            )}
          </div>
        </div>
      )}
    </figure>
  )
}
