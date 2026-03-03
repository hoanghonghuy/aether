type ProxyValidationResult =
  | { ok: true; proxyBaseUrl: string }
  | { ok: false; error: string }

function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "")
  if (!trimmed) return ""
  if (trimmed.endsWith("/v1")) return trimmed
  return `${trimmed}/v1`
}

function isIpv4(hostname: string): boolean {
  const parts = hostname.split(".")
  if (parts.length !== 4) return false
  return parts.every((part) => {
    if (!/^\d+$/.test(part)) return false
    const value = Number(part)
    return Number.isInteger(value) && value >= 0 && value <= 255
  })
}

function isPrivateOrLoopbackIpv4(hostname: string): boolean {
  if (!isIpv4(hostname)) return false

  const [a, b] = hostname.split(".").map((p) => Number(p))
  if (a === 10) return true
  if (a === 127) return true
  if (a === 0) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  return false
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (host === "localhost" || host.endsWith(".localhost")) return true
  if (host === "::1") return true
  if (host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) return true
  if (isPrivateOrLoopbackIpv4(host)) return true
  return false
}

function allowlistFromEnv(): string[] {
  const raw = process.env.AETHER_PROXY_ALLOWLIST ?? ""
  return raw
    .split(",")
    .map((part) => part.trim())
    .map((part) => {
      if (!part) return ""

      // Accept either plain hostnames or full URLs in env values.
      const withProtocol = /^https?:\/\//i.test(part) ? part : `https://${part}`
      try {
        return new URL(withProtocol).hostname.toLowerCase()
      } catch {
        return part.toLowerCase()
      }
    })
    .filter((part) => part.length > 0)
}

export function validateProxyBaseUrl(rawValue: string): ProxyValidationResult {
  const normalized = normalizeBaseUrl(rawValue)
  if (!normalized) {
    return { ok: false, error: "Missing ProxyAPI Base URL" }
  }

  let parsed: URL
  try {
    parsed = new URL(normalized)
  } catch {
    return { ok: false, error: "Invalid ProxyAPI Base URL" }
  }

  const protocol = parsed.protocol.toLowerCase()
  if (protocol !== "http:" && protocol !== "https:") {
    return { ok: false, error: "ProxyAPI Base URL must use http/https" }
  }

  const hostname = parsed.hostname.toLowerCase()
  const allowlist = allowlistFromEnv()

  if (allowlist.length > 0 && !allowlist.includes(hostname)) {
    return { ok: false, error: "Proxy host is not in allowlist" }
  }

  if (allowlist.length === 0 && isPrivateOrLoopbackHost(hostname)) {
    return { ok: false, error: "Private or loopback proxy hosts are not allowed" }
  }

  if (allowlist.length === 0 && !hostname.includes(".") && !isIpv4(hostname)) {
    return { ok: false, error: "Proxy host must be a public hostname" }
  }

  return { ok: true, proxyBaseUrl: normalizeBaseUrl(parsed.toString()) }
}
