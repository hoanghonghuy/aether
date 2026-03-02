import { streamText, type ModelMessage } from "ai"
import { createOpenAI } from "@ai-sdk/openai"
import { validateProxyBaseUrl } from "@/lib/proxy-url"
import { checkRateLimit } from "@/lib/rate-limit"

export async function POST(req: Request) {
  const rate = await checkRateLimit(req, {
    prefix: "aether:chat",
    limit: 20,
    window: "5 m",
  })

  if (!rate.allowed) {
    const retryAfterSeconds = Math.max(1, Math.ceil((rate.reset - Date.now()) / 1000))
    return Response.json(
      {
        error: "Rate limit exceeded. Please retry later.",
        retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSeconds),
          "X-RateLimit-Remaining": "0",
        },
      }
    )
  }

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
    return Response.json(
      { error: "Invalid JSON body" },
      {
        status: 400,
        headers: { "X-RateLimit-Remaining": String(Math.max(0, rate.remaining)) },
      }
    )
  }

  const messages = json.messages ?? []
  const modelId = json.modelId ?? "gpt-4o"
  const systemPrompt = json.systemPrompt ?? ""
  const proxyBaseUrlResult = validateProxyBaseUrl(json.proxyBaseUrl ?? "")
  const proxyApiKey = json.proxyApiKey ?? ""
  const maxOutputTokens =
    typeof json.maxOutputTokens === "number" && json.maxOutputTokens > 0
      ? Math.floor(json.maxOutputTokens)
      : undefined

  if (!proxyBaseUrlResult.ok) {
    return Response.json(
      { error: proxyBaseUrlResult.error },
      {
        status: 400,
        headers: { "X-RateLimit-Remaining": String(Math.max(0, rate.remaining)) },
      }
    )
  }

  if (!proxyApiKey) {
    return Response.json(
      { error: "Missing ProxyAPI API Key" },
      {
        status: 400,
        headers: { "X-RateLimit-Remaining": String(Math.max(0, rate.remaining)) },
      }
    )
  }

  const openai = createOpenAI({
    apiKey: proxyApiKey,
    baseURL: proxyBaseUrlResult.proxyBaseUrl,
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
    headers: {
      "X-RateLimit-Remaining": String(Math.max(0, rate.remaining)),
    },
  })
}
