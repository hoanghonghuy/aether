"use client"

import * as React from "react"
import { useTranslations } from "next-intl"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useSettingsStore } from "@/stores/settings-store"
import { useTheme } from "next-themes"
import { useChatStore } from "@/stores/chat-store"
import { downloadTextFile } from "@/lib/download"

type ImportedSettingsPayload = {
  locale?: unknown
  sendKey?: unknown
  proxyBaseUrl?: unknown
  proxyApiKey?: unknown
  maxContextTokens?: unknown
  maxOutputTokens?: unknown
  streamPersistThrottleMs?: unknown
  streamMarkdownUpdateIntervalMs?: unknown
  cloudSyncEnabled?: unknown
  supabaseUrl?: unknown
  supabaseAnonKey?: unknown
  systemPromptPresets?: {
    default?: unknown
    concise?: unknown
    code?: unknown
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null
  return value as Record<string, unknown>
}

export function SettingsDialog({
  trigger,
}: {
  trigger: React.ReactNode
}) {
  const t = useTranslations("settings")
  const tChat = useTranslations("chat")

  const {
    settings,
    setLocale,
    setProxyApiKey,
    setProxyBaseUrl,
    clearProxyApiKey,
    setSendKey,
    setMaxContextTokens,
    setMaxOutputTokens,
    setStreamPersistThrottleMs,
    setStreamMarkdownUpdateIntervalMs,
    setCloudSyncEnabled,
    setSupabaseUrl,
    setSupabaseAnonKey,
    setSystemPromptPresets,
  } = useSettingsStore()

  const { theme, setTheme } = useTheme()
  const { exportChatsJson, importChatsJson } = useChatStore()
  const settingsImportRef = React.useRef<HTMLInputElement | null>(null)
  const importRef = React.useRef<HTMLInputElement | null>(null)

  const [open, setOpen] = React.useState(false)
  const [importResult, setImportResult] = React.useState<string | null>(null)
  const [settingsImportResult, setSettingsImportResult] = React.useState<string | null>(null)

  const [locale, setLocalLocale] = React.useState(settings.locale)
  const [proxyBaseUrl, setLocalBaseUrl] = React.useState(settings.proxyBaseUrl)
  const [proxyApiKey, setLocalApiKey] = React.useState(settings.proxyApiKey)
  const [sendKey, setLocalSendKey] = React.useState(settings.sendKey)
  const [maxContextTokens, setLocalMaxContextTokens] = React.useState<string>(
    settings.maxContextTokens == null ? "" : String(settings.maxContextTokens)
  )
  const [maxOutputTokens, setLocalMaxOutputTokens] = React.useState<string>(
    settings.maxOutputTokens == null ? "" : String(settings.maxOutputTokens)
  )
  const [streamPersistThrottleMs, setLocalStreamPersistThrottleMs] = React.useState<string>(
    String(settings.streamPersistThrottleMs)
  )
  const [streamMarkdownUpdateIntervalMs, setLocalStreamMarkdownUpdateIntervalMs] = React.useState<
    "100" | "180" | "300"
  >(String(settings.streamMarkdownUpdateIntervalMs) as "100" | "180" | "300")
  const [cloudSyncEnabled, setLocalCloudSyncEnabled] = React.useState(
    settings.cloudSyncEnabled,
  )
  const [supabaseUrl, setLocalSupabaseUrl] = React.useState(settings.supabaseUrl)
  const [supabaseAnonKey, setLocalSupabaseAnonKey] = React.useState(
    settings.supabaseAnonKey,
  )

  const [presetDefault, setLocalPresetDefault] = React.useState(
    settings.systemPromptPresets.default
  )
  const [presetConcise, setLocalPresetConcise] = React.useState(
    settings.systemPromptPresets.concise
  )
  const [presetCode, setLocalPresetCode] = React.useState(
    settings.systemPromptPresets.code
  )

  React.useEffect(() => {
    if (!open) return
    setLocalLocale(settings.locale)
    setLocalBaseUrl(settings.proxyBaseUrl)
    setLocalApiKey(settings.proxyApiKey)
    setLocalSendKey(settings.sendKey)
    setLocalMaxContextTokens(settings.maxContextTokens == null ? "" : String(settings.maxContextTokens))
    setLocalMaxOutputTokens(settings.maxOutputTokens == null ? "" : String(settings.maxOutputTokens))
    setLocalStreamPersistThrottleMs(String(settings.streamPersistThrottleMs))
    setLocalStreamMarkdownUpdateIntervalMs(
      String(settings.streamMarkdownUpdateIntervalMs) as "100" | "180" | "300"
    )
    setLocalCloudSyncEnabled(settings.cloudSyncEnabled)
    setLocalSupabaseUrl(settings.supabaseUrl)
    setLocalSupabaseAnonKey(settings.supabaseAnonKey)
    setLocalPresetDefault(settings.systemPromptPresets.default)
    setLocalPresetConcise(settings.systemPromptPresets.concise)
    setLocalPresetCode(settings.systemPromptPresets.code)
  }, [
    open,
    settings.cloudSyncEnabled,
    settings.locale,
    settings.proxyApiKey,
    settings.proxyBaseUrl,
    settings.sendKey,
    settings.maxContextTokens,
    settings.maxOutputTokens,
    settings.streamPersistThrottleMs,
    settings.streamMarkdownUpdateIntervalMs,
    settings.supabaseAnonKey,
    settings.supabaseUrl,
    settings.systemPromptPresets.default,
    settings.systemPromptPresets.concise,
    settings.systemPromptPresets.code,
  ])

  const parseOptionalPositiveInt = React.useCallback((value: unknown): number | null => {
    if (value == null) return null
    if (typeof value === "number") {
      if (!Number.isFinite(value)) return null
      const rounded = Math.floor(value)
      return rounded > 0 ? rounded : null
    }
    if (typeof value === "string") {
      const trimmed = value.trim()
      if (!trimmed) return null
      const n = Number(trimmed)
      if (!Number.isFinite(n)) return null
      const rounded = Math.floor(n)
      return rounded > 0 ? rounded : null
    }
    return null
  }, [])

  const exportSettingsJson = React.useCallback(() => {
    const exportObj = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: {
        locale: settings.locale,
        proxyBaseUrl: settings.proxyBaseUrl,
        proxyApiKey: settings.proxyApiKey,
        sendKey: settings.sendKey,
        maxContextTokens: settings.maxContextTokens,
        maxOutputTokens: settings.maxOutputTokens,
        streamPersistThrottleMs: settings.streamPersistThrottleMs,
        streamMarkdownUpdateIntervalMs: settings.streamMarkdownUpdateIntervalMs,
        cloudSyncEnabled: settings.cloudSyncEnabled,
        supabaseUrl: settings.supabaseUrl,
        supabaseAnonKey: settings.supabaseAnonKey,
        systemPromptPresets: settings.systemPromptPresets,
      },
    }

        downloadTextFile(
          `aether-settings-${Date.now()}.json`,
          JSON.stringify(exportObj, null, 2)
    )
  }, [settings])

  const applyImportedSettings = React.useCallback(
    (data: unknown) => {
      const root = asRecord(data)
      const imported =
        root && "settings" in root ? root.settings : root

      const importedRecord = asRecord(imported)

      if (!importedRecord) {
        throw new Error("Invalid settings JSON")
      }

      const importedPayload = importedRecord as ImportedSettingsPayload

      const nextLocale =
        importedPayload.locale === "en" || importedPayload.locale === "vi"
          ? importedPayload.locale
          : null
      const nextSendKey =
        importedPayload.sendKey === "enter" || importedPayload.sendKey === "ctrlEnter"
          ? importedPayload.sendKey
          : null

      const nextProxyBaseUrl =
        typeof importedPayload.proxyBaseUrl === "string" ? importedPayload.proxyBaseUrl : null
      const nextProxyApiKey =
        typeof importedPayload.proxyApiKey === "string" ? importedPayload.proxyApiKey : null

      const nextMaxContextTokens = parseOptionalPositiveInt(importedPayload.maxContextTokens)
      const nextMaxOutputTokens = parseOptionalPositiveInt(importedPayload.maxOutputTokens)
      const nextStreamPersistThrottleMs = parseOptionalPositiveInt(importedPayload.streamPersistThrottleMs)
      const nextStreamMarkdownUpdateIntervalMs =
        importedPayload.streamMarkdownUpdateIntervalMs === 100 ||
        importedPayload.streamMarkdownUpdateIntervalMs === 180 ||
        importedPayload.streamMarkdownUpdateIntervalMs === 300
          ? importedPayload.streamMarkdownUpdateIntervalMs
          : null

      const nextCloudSyncEnabled =
        typeof importedPayload.cloudSyncEnabled === "boolean" ? importedPayload.cloudSyncEnabled : null
      const nextSupabaseUrl =
        typeof importedPayload.supabaseUrl === "string" ? importedPayload.supabaseUrl : null
      const nextSupabaseAnonKey =
        typeof importedPayload.supabaseAnonKey === "string" ? importedPayload.supabaseAnonKey : null

      const importedPresets = importedPayload.systemPromptPresets
      const nextPresetDefault =
        typeof importedPresets?.default === "string" ? importedPresets.default : null
      const nextPresetConcise =
        typeof importedPresets?.concise === "string" ? importedPresets.concise : null
      const nextPresetCode =
        typeof importedPresets?.code === "string" ? importedPresets.code : null

      const localeChanged = nextLocale != null && nextLocale !== settings.locale

      if (nextLocale != null) setLocale(nextLocale)
      if (nextProxyBaseUrl != null) setProxyBaseUrl(nextProxyBaseUrl)
      if (nextProxyApiKey != null) setProxyApiKey(nextProxyApiKey)
      if (nextSendKey != null) setSendKey(nextSendKey)
      setMaxContextTokens(nextMaxContextTokens)
      setMaxOutputTokens(nextMaxOutputTokens)
      if (nextStreamPersistThrottleMs != null) {
        setStreamPersistThrottleMs(Math.max(200, nextStreamPersistThrottleMs))
      }
      if (nextStreamMarkdownUpdateIntervalMs != null) {
        setStreamMarkdownUpdateIntervalMs(nextStreamMarkdownUpdateIntervalMs)
      }
      if (nextCloudSyncEnabled != null) setCloudSyncEnabled(nextCloudSyncEnabled)
      if (nextSupabaseUrl != null) setSupabaseUrl(nextSupabaseUrl)
      if (nextSupabaseAnonKey != null) setSupabaseAnonKey(nextSupabaseAnonKey)
      if (nextPresetDefault != null || nextPresetConcise != null || nextPresetCode != null) {
        const partial: Partial<{ default: string; concise: string; code: string }> = {}
        if (nextPresetDefault != null) partial.default = nextPresetDefault
        if (nextPresetConcise != null) partial.concise = nextPresetConcise
        if (nextPresetCode != null) partial.code = nextPresetCode
        setSystemPromptPresets(partial)
      }

      // Keep form inputs in sync immediately while dialog is open.
      if (nextLocale != null) setLocalLocale(nextLocale)
      if (nextProxyBaseUrl != null) setLocalBaseUrl(nextProxyBaseUrl)
      if (nextProxyApiKey != null) setLocalApiKey(nextProxyApiKey)
      if (nextSendKey != null) setLocalSendKey(nextSendKey)
      setLocalMaxContextTokens(nextMaxContextTokens == null ? "" : String(nextMaxContextTokens))
      setLocalMaxOutputTokens(nextMaxOutputTokens == null ? "" : String(nextMaxOutputTokens))
      if (nextStreamPersistThrottleMs != null) {
        setLocalStreamPersistThrottleMs(String(Math.max(200, nextStreamPersistThrottleMs)))
      }
      if (nextStreamMarkdownUpdateIntervalMs != null) {
        setLocalStreamMarkdownUpdateIntervalMs(String(nextStreamMarkdownUpdateIntervalMs) as "100" | "180" | "300")
      }
      if (nextCloudSyncEnabled != null) setLocalCloudSyncEnabled(nextCloudSyncEnabled)
      if (nextSupabaseUrl != null) setLocalSupabaseUrl(nextSupabaseUrl)
      if (nextSupabaseAnonKey != null) setLocalSupabaseAnonKey(nextSupabaseAnonKey)
      if (nextPresetDefault != null) setLocalPresetDefault(nextPresetDefault)
      if (nextPresetConcise != null) setLocalPresetConcise(nextPresetConcise)
      if (nextPresetCode != null) setLocalPresetCode(nextPresetCode)

      return { localeChanged }
    },
    [
      parseOptionalPositiveInt,
      settings.locale,
      setCloudSyncEnabled,
      setLocale,
      setMaxContextTokens,
      setMaxOutputTokens,
      setStreamPersistThrottleMs,
      setStreamMarkdownUpdateIntervalMs,
      setProxyApiKey,
      setProxyBaseUrl,
      setSendKey,
      setSupabaseAnonKey,
      setSupabaseUrl,
      setSystemPromptPresets,
    ]
  )

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="general" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="general">{t("tabs.general")}</TabsTrigger>
            <TabsTrigger value="connection">{t("tabs.connection")}</TabsTrigger>
            <TabsTrigger value="data">{t("tabs.data")}</TabsTrigger>
            <TabsTrigger value="cloud">{t("tabs.cloud")}</TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="mt-4 space-y-4">
            <div className="grid gap-2">
              <Label>{t("language")}</Label>
              <Select value={locale} onValueChange={(v) => setLocalLocale(v as "en" | "vi")}>
                <SelectTrigger>
                  <SelectValue placeholder={t("language")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="en">{t("languageEn")}</SelectItem>
                  <SelectItem value="vi">{t("languageVi")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label>{t("sendKey")}</Label>
              <Select
                value={sendKey}
                onValueChange={(v) => setLocalSendKey(v as "enter" | "ctrlEnter")}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("sendKey")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="enter">{t("sendKeyEnter")}</SelectItem>
                  <SelectItem value="ctrlEnter">{t("sendKeyCtrlEnter")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label>{t("theme")}</Label>
              <Select value={theme ?? "system"} onValueChange={setTheme}>
                <SelectTrigger>
                  <SelectValue placeholder={t("theme")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="system">{t("themeSystem")}</SelectItem>
                  <SelectItem value="light">{t("themeLight")}</SelectItem>
                  <SelectItem value="dark">{t("themeDark")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Separator />

            <div>
              <div className="text-sm font-medium">{t("systemPromptPresetsTitle")}</div>
              <p className="text-xs text-muted-foreground">{t("systemPromptPresetsDesc")}</p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="presetDefault">{tChat("systemPresets.default")}</Label>
              <Textarea
                id="presetDefault"
                value={presetDefault}
                onChange={(e) => setLocalPresetDefault(e.target.value)}
                className="min-h-[96px]"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="presetConcise">{tChat("systemPresets.concise")}</Label>
              <Textarea
                id="presetConcise"
                value={presetConcise}
                onChange={(e) => setLocalPresetConcise(e.target.value)}
                className="min-h-[96px]"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="presetCode">{tChat("systemPresets.code")}</Label>
              <Textarea
                id="presetCode"
                value={presetCode}
                onChange={(e) => setLocalPresetCode(e.target.value)}
                className="min-h-[96px]"
              />
            </div>
          </TabsContent>

          <TabsContent value="connection" className="mt-4 space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="proxyBaseUrl">{t("baseUrl")}</Label>
              <Input
                id="proxyBaseUrl"
                placeholder="https://proxy.example.com"
                value={proxyBaseUrl}
                onChange={(e) => setLocalBaseUrl(e.target.value)}
                autoComplete="off"
              />
              <p className="text-sm text-muted-foreground">
                {t("baseUrlHelp").split("/v1/chat/completions").map((chunk, idx, arr) =>
                  idx === arr.length - 1 ? (
                    chunk
                  ) : (
                    <React.Fragment key={idx}>
                      {chunk}
                      <span className="font-mono">/v1/chat/completions</span>
                    </React.Fragment>
                  )
                )}
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="proxyApiKey">{t("apiKey")}</Label>
              <Input
                id="proxyApiKey"
                placeholder="sk-..."
                value={proxyApiKey}
                onChange={(e) => setLocalApiKey(e.target.value)}
                autoComplete="off"
                type="password"
              />
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setLocalApiKey("")
                    clearProxyApiKey()
                  }}
                >
                  {t("clearStoredKey")}
                </Button>
                <p className="text-sm text-muted-foreground">{t("clearHelp")}</p>
              </div>
            </div>

            <Separator />

            <div className="grid gap-2">
              <Label htmlFor="maxContextTokens">{t("maxContextTokens")}</Label>
              <Input
                id="maxContextTokens"
                inputMode="numeric"
                placeholder={t("auto")}
                value={maxContextTokens}
                onChange={(e) => setLocalMaxContextTokens(e.target.value)}
                autoComplete="off"
              />
              <p className="text-sm text-muted-foreground">{t("maxContextTokensHelp")}</p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="maxOutputTokens">{t("maxOutputTokens")}</Label>
              <Input
                id="maxOutputTokens"
                inputMode="numeric"
                placeholder={t("auto")}
                value={maxOutputTokens}
                onChange={(e) => setLocalMaxOutputTokens(e.target.value)}
                autoComplete="off"
              />
              <p className="text-sm text-muted-foreground">{t("maxOutputTokensHelp")}</p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="streamPersistThrottleMs">{t("streamPersistThrottleMs")}</Label>
              <Input
                id="streamPersistThrottleMs"
                inputMode="numeric"
                placeholder="1200"
                value={streamPersistThrottleMs}
                onChange={(e) => setLocalStreamPersistThrottleMs(e.target.value)}
                autoComplete="off"
              />
              <p className="text-sm text-muted-foreground">{t("streamPersistThrottleMsHelp")}</p>
            </div>

            <div className="grid gap-2">
              <Label>{t("streamMarkdownUpdateIntervalMs")}</Label>
              <Select
                value={streamMarkdownUpdateIntervalMs}
                onValueChange={(v) => setLocalStreamMarkdownUpdateIntervalMs(v as "100" | "180" | "300")}
              >
                <SelectTrigger>
                  <SelectValue placeholder="180" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="100">100 ms</SelectItem>
                  <SelectItem value="180">180 ms</SelectItem>
                  <SelectItem value="300">300 ms</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-sm text-muted-foreground">{t("streamMarkdownUpdateIntervalMsHelp")}</p>
            </div>
          </TabsContent>

          <TabsContent value="data" className="mt-4 space-y-4">
            <div>
              <div className="text-sm font-medium">{t("dataTitle")}</div>
              <p className="text-xs text-muted-foreground">{t("dataDesc")}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const json = exportChatsJson()
                  downloadTextFile(`aether-chats-${Date.now()}.json`, json)
                  setImportResult(null)
                }}
              >
                {t("exportChats")}
              </Button>

              <input
                ref={importRef}
                type="file"
                accept="application/json"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  try {
                    const text = await file.text()
                    const result = importChatsJson(text)
                    setImportResult(t("importOk", { count: result.imported }))
                  } catch {
                    setImportResult(t("importFailed"))
                  } finally {
                    e.target.value = ""
                  }
                }}
              />

              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setImportResult(null)
                  importRef.current?.click()
                }}
              >
                {t("importChats")}
              </Button>
            </div>

            {importResult ? (
              <p className="text-sm text-muted-foreground">{importResult}</p>
            ) : (
              <p className="text-sm text-muted-foreground">{t("dataHelp")}</p>
            )}

            <Separator />

            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">{t("settingsDataDesc")}</p>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    exportSettingsJson()
                    setSettingsImportResult(null)
                  }}
                >
                  {t("exportSettings")}
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setSettingsImportResult(null)
                    settingsImportRef.current?.click()
                  }}
                >
                  {t("importSettings")}
                </Button>

                <input
                  ref={settingsImportRef}
                  type="file"
                  accept="application/json"
                  hidden
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    try {
                      const text = await file.text()
                      const data = JSON.parse(text)
                      const res = applyImportedSettings(data)
                      setSettingsImportResult(t("settingsImportOk"))
                      if (res.localeChanged) {
                        window.location.reload()
                      }
                    } catch {
                      setSettingsImportResult(t("settingsImportFailed"))
                    } finally {
                      e.target.value = ""
                    }
                  }}
                />
              </div>

              {settingsImportResult ? (
                <p className="text-sm text-muted-foreground">{settingsImportResult}</p>
              ) : (
                <p className="text-sm text-muted-foreground">{t("settingsDataHelp")}</p>
              )}
            </div>
          </TabsContent>

          <TabsContent value="cloud" className="mt-4 space-y-4">
            <div>
              <div className="text-sm font-medium">{t("cloudSyncTitle")}</div>
              <p className="text-xs text-muted-foreground">{t("cloudSyncDesc")}</p>
            </div>

            <Separator />

            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="cloudSyncEnabled">{t("enableSupabase")}</Label>
              <input
                id="cloudSyncEnabled"
                type="checkbox"
                className="h-4 w-4 accent-foreground"
                checked={cloudSyncEnabled}
                onChange={(e) => setLocalCloudSyncEnabled(e.target.checked)}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="supabaseUrl">{t("supabaseUrl")}</Label>
              <Input
                id="supabaseUrl"
                value={supabaseUrl}
                onChange={(e) => setLocalSupabaseUrl(e.target.value)}
                placeholder="https://xxxxx.supabase.co"
                disabled={!cloudSyncEnabled}
                autoComplete="off"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="supabaseAnonKey">{t("supabaseAnonKey")}</Label>
              <Input
                id="supabaseAnonKey"
                value={supabaseAnonKey}
                onChange={(e) => setLocalSupabaseAnonKey(e.target.value)}
                placeholder="anon public key"
                disabled={!cloudSyncEnabled}
                autoComplete="off"
                type="password"
              />
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="secondary" onClick={() => setOpen(false)} type="button">
            {t("cancel")}
          </Button>
          <Button
            type="button"
            onClick={() => {
              const prevLocale = settings.locale

              const parsedMaxContext = maxContextTokens.trim()
              const nextMaxContext = parsedMaxContext
                ? Math.max(0, Number(parsedMaxContext))
                : null
              const parsedMaxOutput = maxOutputTokens.trim()
              const nextMaxOutput = parsedMaxOutput
                ? Math.max(0, Number(parsedMaxOutput))
                : null
              const parsedStreamPersistThrottleMs = streamPersistThrottleMs.trim()
              const nextStreamPersistThrottleMs = parsedStreamPersistThrottleMs
                ? Math.max(200, Number(parsedStreamPersistThrottleMs))
                : settings.streamPersistThrottleMs

              const normalizedMaxContext =
                typeof nextMaxContext === "number" && Number.isFinite(nextMaxContext)
                  ? nextMaxContext
                  : null
              const normalizedMaxOutput =
                typeof nextMaxOutput === "number" && Number.isFinite(nextMaxOutput)
                  ? nextMaxOutput
                  : null
              const normalizedStreamPersistThrottleMs =
                typeof nextStreamPersistThrottleMs === "number" && Number.isFinite(nextStreamPersistThrottleMs)
                  ? Math.floor(nextStreamPersistThrottleMs)
                  : settings.streamPersistThrottleMs
              const normalizedStreamMarkdownUpdateIntervalMs =
                streamMarkdownUpdateIntervalMs === "100" ||
                streamMarkdownUpdateIntervalMs === "180" ||
                streamMarkdownUpdateIntervalMs === "300"
                  ? (Number(streamMarkdownUpdateIntervalMs) as 100 | 180 | 300)
                  : settings.streamMarkdownUpdateIntervalMs

              setLocale(locale)
              setProxyBaseUrl(proxyBaseUrl.trim())
              setProxyApiKey(proxyApiKey)
              setSendKey(sendKey)
              setMaxContextTokens(normalizedMaxContext)
              setMaxOutputTokens(normalizedMaxOutput)
              setStreamPersistThrottleMs(normalizedStreamPersistThrottleMs)
              setStreamMarkdownUpdateIntervalMs(normalizedStreamMarkdownUpdateIntervalMs)
              setCloudSyncEnabled(cloudSyncEnabled)
              setSupabaseUrl(supabaseUrl.trim())
              setSupabaseAnonKey(supabaseAnonKey.trim())
              setSystemPromptPresets({
                default: presetDefault.trim(),
                concise: presetConcise.trim(),
                code: presetCode.trim(),
              })
              setOpen(false)

              if (prevLocale !== locale) {
                document.cookie = `NEXT_LOCALE=${locale}; path=/; max-age=31536000`
                window.location.reload()
              }
            }}
          >
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
