import { getRequestConfig } from "next-intl/server"

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = (await requestLocale) ?? "en"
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
