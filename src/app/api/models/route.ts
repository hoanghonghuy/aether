function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "")
  if (!trimmed) return ""
  if (trimmed.endsWith("/v1")) return trimmed
  return `${trimmed}/v1`
}

export async function POST(req: Request) {
  const json = (await req.json().catch(() => null)) as null | {
    proxyBaseUrl?: string
    proxyApiKey?: string
  }

  if (!json) {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const proxyBaseUrl = normalizeBaseUrl(json.proxyBaseUrl ?? "")
  const proxyApiKey = json.proxyApiKey ?? ""

  if (!proxyBaseUrl) {
    return Response.json(
      { error: "Missing ProxyAPI Base URL" },
      { status: 400 }
    )
  }

  if (!proxyApiKey) {
    return Response.json({ error: "Missing ProxyAPI API Key" }, { status: 400 })
  }

  const res = await fetch(`${proxyBaseUrl}/models`, {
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
      { status: 502 }
    )
  }

  const data = (await res.json().catch(() => null)) as any
  const models: any[] = Array.isArray(data?.data) ? data.data : []

  const items = models
    .map((m) => {
      const id = m?.id
      if (typeof id !== "string" || id.length === 0) return null

      const rawContext =
        m?.context_length ??
        m?.contextLength ??
        m?.context_window ??
        m?.contextWindow ??
        m?.max_context_tokens ??
        m?.maxContextTokens

      const rawMaxOutput =
        m?.max_output_tokens ?? m?.maxOutputTokens ?? m?.output_tokens ?? m?.outputTokens

      const contextLength =
        typeof rawContext === "number" && Number.isFinite(rawContext) && rawContext > 0
          ? Math.floor(rawContext)
          : undefined

      const maxOutputTokens =
        typeof rawMaxOutput === "number" && Number.isFinite(rawMaxOutput) && rawMaxOutput > 0
          ? Math.floor(rawMaxOutput)
          : undefined

      return {
        id,
        label: String(m?.label ?? id),
        ...(contextLength ? { contextLength } : {}),
        ...(maxOutputTokens ? { maxOutputTokens } : {}),
      }
    })
    .filter(Boolean) as Array<{ id: string; label: string; contextLength?: number; maxOutputTokens?: number }>

  items.sort((a, b) => a.id.localeCompare(b.id))

  return Response.json({ models: items })
}
