import { Ratelimit } from "@upstash/ratelimit"
import { Redis } from "@upstash/redis"

type RateLimitOptions = {
  prefix: string
  limit: number
  window: "1 m" | "5 m" | "10 m" | "1 h"
}

type RateLimitResult = {
  allowed: boolean
  remaining: number
  reset: number
}

let redisInstance: Redis | null | undefined
const ratelimitCache = new Map<string, Ratelimit>()

function getRedis(): Redis | null {
  if (redisInstance !== undefined) return redisInstance

  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN

  if (!url || !token) {
    redisInstance = null
    return redisInstance
  }

  redisInstance = new Redis({ url, token })
  return redisInstance
}

function getRatelimit(options: RateLimitOptions): Ratelimit | null {
  const redis = getRedis()
  if (!redis) return null

  const cacheKey = `${options.prefix}:${options.limit}:${options.window}`
  const cached = ratelimitCache.get(cacheKey)
  if (cached) return cached

  const ratelimit = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(options.limit, options.window),
    prefix: options.prefix,
  })
  ratelimitCache.set(cacheKey, ratelimit)
  return ratelimit
}

function clientIpFromRequest(req: Request): string {
  const forwardedFor = req.headers.get("x-forwarded-for")
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim()
    if (first) return first
  }

  const realIp = req.headers.get("x-real-ip")?.trim()
  if (realIp) return realIp

  return "unknown"
}

export async function checkRateLimit(
  req: Request,
  options: RateLimitOptions
): Promise<RateLimitResult> {
  const ratelimit = getRatelimit(options)
  if (!ratelimit) {
    // If Upstash is not configured, do not block requests.
    return {
      allowed: true,
      remaining: Number.MAX_SAFE_INTEGER,
      reset: Date.now() + 60_000,
    }
  }

  const ip = clientIpFromRequest(req)
  const key = `${options.prefix}:${ip}`
  const result = await ratelimit.limit(key)

  return {
    allowed: result.success,
    remaining: result.remaining,
    reset: result.reset,
  }
}
