"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import type { UIMessage } from "ai"
import { DefaultChatTransport, convertToModelMessages } from "ai"
import { Chat, useChat } from "@ai-sdk/react"
import {
  Bot,
  Paperclip,
  Send,
  AlertTriangle,
  Copy,
  Check,
  X,
  ChevronDown,
  ChevronRight,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

import { Markdown } from "@/components/aether/markdown"
import { MODEL_OPTIONS, type ModelOption, SYSTEM_PROMPT_PRESETS } from "@/lib/aether-constants"
import { useChatStore } from "@/stores/chat-store"
import { useSettingsStore } from "@/stores/settings-store"
import { cn } from "@/lib/utils"
import { SystemPromptDialog } from "@/components/aether/system-prompt-dialog"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"

function extractThinking(raw: string): { answer: string; thinking: string | null } {
  // Heuristic for malformed outputs: if the model emits a closing tag without
  // an opening tag, treat the prefix as thinking.
  const closingOnlyIdx = raw.toLowerCase().indexOf("</think>")
  if (closingOnlyIdx !== -1 && raw.toLowerCase().indexOf("<think") === -1) {
    const thinking = raw.slice(0, closingOnlyIdx).trim()
    const answer = raw.slice(closingOnlyIdx + "</think>".length).trim()
    if (thinking && answer) return { answer, thinking }
  }

  const re = /<think>([\s\S]*?)<\/think>/gi
  const matches: string[] = []
  let answer = raw

  let m: RegExpExecArray | null
  while ((m = re.exec(raw)) !== null) {
    const chunk = (m[1] ?? "").trim()
    if (chunk) matches.push(chunk)
  }

  if (matches.length) {
    answer = raw.replace(re, "").trim()
    return { answer, thinking: matches.join("\n\n") }
  }

  // Fallback: some models prefix with "Thinking:" / "Reasoning:" blocks.
  const simple = /^(?:\s*(?:thinking|reasoning)\s*:\s*)([\s\S]*?)(?:\n\n|$)([\s\S]*)$/i
  const sm = raw.match(simple)
  if (sm) {
    const thinking = (sm[1] ?? "").trim()
    const rest = (sm[2] ?? "").trim()
    if (thinking && rest) return { answer: rest, thinking }
  }

  return { answer: raw, thinking: null }
}

function stripThinkingFromText(raw: string): string {
  // Used for streaming mode to avoid showing raw <think> blocks,
  // while still keeping rendering cheap (no markdown parsing).
  const lower = raw.toLowerCase()
  const closingOnlyIdx = lower.indexOf("</think>")
  if (closingOnlyIdx !== -1 && lower.indexOf("<think") === -1) {
    const after = raw.slice(closingOnlyIdx + "</think>".length).trim()
    return after
  }

  const re = /<think>[\s\S]*?<\/think>/gi
  const withoutTags = raw.replace(re, "").trim()

  // Fallback: some models prefix with "Thinking:" / "Reasoning:" blocks.
  const simple = /^(?:\s*(?:thinking|reasoning)\s*:\s*)([\s\S]*?)(?:\n\n|$)([\s\S]*)$/i
  const sm = withoutTags.match(simple)
  if (sm) {
    const rest = (sm[2] ?? "").trim()
    if (rest) return rest
  }

  return withoutTags
}

function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "")
  if (!trimmed) return ""
  if (trimmed.endsWith("/v1")) return trimmed
  return `${trimmed}/v1`
}

function messageText(message: UIMessage): string {
  return message.parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("")
}

function persistenceSignature(messages: UIMessage[]): string {
  const last = messages[messages.length - 1]
  const lastId = last?.id ?? ""
  const lastRole = last?.role ?? ""
  const lastTextLen = last ? messageText(last).length : 0
  return `${messages.length}|${lastId}|${lastRole}|${lastTextLen}`
}

function estimateTokensFromText(text: string): number {
  // Cross-provider approximation; used only for client-side trimming.
  // Rough heuristic: ~4 chars/token for English-like text.
  return Math.ceil(text.length / 4)
}

function trimMessagesToApproxContextLimit(args: {
  messages: UIMessage[]
  systemPrompt: string
  maxContextTokens: number
}): UIMessage[] {
  const { messages, systemPrompt, maxContextTokens } = args
  if (!Number.isFinite(maxContextTokens) || maxContextTokens <= 0) return messages

  const budget = Math.max(1, Math.floor(maxContextTokens))
  let used = estimateTokensFromText(systemPrompt ?? "")

  const kept: UIMessage[] = []
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i]!
    const text = messageText(m)
    const cost = estimateTokensFromText(text)

    // Always keep the most recent message.
    if (kept.length === 0) {
      kept.push(m)
      used += cost
      continue
    }

    if (used + cost > budget) break
    kept.push(m)
    used += cost
  }

  return kept.reverse()
}

function defaultTokenLimitsForModel(modelId: string): {
  maxContextTokens: number
  maxOutputTokens: number
} {
  const id = (modelId ?? "").toLowerCase()

  // NOTE: These are best-effort fallbacks used when the proxy does not return
  // per-model metadata. They are not guaranteed; users can override in Settings.
  if (id.startsWith("claude-")) return { maxContextTokens: 200_000, maxOutputTokens: 4_096 }
  if (id.startsWith("gpt-")) return { maxContextTokens: 400_000, maxOutputTokens: 4_096 }
  if (id.startsWith("gemini-")) return { maxContextTokens: 1_000_000, maxOutputTokens: 8_192 }
  if (id.startsWith("deepseek-")) return { maxContextTokens: 128_000, maxOutputTokens: 8_192 }
  if (id.startsWith("qwen")) return { maxContextTokens: 256_000, maxOutputTokens: 8_192 }
  if (id.startsWith("kimi-")) return { maxContextTokens: 128_000, maxOutputTokens: 8_192 }
  if (id.startsWith("glm-")) return { maxContextTokens: 128_000, maxOutputTokens: 4_096 }
  if (id.startsWith("minimax-")) return { maxContextTokens: 128_000, maxOutputTokens: 4_096 }

  return { maxContextTokens: 128_000, maxOutputTokens: 4_096 }
}

function transcriptText(
  messages: UIMessage[],
  labels: { user: string; assistant: string; system: string }
): string {
  return messages
    .map((m) => {
      const role =
        m.role === "user" ? labels.user : m.role === "assistant" ? labels.assistant : labels.system
      const text = messageText(m).trimEnd()
      return `${role}: ${text}`
    })
    .join("\n\n")
    .trim()
}

function transcriptMarkdown(
  messages: UIMessage[],
  labels: { user: string; assistant: string; system: string }
): string {
  const parts: string[] = []

  for (const m of messages) {
    const label =
      m.role === "user" ? labels.user : m.role === "assistant" ? labels.assistant : labels.system
    const text = messageText(m).trimEnd()

    parts.push(`## ${label}`)
    parts.push("")

    if (m.role === "user" || m.role === "system") {
      // Keep user/system content exact and prevent accidental markdown formatting.
      parts.push("```text")
      parts.push(text)
      parts.push("```")
    } else {
      // Assistant content is already markdown.
      parts.push(text)
    }

    parts.push("")
    parts.push("---")
    parts.push("")
  }

  return parts.join("\n").trim()
}

type AttachedText = {
  name: string
  content: string
}

async function readTextFile(file: File, maxChars: number): Promise<AttachedText> {
  const text = await file.text()
  const clipped = text.length > maxChars ? text.slice(0, maxChars) + "\n…(truncated)" : text
  return { name: file.name, content: clipped }
}

function MessageBubble({
  message,
  renderPlainText,
  streamUpdateIntervalMs,
}: {
  message: UIMessage
  renderPlainText: boolean
  streamUpdateIntervalMs: 100 | 180 | 300
}) {
  const t = useTranslations("chat")

  const isUser = message.role === "user"
  const raw = messageText(message)
  const { answer, thinking } = React.useMemo(() => {
    if (isUser) return { answer: raw, thinking: null }
    if (renderPlainText) return { answer: stripThinkingFromText(raw), thinking: null }
    return extractThinking(raw)
  }, [isUser, raw, renderPlainText])
  const [copied, setCopied] = React.useState(false)
  const [openThinking, setOpenThinking] = React.useState(false)
  const [streamPreview, setStreamPreview] = React.useState("")
  const streamPreviewTimerRef = React.useRef<number | null>(null)
  const lastPreviewAtRef = React.useRef(0)
  const latestAnswerRef = React.useRef("")

  React.useEffect(() => {
    if (!renderPlainText) {
      if (streamPreviewTimerRef.current != null) {
        window.clearTimeout(streamPreviewTimerRef.current)
        streamPreviewTimerRef.current = null
      }
      lastPreviewAtRef.current = 0
      latestAnswerRef.current = ""
      setStreamPreview("")
      return
    }

    latestAnswerRef.current = answer

    const throttleMs = streamUpdateIntervalMs
    const now = Date.now()
    const elapsed = now - lastPreviewAtRef.current

    if (elapsed >= throttleMs) {
      setStreamPreview(answer)
      lastPreviewAtRef.current = now
      return
    }

    if (streamPreviewTimerRef.current == null) {
      const remaining = throttleMs - elapsed
      streamPreviewTimerRef.current = window.setTimeout(() => {
        streamPreviewTimerRef.current = null
        setStreamPreview(latestAnswerRef.current)
        lastPreviewAtRef.current = Date.now()
      }, remaining)
    }
  }, [answer, renderPlainText, streamUpdateIntervalMs])

  React.useEffect(() => {
    return () => {
      if (streamPreviewTimerRef.current != null) {
        window.clearTimeout(streamPreviewTimerRef.current)
        streamPreviewTimerRef.current = null
      }
    }
  }, [])

  return (
    <div
      className={cn(
        "flex w-full gap-3",
        isUser ? "justify-end" : "justify-start"
      )}
    >
      {!isUser ? (
        <div className="mt-1 flex h-8 w-8 items-center justify-center rounded-full border bg-background">
          <Bot className="h-4 w-4" />
        </div>
      ) : null}

      <div
        className={cn(
          // Reserve space for the top-right copy button so text doesn't render underneath it.
          "group relative max-w-[min(720px,100%)] rounded-2xl py-3 pl-4 pr-12 text-sm shadow-sm",
          isUser
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-foreground"
        )}
      >
        <div className="absolute right-2 top-2">
          <Button
            type="button"
            size="icon-sm"
            variant={isUser ? "secondary" : "secondary"}
            className={cn(
              "opacity-100 md:opacity-0 md:group-hover:opacity-100 active:scale-95",
              isUser && "bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20"
            )}
            onClick={async () => {
              await navigator.clipboard.writeText(raw)
              setCopied(true)
              window.setTimeout(() => setCopied(false), 2000)
            }}
            aria-label={copied ? t("copied") : t("copyMessage")}
          >
            {copied ? <Check /> : <Copy />}
          </Button>
        </div>

        {isUser ? (
          <div className="whitespace-pre-wrap">{answer}</div>
        ) : renderPlainText ? (
          streamPreview.trim().length > 0 ? (
            <Markdown content={streamPreview} />
          ) : (
            <div className="inline-flex items-center gap-1 text-muted-foreground" aria-label={t("typing")}>
              <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.2s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.1s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60" />
            </div>
          )
        ) : (
          <div className="space-y-3">
            {thinking ? (
              <Collapsible open={openThinking} onOpenChange={setOpenThinking}>
                <div className="rounded-md border bg-background/50">
                  <CollapsibleTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs text-muted-foreground",
                        "hover:text-foreground"
                      )}
                    >
                      <span>{t("thinking")}</span>
                      {openThinking ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="border-t px-3 py-2">
                      <div className="max-h-48 overflow-y-auto pr-2">
                        <Markdown content={"```text\n" + thinking + "\n```"} />
                      </div>
                    </div>
                  </CollapsibleContent>
                </div>
              </Collapsible>
            ) : null}

            {answer ? <Markdown content={answer} /> : null}
          </div>
        )}
      </div>
    </div>
  )
}

const MemoMessageBubble = React.memo(MessageBubble)

function replaceMessageText(message: UIMessage, nextText: string): UIMessage {
  const hasText = message.parts.some((part) => part.type === "text")
  if (!hasText) return message

  const nextParts = message.parts.map((part) =>
    part.type === "text" ? { ...part, text: nextText } : part
  )

  return {
    ...message,
    parts: nextParts,
  }
}

const MessagesPane = React.memo(function MessagesPane({
  listRef,
  messages,
  status,
  error,
  streamUpdateIntervalMs,
  lastAssistantId,
  lastAssistantFinishReason,
  timings,
  editingMessageId,
  editingDraft,
  onStartEdit,
  onChangeEditingDraft,
  onCancelEdit,
  onSaveEdit,
  onRequestDeleteMessage,
  onRetry,
  onDismiss,
}: {
  listRef: React.RefObject<HTMLDivElement | null>
  messages: UIMessage[]
  status: string
  error: Error | undefined
  streamUpdateIntervalMs: 100 | 180 | 300
  lastAssistantId: string | null
  lastAssistantFinishReason: string | null
  timings: Record<string, number>
  editingMessageId: string | null
  editingDraft: string
  onStartEdit: (message: UIMessage) => void
  onChangeEditingDraft: (value: string) => void
  onCancelEdit: () => void
  onSaveEdit: () => void
  onRequestDeleteMessage: (message: UIMessage) => void
  onRetry: () => void
  onDismiss: () => void
}) {
  const t = useTranslations("chat")

  const streamingLatestAssistantId =
    status === "streaming" || status === "submitted" ? lastAssistantId : null

  return (
    <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto bg-muted/10 px-3 py-6">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        {messages.length === 0 ? (
          <div className="py-20 text-center text-sm text-muted-foreground">
            {t("startConversation")}
          </div>
        ) : null}

        {messages.map((m) => (
          <div key={m.id} className="group space-y-1">
            <MemoMessageBubble
              message={m}
              streamUpdateIntervalMs={streamUpdateIntervalMs}
              renderPlainText={
                m.role === "assistant" && streamingLatestAssistantId != null && m.id === streamingLatestAssistantId
              }
            />

            {m.role === "assistant" &&
            status === "ready" &&
            m.id === lastAssistantId &&
            lastAssistantFinishReason === "length" ? (
              <div className="pl-11 text-xs text-amber-600">
                {t("truncatedWarning")}
              </div>
            ) : null}

            {m.role === "assistant" && m.id === lastAssistantId && timings[m.id] ? (
              <div className="pl-11 text-xs text-muted-foreground">
                {t("generatedIn", { seconds: (timings[m.id] / 1000).toFixed(1) })}
              </div>
            ) : null}

            {status === "ready" ? (
              <div
                className={cn(
                  "mt-1 flex gap-1",
                  m.role === "assistant"
                    ? "justify-start pl-11 opacity-100 transition-opacity md:opacity-0 md:pointer-events-none md:group-hover:opacity-100 md:group-hover:pointer-events-auto"
                    : "justify-end pr-1"
                )}
              >
                {editingMessageId === m.id ? null : (
                  <>
                    {m.role === "user" ? (
                      <Button type="button" variant="ghost" size="sm" onClick={() => onStartEdit(m)}>
                        {t("edit")}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => onRequestDeleteMessage(m)}
                    >
                      {t("delete")}
                    </Button>
                  </>
                )}
              </div>
            ) : null}

            {m.role === "user" && editingMessageId === m.id ? (
              <div className="mt-2 flex justify-end">
                <div className="w-full max-w-[min(720px,100%)] space-y-2">
                  <Textarea
                    value={editingDraft}
                    onChange={(e) => onChangeEditingDraft(e.target.value)}
                    className="min-h-[96px] rounded-xl bg-background"
                  />
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" size="sm" onClick={onCancelEdit}>
                      {t("cancel")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={onSaveEdit}
                      disabled={editingDraft.trim().length === 0}
                    >
                      {t("save")}
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ))}

        {status === "submitted" ? (
          <div className="flex items-start gap-3">
            <div className="mt-1 flex h-8 w-8 items-center justify-center rounded-full border bg-background">
              <Bot className="h-4 w-4" />
            </div>

            <div className="max-w-[min(720px,100%)] rounded-2xl bg-muted px-4 py-3 text-sm text-foreground shadow-sm">
              <span className="sr-only">{t("typing")}</span>
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.2s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.1s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60" />
              </span>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 text-destructive" />
              <div className="flex-1">
                <div className="font-medium">{t("requestFailed")}</div>
                <div className="text-muted-foreground">{error.message}</div>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
                  {t("retry")}
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={onDismiss}>
                  {t("dismiss")}
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
})

export function ChatPanel() {
  const t = useTranslations("chat")

  const {
    chats,
    activeChatId,
    newChat,
    upsertActiveChatMessages,
    setActiveChatModelId,
    setActiveChatSystemPresetId,
    setActiveChatSystemPrompt,
    setAvailableModelIds,
  } = useChatStore()

  const { settings, setMaxContextTokens, setMaxOutputTokens } = useSettingsStore()

  const [availableModels, setAvailableModels] = React.useState<ModelOption[]>(
    MODEL_OPTIONS
  )
  const [modelsStatus, setModelsStatus] = React.useState<
    "idle" | "loading" | "ready" | "error"
  >("idle")
  const [modelsError, setModelsError] = React.useState<string | null>(null)

  const activeChat = React.useMemo(
    () => chats.find((c) => c.id === activeChatId) ?? null,
    [activeChatId, chats]
  )

  const [lastAssistantFinishReason, setLastAssistantFinishReason] = React.useState<string | null>(
    null
  )

  const systemPromptValue = React.useMemo(() => {
    const presetId = activeChat?.systemPresetId ?? "default"
    if (presetId === "custom") return activeChat?.systemPrompt ?? ""
    if (presetId === "default") return settings.systemPromptPresets.default
    if (presetId === "concise") return settings.systemPromptPresets.concise
    if (presetId === "code") return settings.systemPromptPresets.code
    return activeChat?.systemPrompt ?? ""
  }, [
    activeChat?.systemPresetId,
    activeChat?.systemPrompt,
    settings.systemPromptPresets.default,
    settings.systemPromptPresets.concise,
    settings.systemPromptPresets.code,
  ])

  React.useEffect(() => {
    const baseUrl = normalizeBaseUrl(settings.proxyBaseUrl)
    if (!baseUrl || !settings.proxyApiKey) {
      setAvailableModels(MODEL_OPTIONS)
      setModelsStatus("idle")
      setModelsError(null)
      return
    }

    let cancelled = false

    ;(async () => {
      setModelsStatus("loading")
      setModelsError(null)

      try {
        const res = await fetch("/api/models", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            proxyBaseUrl: settings.proxyBaseUrl,
            proxyApiKey: settings.proxyApiKey,
          }),
        })

        if (!res.ok) {
          const errorPayload = (await res.json().catch(() => null)) as
            | null
            | { error?: string; detail?: string; status?: number }

          const detail =
            (typeof errorPayload?.error === "string" && errorPayload.error) ||
            (typeof errorPayload?.detail === "string" && errorPayload.detail) ||
            `HTTP ${res.status}`

          throw new Error(detail)
        }

        const data = (await res.json()) as {
          models?: Array<{ id: string; label: string; contextLength?: number; maxOutputTokens?: number }>
        }

        const models = (data.models ?? []).filter((m) => typeof m.id === "string" && m.id.length > 0)

        if (cancelled) return
        setAvailableModels(models.length ? models : MODEL_OPTIONS)
        setAvailableModelIds((models.length ? models : MODEL_OPTIONS).map((m) => m.id))
        setModelsStatus("ready")
        setModelsError(null)
      } catch (err) {
        if (cancelled) return
        setAvailableModels(MODEL_OPTIONS)
        setAvailableModelIds(MODEL_OPTIONS.map((m) => m.id))
        setModelsStatus("error")
        const message = err instanceof Error ? err.message : "Failed to load models"
        setModelsError(message)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [setAvailableModelIds, settings.proxyApiKey, settings.proxyBaseUrl])

  // If the provider returns model metadata, use it to auto-fill token defaults
  // (only when the user hasn't explicitly set them).
  React.useEffect(() => {
    if (!activeChat) return
    const current = availableModels.find((m) => m.id === activeChat.modelId)
    if (!current) return

    const fallback = defaultTokenLimitsForModel(current.id)

    if (settings.maxContextTokens == null) {
      if (typeof current.contextLength === "number") setMaxContextTokens(current.contextLength)
      else setMaxContextTokens(fallback.maxContextTokens)
    }

    if (settings.maxOutputTokens == null) {
      if (typeof current.maxOutputTokens === "number") setMaxOutputTokens(current.maxOutputTokens)
      else setMaxOutputTokens(fallback.maxOutputTokens)
    }
  }, [activeChat, availableModels, setMaxContextTokens, setMaxOutputTokens, settings.maxContextTokens, settings.maxOutputTokens])

  React.useEffect(() => {
    if (!activeChat) return
    if (availableModels.length === 0) return
    const exists = availableModels.some((m) => m.id === activeChat.modelId)
    if (!exists) {
      setActiveChatModelId(availableModels[0]!.id)
    }
  }, [activeChat, availableModels, setActiveChatModelId])

  const chat = React.useMemo(() => {
    const id = activeChatId ?? ""

    const transport = new DefaultChatTransport<UIMessage>({
      api: "/api/chat",
      body: async () => {
        const { settings } = useSettingsStore.getState()
        const { chats, activeChatId } = useChatStore.getState()
        const active = chats.find((c) => c.id === activeChatId)

        return {
          modelId: active?.modelId ?? "gpt-4o",
          systemPrompt: active?.systemPrompt ?? "",
          proxyBaseUrl: settings.proxyBaseUrl,
          proxyApiKey: settings.proxyApiKey,
          maxOutputTokens: settings.maxOutputTokens ?? null,
          maxContextTokens: settings.maxContextTokens ?? null,
        }
      },
      prepareSendMessagesRequest: async ({ messages, body }) => {
        // Convert UI messages to ModelMessages on the client so the server route
        // can focus on proxying.
        const { settings } = useSettingsStore.getState()
        const { chats, activeChatId } = useChatStore.getState()
        const active = chats.find((c) => c.id === activeChatId)

        const maxContextTokens = settings.maxContextTokens
        const pruned =
          typeof maxContextTokens === "number" && maxContextTokens > 0
            ? trimMessagesToApproxContextLimit({
                messages,
                systemPrompt: active?.systemPrompt ?? "",
                maxContextTokens,
              })
            : messages

        const modelMessages = await convertToModelMessages(pruned)
        return {
          body: {
            ...body,
            messages: modelMessages,
          },
        }
      },
    })

    return new Chat<UIMessage>({
      id,
      transport,
      messages: activeChat?.messages ?? [],
      onFinish: ({ message, finishReason }) => {
        // Only track assistant finish reasons for truncation warnings.
        if (message.role !== "assistant") return
        setLastAssistantFinishReason(finishReason ?? null)
      },
    })
    // Only recreate chat when switching sessions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChatId])

  const {
    messages,
    sendMessage,
    status,
    error,
    stop,
    clearError,
    regenerate,
    setMessages,
  } = useChat({ chat })

  const persistTimeoutRef = React.useRef<number | null>(null)
  const latestMessagesRef = React.useRef<UIMessage[]>(messages)
  const lastPersistAtRef = React.useRef(0)
  const lastPersistSignatureRef = React.useRef("")

  const persistMessages = React.useCallback(
    (nextMessages: UIMessage[]) => {
      const nextSignature = persistenceSignature(nextMessages)
      if (nextSignature === lastPersistSignatureRef.current) return

      upsertActiveChatMessages(nextMessages)
      lastPersistSignatureRef.current = nextSignature
      lastPersistAtRef.current = Date.now()
    },
    [upsertActiveChatMessages]
  )

  React.useEffect(() => {
    latestMessagesRef.current = messages

    if (persistTimeoutRef.current != null) {
      window.clearTimeout(persistTimeoutRef.current)
      persistTimeoutRef.current = null
    }

    if (status === "streaming" || status === "submitted") {
      // For weak devices, reduce localStorage pressure during long streams
      // by persisting at a coarser cadence and always flush on completion.
      const configured = settings.streamPersistThrottleMs
      const throttleMs =
        typeof configured === "number" && Number.isFinite(configured)
          ? Math.max(200, Math.floor(configured))
          : 1200
      const elapsed = Date.now() - lastPersistAtRef.current

      if (elapsed >= throttleMs) {
        persistMessages(messages)
      } else {
        persistTimeoutRef.current = window.setTimeout(() => {
          persistTimeoutRef.current = null
          persistMessages(latestMessagesRef.current)
        }, throttleMs - elapsed)
      }
    } else {
      // Always flush latest snapshot once the stream settles.
      persistMessages(messages)
    }

    return () => {
      if (persistTimeoutRef.current != null) {
        window.clearTimeout(persistTimeoutRef.current)
        persistTimeoutRef.current = null
      }
    }
  }, [messages, persistMessages, settings.streamPersistThrottleMs, status])

  const listRef = React.useRef<HTMLDivElement | null>(null)
  const stickToBottomRef = React.useRef(true)

  React.useEffect(() => {
    const el = listRef.current
    if (!el) return

    const threshold = 96
    const updateStickiness = () => {
      const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight
      stickToBottomRef.current = distanceToBottom <= threshold
    }

    updateStickiness()
    el.addEventListener("scroll", updateStickiness, { passive: true })
    return () => {
      el.removeEventListener("scroll", updateStickiness)
    }
  }, [])

  React.useEffect(() => {
    const el = listRef.current
    if (!el) return
    if (!stickToBottomRef.current) return
    el.scrollTo({ top: el.scrollHeight })
  }, [messages])

  const handleRetry = React.useCallback(() => {
    void (async () => {
      clearError()
      await regenerate()
    })()
  }, [clearError, regenerate])

  const handleDismiss = React.useCallback(() => {
    clearError()
  }, [clearError])

  const [input, setInput] = React.useState("")
  const [settingsError, setSettingsError] = React.useState<string | null>(null)
  const [copiedChat, setCopiedChat] = React.useState(false)
  const [attachments, setAttachments] = React.useState<AttachedText[]>([])
  const [attachmentsError, setAttachmentsError] = React.useState<string | null>(null)
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null)
  const formRef = React.useRef<HTMLFormElement | null>(null)

  const startedAtRef = React.useRef<number | null>(null)
  const [timings, setTimings] = React.useState<Record<string, number>>({})
  const [editingMessageId, setEditingMessageId] = React.useState<string | null>(null)
  const [editingDraft, setEditingDraft] = React.useState("")
  const [pendingDeleteMessage, setPendingDeleteMessage] = React.useState<UIMessage | null>(null)

  const lastAssistantId = React.useMemo(() => {
    const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant")
    return lastAssistant?.id ?? null
  }, [messages])

  React.useEffect(() => {
    if (status === "submitted") {
      startedAtRef.current = Date.now()
    }

    if (status === "ready" && startedAtRef.current) {
      const elapsedMs = Date.now() - startedAtRef.current
      startedAtRef.current = null

      const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant")
      if (!lastAssistant) return

      setTimings((prev) => ({
        ...prev,
        [lastAssistant.id]: elapsedMs,
      }))
    }
  }, [messages, status])

  React.useEffect(() => {
    if (!editingMessageId) return
    const stillExists = messages.some((m) => m.id === editingMessageId)
    if (stillExists) return
    setEditingMessageId(null)
    setEditingDraft("")
  }, [editingMessageId, messages])

  const autosizeRafIdRef = React.useRef<number | null>(null)
  const autosize = React.useCallback(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`
  }, [])

  const scheduleAutosize = React.useCallback(() => {
    if (autosizeRafIdRef.current != null) return
    autosizeRafIdRef.current = window.requestAnimationFrame(() => {
      autosizeRafIdRef.current = null
      autosize()
    })
  }, [autosize])

  React.useEffect(() => {
    scheduleAutosize()
  }, [input, scheduleAutosize])

  React.useEffect(() => {
    return () => {
      if (autosizeRafIdRef.current != null) {
        window.cancelAnimationFrame(autosizeRafIdRef.current)
        autosizeRafIdRef.current = null
      }
    }
  }, [])

  const fileInputRef = React.useRef<HTMLInputElement | null>(null)

  const canSend = status === "ready" && (input.trim().length > 0 || attachments.length > 0)

  async function handleSend() {
    const trimmed = input.trim()
    if (!trimmed && attachments.length === 0) return

    const baseUrl = normalizeBaseUrl(settings.proxyBaseUrl)
    if (!baseUrl || !settings.proxyApiKey) {
      setSettingsError(t("settingsRequired"))
      return
    }

    setSettingsError(null)

    if (!activeChatId) {
      newChat()
    }

    // Reset finish reason so we don't show a stale truncation warning while sending.
    setLastAssistantFinishReason(null)

    setInput("")

    const attachmentBlock = attachments.length
      ? "\n\n" +
        attachments
          .map((a) => {
            const safeName = a.name.replace(/```/g, "")
            return [
              `\n[Attachment: ${safeName}]`,
              "```text",
              a.content,
              "```",
            ].join("\n")
          })
          .join("\n")
      : ""

    setAttachments([])
    setAttachmentsError(null)

    const finalText = `${trimmed}${attachmentBlock}`.trim()

    await sendMessage({
      role: "user",
      parts: [{ type: "text", text: finalText }],
    })
  }

  const handleStartEditMessage = React.useCallback((message: UIMessage) => {
    setEditingMessageId(message.id)
    setEditingDraft(messageText(message))
  }, [])

  const handleCancelEditMessage = React.useCallback(() => {
    setEditingMessageId(null)
    setEditingDraft("")
  }, [])

  const handleSaveEditMessage = React.useCallback(() => {
    if (!editingMessageId) return
    const nextText = editingDraft.trim()
    if (!nextText) return

    const nextMessages = messages.map((message) =>
      message.id === editingMessageId ? replaceMessageText(message, nextText) : message
    )

    setMessages(nextMessages)
    upsertActiveChatMessages(nextMessages)
    setEditingMessageId(null)
    setEditingDraft("")
  }, [editingDraft, editingMessageId, messages, setMessages, upsertActiveChatMessages])

  const handleDeleteMessage = React.useCallback(
    (targetMessage: UIMessage) => {
      const targetIndex = messages.findIndex((message) => message.id === targetMessage.id)
      if (targetIndex < 0) return

      const idsToDelete = new Set<string>([targetMessage.id])
      if (targetMessage.role === "user") {
        const nextMessage = messages[targetIndex + 1]
        if (nextMessage?.role === "assistant") {
          idsToDelete.add(nextMessage.id)
        }
      }

      const nextMessages = messages.filter((message) => !idsToDelete.has(message.id))
      setMessages(nextMessages)
      upsertActiveChatMessages(nextMessages)

      if (editingMessageId && idsToDelete.has(editingMessageId)) {
        setEditingMessageId(null)
        setEditingDraft("")
      }
    },
    [editingMessageId, messages, setMessages, upsertActiveChatMessages]
  )

  const pendingDeletePair = React.useMemo(() => {
    if (!pendingDeleteMessage) return false
    if (pendingDeleteMessage.role !== "user") return false
    const index = messages.findIndex((m) => m.id === pendingDeleteMessage.id)
    if (index < 0) return false
    return messages[index + 1]?.role === "assistant"
  }, [messages, pendingDeleteMessage])

  const handleConfirmDeleteMessage = React.useCallback(() => {
    if (!pendingDeleteMessage) return
    handleDeleteMessage(pendingDeleteMessage)
    setPendingDeleteMessage(null)
  }, [handleDeleteMessage, pendingDeleteMessage])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-12 w-full max-w-3xl items-center gap-3 px-3">
          <div className="flex flex-1 items-center gap-3 overflow-x-auto">
          <Select
            value={activeChat?.modelId ?? "gpt-4o"}
            onValueChange={(v) => setActiveChatModelId(v)}
          >
            <SelectTrigger className="w-[220px]">
              <SelectValue placeholder={t("selectModel")} />
            </SelectTrigger>
            <SelectContent
              position="popper"
              align="start"
              sideOffset={6}
              className="max-h-[320px] min-w-[var(--radix-select-trigger-width)]"
            >
              {availableModels.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {modelsStatus === "loading" ? (
            <div className="hidden text-xs text-muted-foreground md:block">
              {t("loadingModels")}
            </div>
          ) : modelsStatus === "error" ? (
            <div className="hidden text-xs text-muted-foreground md:block">
              {t("usingFallbackModels")}
            </div>
          ) : null}

          {modelsStatus === "error" && modelsError ? (
            <div className="hidden max-w-[420px] truncate text-xs text-destructive md:block" title={modelsError}>
              {modelsError}
            </div>
          ) : null}

          <Select
            value={activeChat?.systemPresetId ?? "default"}
            onValueChange={(v) => setActiveChatSystemPresetId(v)}
          >
            <SelectTrigger className="w-[240px]">
              <SelectValue placeholder={t("systemPrompt")} />
            </SelectTrigger>
            <SelectContent
              position="popper"
              align="start"
              sideOffset={6}
              className="max-h-[320px] min-w-[var(--radix-select-trigger-width)]"
            >
              {SYSTEM_PROMPT_PRESETS.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {t(`systemPresets.${p.id}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <SystemPromptDialog
            value={systemPromptValue}
            onSave={(next) => setActiveChatSystemPrompt(next)}
            trigger={
              <Button type="button" variant="secondary" size="sm">
                {t("edit")}
              </Button>
            }
          />
          </div>

          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="active:scale-95"
                  aria-label={copiedChat ? t("copied") : t("copyChat")}
                  disabled={messages.length === 0}
                >
                  {copiedChat ? <Check /> : <Copy />}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={async () => {
                    const labels = {
                      user: t("roles.user"),
                      assistant: t("roles.assistant"),
                      system: t("roles.system"),
                    }
                    const text = transcriptText(messages, labels)
                    if (!text) return
                    await navigator.clipboard.writeText(text)
                    setCopiedChat(true)
                    window.setTimeout(() => setCopiedChat(false), 2000)
                  }}
                >
                  {t("copyAsText")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={async () => {
                    const labels = {
                      user: t("roles.user"),
                      assistant: t("roles.assistant"),
                      system: t("roles.system"),
                    }
                    const text = transcriptMarkdown(messages, labels)
                    if (!text) return
                    await navigator.clipboard.writeText(text)
                    setCopiedChat(true)
                    window.setTimeout(() => setCopiedChat(false), 2000)
                  }}
                >
                  {t("copyAsMarkdown")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {status !== "ready" ? (
              <Button type="button" variant="secondary" size="sm" onClick={stop}>
                {t("stop")}
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const firstModelId = availableModels[0]?.id
                  newChat({
                    modelId: firstModelId ?? activeChat?.modelId ?? "gpt-4o",
                    systemPresetId: activeChat?.systemPresetId ?? "default",
                  })
                  setMessages([])
                }}
              >
                {t("new")}
              </Button>
            )}
          </div>
        </div>
      </div>

      <MessagesPane
        listRef={listRef}
        messages={messages}
        status={status}
        error={error}
        streamUpdateIntervalMs={settings.streamMarkdownUpdateIntervalMs}
        lastAssistantId={lastAssistantId}
        lastAssistantFinishReason={lastAssistantFinishReason}
        timings={timings}
        editingMessageId={editingMessageId}
        editingDraft={editingDraft}
        onStartEdit={handleStartEditMessage}
        onChangeEditingDraft={setEditingDraft}
        onCancelEdit={handleCancelEditMessage}
        onSaveEdit={handleSaveEditMessage}
        onRequestDeleteMessage={setPendingDeleteMessage}
        onRetry={handleRetry}
        onDismiss={handleDismiss}
      />

      <AlertDialog
        open={pendingDeleteMessage != null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteMessage(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteMessageTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDeletePair ? t("deleteMessageDescPair") : t("deleteMessageDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleConfirmDeleteMessage}
            >
              {t("delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="border-t bg-background/95 p-3 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <form
          ref={formRef}
          className="mx-auto flex w-full max-w-3xl items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault()

            await handleSend()
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            hidden
            multiple
            onChange={async (e) => {
              const files = Array.from(e.target.files ?? [])
              e.target.value = ""
              if (files.length === 0) return

              setAttachmentsError(null)

              const maxFiles = 5
              const maxCharsPerFile = 20_000

              const picked = files.slice(0, maxFiles)
              const nonText = picked.filter(
                (f) =>
                  !(f.type.startsWith("text/") || f.name.toLowerCase().endsWith(".md") || f.name.toLowerCase().endsWith(".txt"))
              )

              if (nonText.length) {
                setAttachmentsError(
                  t("onlyTextFiles")
                )
              }

              const textFiles = picked.filter((f) => !nonText.includes(f))
              try {
                const reads = await Promise.all(
                  textFiles.map((f) => readTextFile(f, maxCharsPerFile))
                )
                setAttachments((prev) => [...prev, ...reads])
              } catch {
                setAttachmentsError(t("failedReadFiles"))
              }
            }}
          />

          <Button
            type="button"
            variant="secondary"
            size="icon"
            onClick={() => fileInputRef.current?.click()}
            aria-label={t("attachFile")}
          >
            <Paperclip />
          </Button>

          <Textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return
              if (e.shiftKey) return

              const mode = settings.sendKey
              const isCtrl = e.ctrlKey || e.metaKey

              if (mode === "enter") {
                if (e.altKey || e.ctrlKey || e.metaKey) return
                e.preventDefault()
                if (canSend) void handleSend()
                return
              }

              if (mode === "ctrlEnter" && isCtrl) {
                e.preventDefault()
                if (canSend) void handleSend()
              }
            }}
            placeholder={t("messagePlaceholder")}
            className="min-h-[44px] resize-none rounded-xl bg-background"
            rows={1}
          />

          <Button type="submit" size="icon" disabled={!canSend} aria-label={t("send")}>
            <Send />
          </Button>
        </form>

        {attachments.length ? (
          <div className="mx-auto mt-2 w-full max-w-3xl">
            <div className="flex flex-wrap gap-2">
              {attachments.map((a, idx) => (
                <div
                  key={`${a.name}-${idx}`}
                  className="flex items-center gap-2 rounded-md border bg-muted px-2 py-1 text-xs"
                >
                  <span className="max-w-[220px] truncate">{a.name}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("removeAttachment")}
                    onClick={() =>
                      setAttachments((prev) => prev.filter((_, i) => i !== idx))
                    }
                  >
                    <X />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {attachmentsError ? (
          <div className="mx-auto mt-2 w-full max-w-3xl text-xs text-destructive">
            {attachmentsError}
          </div>
        ) : null}

        {settingsError ? (
          <div className="mx-auto mt-2 w-full max-w-3xl text-xs text-destructive">
            {settingsError}
          </div>
        ) : null}

        <div className="mx-auto mt-2 w-full max-w-3xl text-xs text-muted-foreground">
          {t("proxyNote")}
        </div>
      </div>
    </div>
  )
}
