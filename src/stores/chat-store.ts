"use client"

import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { UIMessage } from "ai"
import { DEFAULT_SYSTEM_PROMPT_PRESET_PROMPTS } from "@/lib/aether-constants"
import { useSettingsStore } from "@/stores/settings-store"

export type ChatSession = {
  id: string
  title: string
  createdAt: number
  modelId: string
  systemPresetId: string
  systemPrompt: string
  messages: UIMessage[]
}

type ChatState = {
  hasHydrated: boolean
  sidebarCollapsed: boolean
  availableModelIds: string[]
  chats: ChatSession[]
  activeChatId: string | null

  setHasHydrated: (value: boolean) => void

  toggleSidebarCollapsed: () => void
  setAvailableModelIds: (modelIds: string[]) => void
  newChat: (initial?: Partial<Pick<ChatSession, "modelId" | "systemPresetId">>) => string
  setActiveChatId: (id: string) => void
  renameChat: (id: string, title: string) => void
  deleteChat: (id: string) => void
  upsertActiveChatMessages: (messages: UIMessage[]) => void
  setActiveChatModelId: (modelId: string) => void
  setActiveChatSystemPresetId: (systemPresetId: string) => void
  setActiveChatSystemPrompt: (systemPrompt: string) => void

  exportChatsJson: () => string
  importChatsJson: (jsonText: string) => { imported: number }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null
  return value as Record<string, unknown>
}

function createId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function resolvePresetPrompt(presetId: string): string {
  const fromSettings = useSettingsStore.getState().settings.systemPromptPresets

  if (presetId === "custom") {
    // "Custom" does not have a template prompt.
    return ""
  }

  if (presetId === "default") return fromSettings.default
  if (presetId === "concise") return fromSettings.concise
  if (presetId === "code") return fromSettings.code

  // Fallback for any additional preset ids.
  return (
    DEFAULT_SYSTEM_PROMPT_PRESET_PROMPTS[presetId] ??
    DEFAULT_SYSTEM_PROMPT_PRESET_PROMPTS.default ??
    ""
  )
}

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      hasHydrated: false,
      sidebarCollapsed: false,
      availableModelIds: [],
      chats: [],
      activeChatId: null,

      setHasHydrated: (value) => set({ hasHydrated: value }),

      toggleSidebarCollapsed: () =>
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

      setAvailableModelIds: (modelIds) => {
        // Normalize + dedupe while preserving order.
        const next: string[] = []
        const seen = new Set<string>()
        for (const id of modelIds) {
          const trimmed = id.trim()
          if (!trimmed) continue
          if (seen.has(trimmed)) continue
          seen.add(trimmed)
          next.push(trimmed)
        }

        set({ availableModelIds: next })
      },

      newChat: (initial) => {
        const { availableModelIds } = get()
        const { settings, setLastUsedModelId } = useSettingsStore.getState()
        const id = createId()
        const now = Date.now()
        let modelId = initial?.modelId
        if (!modelId) modelId = settings.lastUsedModelId
        if (!modelId) modelId = availableModelIds[0]
        if (!modelId) modelId = "gpt-4o"
        const systemPresetId = initial?.systemPresetId ?? "default"
        const systemPrompt =
          systemPresetId === "custom" ? resolvePresetPrompt("default") : resolvePresetPrompt(systemPresetId)

        setLastUsedModelId(modelId)

        const chat: ChatSession = {
          id,
          title: "New Chat",
          createdAt: now,
          modelId,
          systemPresetId,
          systemPrompt,
          messages: [],
        }

        set((state) => ({
          chats: [chat, ...state.chats],
          activeChatId: id,
        }))

        return id
      },

      setActiveChatId: (id) => set({ activeChatId: id }),

      renameChat: (id, title) =>
        set((state) => ({
          chats: state.chats.map((c) => (c.id === id ? { ...c, title } : c)),
        })),

      deleteChat: (id) => {
        set((state) => {
          const chats = state.chats.filter((c) => c.id !== id)
          const activeChatId =
            state.activeChatId === id ? (chats[0]?.id ?? null) : state.activeChatId
          return { chats, activeChatId }
        })
      },

      upsertActiveChatMessages: (messages) => {
        const { activeChatId } = get()
        if (!activeChatId) return
        set((state) => ({
          chats: state.chats.map((c) =>
            c.id === activeChatId ? { ...c, messages } : c
          ),
        }))
      },

      setActiveChatModelId: (modelId) => {
        const { activeChatId } = get()
        if (!activeChatId) return
        useSettingsStore.getState().setLastUsedModelId(modelId)
        set((state) => ({
          chats: state.chats.map((c) =>
            c.id === activeChatId ? { ...c, modelId } : c
          ),
        }))
      },

      setActiveChatSystemPresetId: (systemPresetId) => {
        const { activeChatId } = get()
        if (!activeChatId) return

        // Selecting "Custom" should keep the existing prompt.
        const nextPrompt = systemPresetId === "custom" ? null : resolvePresetPrompt(systemPresetId)
        set((state) => ({
          chats: state.chats.map((c) =>
            c.id === activeChatId
              ? {
                  ...c,
                  systemPresetId,
                  systemPrompt: nextPrompt ?? c.systemPrompt,
                }
              : c
          ),
        }))
      },

      setActiveChatSystemPrompt: (systemPrompt) => {
        const { activeChatId } = get()
        if (!activeChatId) return
        set((state) => ({
          chats: state.chats.map((c) =>
            c.id === activeChatId
              ? { ...c, systemPrompt, systemPresetId: "custom" }
              : c
          ),
        }))
      },

      exportChatsJson: () => {
        const { chats, activeChatId } = get()
        return JSON.stringify(
          {
            version: 1,
            exportedAt: Date.now(),
            activeChatId,
            chats,
          },
          null,
          2
        )
      },

      importChatsJson: (jsonText) => {
        const parsed = JSON.parse(jsonText) as unknown
        const root = asRecord(parsed)
        const incomingChats = Array.isArray(root?.chats) ? root.chats : []

        const normalized: ChatSession[] = incomingChats
          .map((raw) => {
            const c = asRecord(raw)
            if (!c) return null
            if (typeof c.id !== "string" || !c.id) return null
            return {
              id: c.id,
              title: typeof c.title === "string" ? c.title : "Imported Chat",
              createdAt: typeof c.createdAt === "number" ? c.createdAt : Date.now(),
              modelId: typeof c.modelId === "string" ? c.modelId : "gpt-4o",
              systemPresetId:
                typeof c.systemPresetId === "string" ? c.systemPresetId : "default",
              systemPrompt:
                typeof c.systemPrompt === "string"
                  ? c.systemPrompt
                  : resolvePresetPrompt(
                      typeof c.systemPresetId === "string" && c.systemPresetId !== "custom"
                        ? c.systemPresetId
                        : "default"
                    ),
              messages: Array.isArray(c.messages) ? (c.messages as UIMessage[]) : [],
            } satisfies ChatSession
          })
          .filter(Boolean) as ChatSession[]

        const byId = new Map<string, ChatSession>()
        for (const c of get().chats) byId.set(c.id, c)
        for (const c of normalized) byId.set(c.id, c)

        const merged = Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt)

        set((state) => ({
          chats: merged,
          activeChatId: state.activeChatId ?? merged[0]?.id ?? null,
        }))

        return { imported: normalized.length }
      },
    }),
    {
      name: "aether:chats",
      version: 1,
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        availableModelIds: state.availableModelIds,
        chats: state.chats,
        activeChatId: state.activeChatId,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
    }
  )
)
