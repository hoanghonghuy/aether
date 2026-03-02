import { validateProxyBaseUrl } from "@/lib/proxy-url"
import { checkRateLimit } from "@/lib/rate-limit"

type ModelApiItem = {
  id?: unknown
  label?: unknown
  context_length?: unknown
  contextLength?: unknown
  context_window?: unknown
  contextWindow?: unknown
  max_context_tokens?: unknown
  maxContextTokens?: unknown
  max_output_tokens?: unknown
  maxOutputTokens?: unknown
  output_tokens?: unknown
  outputTokens?: unknown
}

function toFinitePositiveInt(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return undefined
  return Math.floor(value)
}

export async function POST(req: Request) {
  const rate = await checkRateLimit(req, {
    prefix: "aether:models",
    limit: 60,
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
    proxyBaseUrl?: string
    proxyApiKey?: string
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

  const proxyBaseUrlResult = validateProxyBaseUrl(json.proxyBaseUrl ?? "")
  const proxyApiKey = json.proxyApiKey ?? ""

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

  const res = await fetch(`${proxyBaseUrlResult.proxyBaseUrl}/models`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${proxyApiKey}`,
      "Content-Type": "application/json",
    },
    // This is a proxy to a user-provided URL; don't cache.
    cache: "no-store",
  })

  if (!res.ok) {
    const text = await res.text().catch(() => "")
    return Response.json(
      {
        error: "Failed to fetch models",
        status: res.status,
        detail: text.slice(0, 1000),
      },
      {
        status: 502,
        headers: { "X-RateLimit-Remaining": String(Math.max(0, rate.remaining)) },
      }
    )
  }

  const data = (await res.json().catch(() => null)) as { data?: unknown } | null
  const models: ModelApiItem[] = Array.isArray(data?.data)
    ? (data.data as ModelApiItem[])
    : []

  const items = models
    .map((m) => {
      const id = m.id
      if (typeof id !== "string" || id.length === 0) return null

      const rawContext =
        m.context_length ??
        m.contextLength ??
        m.context_window ??
        m.contextWindow ??
        m.max_context_tokens ??
        m.maxContextTokens

      const rawMaxOutput =
        m.max_output_tokens ?? m.maxOutputTokens ?? m.output_tokens ?? m.outputTokens

      const contextLength = toFinitePositiveInt(rawContext)
      const maxOutputTokens = toFinitePositiveInt(rawMaxOutput)

      return {
        id,
        label: typeof m.label === "string" && m.label.length > 0 ? m.label : id,
        ...(contextLength ? { contextLength } : {}),
        ...(maxOutputTokens ? { maxOutputTokens } : {}),
      }
    })
    .filter(Boolean) as Array<{ id: string; label: string; contextLength?: number; maxOutputTokens?: number }>

  items.sort((a, b) => a.id.localeCompare(b.id))

  return Response.json(
    { models: items },
    {
      headers: { "X-RateLimit-Remaining": String(Math.max(0, rate.remaining)) },
    }
  )
}
