import { getRequestConfig } from "next-intl/server"
import { cookies } from "next/headers"

export default getRequestConfig(async () => {
  const cookieStore = await cookies()
  const requested = cookieStore.get("NEXT_LOCALE")?.value ?? "en"
  const locale = requested === "vi" ? "vi" : "en"

  const messages =
    locale === "vi"
      ? (await import("./messages/vi.json")).default
      : (await import("./messages/en.json")).default

  return {
    locale,
    messages,
  }
})
