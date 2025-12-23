import { streamText, type ModelMessage } from "ai"
import { createOpenAI } from "@ai-sdk/openai"

function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "")
  if (!trimmed) return ""
  if (trimmed.endsWith("/v1")) return trimmed
  return `${trimmed}/v1`
}

export async function POST(req: Request) {
  const json = (await req.json().catch(() => null)) as null | {
    messages?: ModelMessage[]
    modelId?: string
    systemPrompt?: string
    proxyBaseUrl?: string
    proxyApiKey?: string
    maxContextTokens?: number | null
    maxOutputTokens?: number | null
  }

  if (!json) {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const messages = json.messages ?? []
  const modelId = json.modelId ?? "gpt-4o"
  const systemPrompt = json.systemPrompt ?? ""
  const proxyBaseUrl = normalizeBaseUrl(json.proxyBaseUrl ?? "")
  const proxyApiKey = json.proxyApiKey ?? ""
  const maxOutputTokens =
    typeof json.maxOutputTokens === "number" && json.maxOutputTokens > 0
      ? Math.floor(json.maxOutputTokens)
      : undefined

  if (!proxyBaseUrl) {
    return Response.json(
      { error: "Missing ProxyAPI Base URL" },
      { status: 400 }
    )
  }

  if (!proxyApiKey) {
    return Response.json({ error: "Missing ProxyAPI API Key" }, { status: 400 })
  }

  const openai = createOpenAI({
    apiKey: proxyApiKey,
    baseURL: proxyBaseUrl,
  })

  const result = streamText({
    model: openai.chat(modelId),
    system: systemPrompt,
    messages,
    ...(maxOutputTokens ? { maxTokens: maxOutputTokens } : {}),
  })

  return result.toUIMessageStreamResponse({
    // Surface finish reason to the client so we can warn on truncation.
    sendFinish: true,
  })
}
