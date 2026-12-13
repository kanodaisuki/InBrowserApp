import { describe, expect, test } from "vitest"
import { selectToolSources } from "../packages/tool-registry/src/generate"

const sources = ["alpha", "beta", "gamma"].map((directoryName) => ({
  directoryName,
  packageName: `@tool/${directoryName}`,
  manifestAbsolutePath: `/tools/${directoryName}/manifest.ts`,
  toolRoot: `/tools/${directoryName}`,
}))

describe("tool registry selection", () => {
  test("keeps every discovered tool when no selection is requested", () => {
    expect(selectToolSources(sources, [])).toBe(sources)
  })

  test("keeps only the requested tools", () => {
    expect(
      selectToolSources(sources, ["gamma"]).map(
        ({ directoryName }) => directoryName
      )
    ).toEqual(["gamma"])
  })

  test("rejects slugs without a tools/ directory", () => {
    expect(() => selectToolSources(sources, ["gamma", "missing"])).toThrowError(
      "TOOL_REGISTRY_TOOLS references missing tool directories: missing."
    )
  })
})
