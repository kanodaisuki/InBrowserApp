import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import ImageHistogram from "./client"
import { countPixels, createHistogram } from "./core/histogram"
import type { Reply } from "./histogram.worker"
import messages from "./messages/en.json"

class TestWorker {
  static jobs: TestWorker[] = []
  onmessage?: (event: { data: Reply }) => void
  onerror?: () => void
  postMessage = vi.fn()
  terminate = vi.fn()

  constructor() {
    TestWorker.jobs.push(this)
  }
}

const photo = new File(["image"], "photo.png", { type: "image/png" })
const preview = new Blob(["preview"], { type: "image/webp" })
const context = {
  clearRect: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  stroke: vi.fn(),
  fill: vi.fn(),
  drawImage: vi.fn(),
  getImageData: vi.fn((): Pick<ImageData, "data"> => ({
    data: Uint8ClampedArray.of(0, 0, 0, 255),
  })),
}

function histogram() {
  const result = createHistogram()
  countPixels(result, Uint8ClampedArray.of(0, 0, 0, 255, 255, 0, 255, 255))
  return result
}

function chooseFile(container: HTMLElement, file = photo) {
  fireEvent.change(container.querySelector('input[type="file"]')!, {
    target: { files: [file] },
  })
}

function reply(job: TestWorker, value: Reply) {
  act(() => job.onmessage!({ data: value }))
}

function loadPreview({
  pixels,
  width = 4,
  height = 1,
  stageWidth = 400,
  stageHeight = 100,
}: {
  pixels: number[]
  width?: number
  height?: number
  stageWidth?: number
  stageHeight?: number
}) {
  const image = screen.getByRole("img", { name: messages.preview })
  Object.defineProperty(image, "naturalWidth", {
    configurable: true,
    value: width,
  })
  Object.defineProperty(image, "naturalHeight", {
    configurable: true,
    value: height,
  })
  const picker = screen.getByRole("button", { name: messages.pickColor })
  const stage = picker.parentElement!
  Object.defineProperty(stage, "clientWidth", {
    configurable: true,
    value: stageWidth,
  })
  Object.defineProperty(stage, "clientHeight", {
    configurable: true,
    value: stageHeight,
  })
  vi.spyOn(picker, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, stageWidth, stageHeight)
  )
  context.getImageData.mockReturnValue({
    data: Uint8ClampedArray.of(...pixels),
  })
  fireEvent.load(image)
  return { image, picker }
}

function readoutValue(label: string) {
  const group = screen.getByRole("group", { name: messages.sampledColor })
  return within(group).getByText(label).nextElementSibling?.textContent
}

function readoutText() {
  return screen.getByRole("group", { name: messages.sampledColor }).textContent
}

beforeEach(() => {
  vi.clearAllMocks()
  TestWorker.jobs = []
  vi.stubGlobal("Worker", TestWorker)
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:preview")
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {})
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("Image Histogram Viewer", () => {
  it("opens the local picker, plots a sample, and inspects RGB values", () => {
    const { container } = render(
      <ImageHistogram lang="en" messages={messages} />
    )
    const input =
      container.querySelector<HTMLInputElement>('input[type="file"]')!
    const click = vi.spyOn(input, "click")
    fireEvent.click(screen.getByRole("button", { name: messages.chooseImage }))
    expect(click).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole("button", { name: messages.trySample }))
    const job = TestWorker.jobs[0]!
    expect(job.postMessage).toHaveBeenCalledWith("sample")
    expect(screen.getByRole("status").textContent).toContain(messages.loading)
    reply(job, { preview, histogram: histogram(), width: 2, height: 1 })

    expect(
      container
        .querySelector("figcaption")
        ?.textContent?.includes(messages.sampleName)
    ).toBeTruthy()
    expect(screen.getByText("2 × 1")).toBeTruthy()
    expect(
      screen.getByRole("img", { name: messages.preview }).getAttribute("src")
    ).toBe("blob:preview")
    expect(context.stroke).toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: messages.rgb }))
    fireEvent.change(screen.getByRole("combobox", { name: messages.scale }), {
      target: { value: "logarithmic" },
    })
    const slider = screen.getByRole("slider", { name: messages.level })
    fireEvent.change(slider, { target: { value: "255" } })
    expect(slider.getAttribute("aria-valuetext")).toBe(
      "255 · Red 1 · Green 0 · Blue 1"
    )
    expect(screen.getAllByText("50%")).toHaveLength(4)

    const canvas = container.querySelector("canvas")!
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(
      new DOMRect(20, 0, 256, 200)
    )
    fireEvent.pointerMove(canvas, { clientX: 500, pointerType: "mouse" })
    expect((slider as HTMLInputElement).value).toBe("255")
    fireEvent.pointerDown(canvas, { clientX: 1, pointerType: "touch" })
    expect((slider as HTMLInputElement).value).toBe("0")
  })

  it("opens an image pasted from the clipboard", () => {
    render(<ImageHistogram lang="en" messages={messages} />)

    expect(
      fireEvent.paste(window, {
        clipboardData: {
          files: [new File(["text"], "notes.txt", { type: "text/plain" })],
        },
      })
    ).toBe(true)
    expect(TestWorker.jobs).toHaveLength(0)

    expect(fireEvent.paste(window, { clipboardData: { files: [photo] } })).toBe(
      false
    )
    const job = TestWorker.jobs[0]!
    expect(job.postMessage).toHaveBeenCalledWith(photo)

    reply(job, { preview, histogram: histogram(), width: 2, height: 1 })
    expect(screen.getByText("2 × 1")).toBeTruthy()
    expect(screen.getByRole("status").textContent).toContain(photo.name)
  })

  it("replaces pending work and keeps the previous good result on failure", () => {
    const { container, unmount } = render(
      <ImageHistogram lang="en" messages={messages} />
    )
    const picker = container.querySelector('input[type="file"]')!
    const dropzone = picker.parentElement!
    fireEvent.dragOver(dropzone, { dataTransfer: { types: ["text/plain"] } })
    fireEvent.dragOver(dropzone, { dataTransfer: { types: ["Files"] } })
    fireEvent.dragLeave(dropzone, { relatedTarget: picker })
    fireEvent.dragLeave(dropzone, { relatedTarget: null })
    fireEvent.drop(dropzone, { dataTransfer: { files: [] } })
    fireEvent.drop(dropzone, { dataTransfer: { files: [photo] } })

    const first = TestWorker.jobs[0]!
    expect(first.postMessage).toHaveBeenCalledWith(photo)
    const replacement = new File(["valid"], "replacement.png")
    chooseFile(container, replacement)
    expect(first.terminate).toHaveBeenCalledOnce()
    reply(first, { preview, histogram: histogram(), width: 1, height: 1 })
    expect(screen.queryByText(photo.name)).toBeNull()

    const second = TestWorker.jobs[1]!
    reply(second, { preview, histogram: histogram(), width: 2, height: 1 })
    chooseFile(container)
    act(() => TestWorker.jobs[2]!.onerror!())
    expect(screen.getByRole("alert").textContent).toContain(messages.error)
    expect(
      container
        .querySelector("figcaption")
        ?.textContent?.includes(replacement.name)
    ).toBeTruthy()

    chooseFile(container)
    const pending = TestWorker.jobs[3]!
    unmount()
    expect(pending.terminate).toHaveBeenCalledOnce()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview")
  })

  it("samples colors on the preview, plots them on a color wheel, and moves with arrows", () => {
    const { container } = render(
      <ImageHistogram lang="en" messages={messages} />
    )
    chooseFile(container)
    reply(TestWorker.jobs[0]!, {
      preview,
      histogram: histogram(),
      width: 4,
      height: 1,
    })
    const { picker } = loadPreview({
      pixels: [
        255, 128, 0, 255, 128, 128, 128, 255, 10, 20, 30, 0, 10, 20, 30, 128,
      ],
    })

    fireEvent.pointerMove(picker, {
      clientX: 50,
      clientY: 50,
      pointerType: "mouse",
    })
    expect(readoutText()).toContain("#FF8000")
    expect(readoutValue(messages.red)).toBe("255")
    expect(readoutValue(messages.green)).toBe("128")
    expect(readoutValue(messages.blue)).toBe("0")
    expect(readoutValue(messages.hue)).toBe("30°")
    expect(readoutValue(messages.saturation)).toBe("100%")
    expect(readoutValue(messages.value)).toBe("100%")
    expect(screen.getByTestId("sample-marker").style.left).toBe("50px")
    expect(screen.getByTestId("sample-marker").style.top).toBe("50px")
    expect(screen.getByTestId("color-wheel").style.backgroundImage).toContain(
      "conic-gradient"
    )
    expect(
      parseFloat(screen.getByTestId("wheel-marker").style.left)
    ).toBeCloseTo(75, 2)
    expect(
      parseFloat(screen.getByTestId("wheel-marker").style.top)
    ).toBeCloseTo(6.7, 1)

    fireEvent.keyDown(picker, { key: "ArrowRight" })
    expect(readoutValue(messages.hue)).toBe("—")
    expect(screen.getByTestId("wheel-marker").style.left).toBe("50%")
    expect(screen.getByTestId("wheel-marker").style.top).toBe("50%")

    fireEvent.keyDown(picker, { key: "ArrowRight" })
    expect(screen.getByText(messages.transparentPixel)).toBeTruthy()
    expect(
      screen.queryByRole("group", { name: messages.sampledColor })
    ).toBeNull()
    expect(screen.getByTestId("sample-marker").style.left).toBe("250px")

    fireEvent.keyDown(picker, { key: "ArrowRight" })
    expect(screen.queryByText(messages.transparentPixel)).toBeNull()
    expect(readoutText()).toContain("#0A141E")
    expect(readoutValue(messages.red)).toBe("10")
    expect(readoutValue(messages.green)).toBe("20")
    expect(readoutValue(messages.blue)).toBe("30")
    expect(readoutValue(messages.alpha)).toBe("50%")
    expect(readoutValue(messages.hue)).toBe("210°")
    expect(readoutValue(messages.saturation)).toBe("67%")
    expect(readoutValue(messages.value)).toBe("12%")

    fireEvent.keyDown(picker, { key: "ArrowRight" })
    expect(readoutValue(messages.red)).toBe("10")
    fireEvent.keyDown(picker, { key: "ArrowDown" })
    fireEvent.keyDown(picker, { key: "ArrowUp" })
    fireEvent.keyDown(picker, { key: "Enter" })
    expect(readoutValue(messages.red)).toBe("10")
    fireEvent.keyDown(picker, { key: "ArrowLeft" })
    expect(screen.getByText(messages.transparentPixel)).toBeTruthy()
  })

  it("ignores letterboxed pointer positions and waits for the preview pixels", () => {
    const { container } = render(
      <ImageHistogram lang="en" messages={messages} />
    )
    chooseFile(container)
    reply(TestWorker.jobs[0]!, {
      preview,
      histogram: histogram(),
      width: 1,
      height: 1,
    })
    const picker = screen.getByRole("button", { name: messages.pickColor })
    vi.spyOn(picker, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 200, 100)
    )
    fireEvent.pointerDown(picker, {
      clientX: 100,
      clientY: 50,
      pointerType: "touch",
    })
    fireEvent.keyDown(picker, { key: "ArrowRight" })
    expect(
      screen.queryByRole("group", { name: messages.sampledColor })
    ).toBeNull()

    loadPreview({
      pixels: [200, 100, 50, 255],
      width: 1,
      height: 1,
      stageWidth: 200,
      stageHeight: 100,
    })
    fireEvent.pointerMove(picker, {
      clientX: 20,
      clientY: 50,
      pointerType: "mouse",
    })
    expect(
      screen.queryByRole("group", { name: messages.sampledColor })
    ).toBeNull()

    fireEvent.pointerMove(picker, {
      clientX: 120,
      clientY: 50,
      pointerType: "mouse",
    })
    expect(readoutText()).toContain("#C86432")
    expect(screen.getByTestId("sample-marker").style.left).toBe("100px")

    fireEvent.pointerMove(picker, {
      clientX: 20,
      clientY: 50,
      pointerType: "touch",
    })
    expect(readoutText()).toContain("#C86432")
    fireEvent.pointerDown(picker, {
      clientX: 120,
      clientY: 50,
      pointerType: "touch",
    })
    expect(readoutText()).toContain("#C86432")
  })

  it("shows an empty result for transparent pixels and lets the user retry", () => {
    const { container } = render(
      <ImageHistogram lang="en" messages={messages} />
    )
    chooseFile(container)
    reply(TestWorker.jobs[0]!, null)
    expect(screen.getByRole("alert").textContent).toContain(messages.error)

    chooseFile(container)
    reply(TestWorker.jobs[1]!, {
      preview,
      histogram: createHistogram(),
      width: 1,
      height: 1,
    })
    expect(screen.getByRole("status").textContent).toContain(
      messages.transparent
    )
    expect(screen.queryByRole("slider")).toBeNull()
    expect(
      screen.queryByRole("button", { name: messages.pickColor })
    ).toBeNull()
    fireEvent.load(screen.getByRole("img", { name: messages.preview }))
    expect(
      screen.getByRole("button", { name: messages.replaceImage })
    ).toBeTruthy()
  })
})
