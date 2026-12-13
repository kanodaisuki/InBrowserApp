import { mkdir } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { ToolContractError } from "@workspace/tool-sdk"

import {
  createPageLoadersSource,
  createRegistrySource,
  createSearchIndexSource,
  createStaticPathsSource,
} from "./generate/codegen"
import {
  assertDependenciesInSync,
  resolveToolRegistryPaths,
  syncRegistryPackageDependencies,
  writeFileIfChanged,
} from "./generate/io"
import { discoverToolManifestSources, loadToolManifests } from "./generate/load"
import { createSearchSuggestionSources } from "./generate/search-suggestions"
import type {
  ToolRegistryEntrySource,
  ToolRegistryGenerationOptions,
} from "./types"

function parseRequestedTools(value: string | undefined) {
  return (value ?? "")
    .split(",")
    .map((slug) => slug.trim())
    .filter(Boolean)
}

export function selectToolSources(
  sources: readonly ToolRegistryEntrySource[],
  requestedTools: readonly string[]
) {
  if (requestedTools.length === 0) {
    return sources
  }

  const knownSlugs = new Set(sources.map(({ directoryName }) => directoryName))
  const missing = requestedTools.filter((slug) => !knownSlugs.has(slug))

  if (missing.length > 0) {
    throw new ToolContractError("Unknown tool selection.", [
      `TOOL_REGISTRY_TOOLS references missing tool directories: ${missing.join(", ")}.`,
    ])
  }

  const selected = new Set(requestedTools)
  return sources.filter(({ directoryName }) => selected.has(directoryName))
}

async function generateToolRegistryArtifacts(
  options: ToolRegistryGenerationOptions = {}
) {
  const paths = resolveToolRegistryPaths(options)

  // First pass: glob tools/*/package.json (filesystem only, no module imports)
  // and sync the registry's own package.json so workspace symlinks for every
  // discovered tool exist before we try to import their manifests.
  const allSources = await discoverToolManifestSources(paths.toolsRoot)
  const requestedTools = parseRequestedTools(process.env.TOOL_REGISTRY_TOOLS)
  const sources = selectToolSources(allSources, requestedTools)

  // A tool subset keeps every dependency, so installing the full workspace
  // stays valid and the committed package.json keeps its usual shape.
  if (requestedTools.length === 0) {
    const dependenciesChanged = await syncRegistryPackageDependencies(
      paths,
      sources
    )

    assertDependenciesInSync(dependenciesChanged, paths)
  }

  const manifests = await loadToolManifests(sources, allSources)

  await mkdir(paths.generatedRoot, { recursive: true })

  const suggestionSources = createSearchSuggestionSources(
    manifests.map(({ registryEntry }) => registryEntry)
  )

  await Promise.all([
    ...Object.entries(suggestionSources).map(([filename, source]) =>
      writeFileIfChanged(resolve(paths.generatedRoot, filename), source)
    ),
    writeFileIfChanged(paths.registryFile, createRegistrySource(manifests)),
    writeFileIfChanged(
      paths.staticPathsFile,
      createStaticPathsSource(manifests)
    ),
    writeFileIfChanged(
      paths.searchIndexFile,
      createSearchIndexSource(manifests)
    ),
    writeFileIfChanged(
      paths.pageLoadersFile,
      createPageLoadersSource(manifests)
    ),
  ])

  return {
    manifests,
    paths,
  }
}

const isDirectExecution =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectExecution) {
  generateToolRegistryArtifacts().catch((error: unknown) => {
    console.error(
      error instanceof Error
        ? error.message
        : `${JSON.stringify(error, null, 2)}\n`
    )
    process.exitCode = 1
  })
}

export { generateToolRegistryArtifacts, resolveToolRegistryPaths }
