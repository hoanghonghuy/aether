"use client"

import { create } from "zustand"
import { persist } from "zustand/middleware"
import { DEFAULT_SYSTEM_PROMPT_PRESET_PROMPTS } from "@/lib/aether-constants"

type EditableSystemPromptPresets = {
  default: string
  concise: string
  code: string
}

export type AetherSettings = {
  locale: "en" | "vi"
  proxyBaseUrl: string
  proxyApiKey: string
  lastUsedModelId: string
  sendKey: "enter" | "ctrlEnter"
  // Optional limits. If null/undefined, Aether does not enforce trimming/limits.
  // maxContextTokens is an approximate client-side trimming budget.
  maxContextTokens: number | null
  // maxOutputTokens is forwarded to the model provider (output token cap).
  maxOutputTokens: number | null
  // Throttle duration (ms) for persisting streaming chat snapshots to local store.
  streamPersistThrottleMs: number
  // UI update interval (ms) for progressive markdown rendering while streaming.
  streamMarkdownUpdateIntervalMs: 100 | 180 | 300
  cloudSyncEnabled: boolean
  supabaseUrl: string
  supabaseAnonKey: string

  // User-editable prompt templates used by the preset dropdown.
  systemPromptPresets: EditableSystemPromptPresets
}

type SettingsState = {
  settings: AetherSettings
  setLocale: (value: "en" | "vi") => void
  setProxyBaseUrl: (value: string) => void
  setProxyApiKey: (value: string) => void
  setLastUsedModelId: (value: string) => void
  clearProxyApiKey: () => void
  setSendKey: (value: "enter" | "ctrlEnter") => void
  setMaxContextTokens: (value: number | null) => void
  setMaxOutputTokens: (value: number | null) => void
  setStreamPersistThrottleMs: (value: number) => void
  setStreamMarkdownUpdateIntervalMs: (value: 100 | 180 | 300) => void
  setCloudSyncEnabled: (value: boolean) => void
  setSupabaseUrl: (value: string) => void
  setSupabaseAnonKey: (value: string) => void

  setSystemPromptPresets: (value: Partial<EditableSystemPromptPresets>) => void
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null
  return value as Record<string, unknown>
}

const DEFAULT_SETTINGS: AetherSettings = {
  locale: "en",
  proxyBaseUrl: "",
  proxyApiKey: "",
  lastUsedModelId: "",
  sendKey: "enter",
  maxContextTokens: null,
  maxOutputTokens: null,
  streamPersistThrottleMs: 1200,
  streamMarkdownUpdateIntervalMs: 180,
  cloudSyncEnabled: false,
  supabaseUrl: "",
  supabaseAnonKey: "",
  systemPromptPresets: {
    default: DEFAULT_SYSTEM_PROMPT_PRESET_PROMPTS.default ?? "",
    concise: DEFAULT_SYSTEM_PROMPT_PRESET_PROMPTS.concise ?? "",
    code: DEFAULT_SYSTEM_PROMPT_PRESET_PROMPTS.code ?? "",
  },
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      settings: DEFAULT_SETTINGS,
      setLocale: (value) =>
        set((state) => ({
          settings: { ...state.settings, locale: value },
        })),
      setProxyBaseUrl: (value) =>
        set((state) => ({
          settings: { ...state.settings, proxyBaseUrl: value },
        })),
      setProxyApiKey: (value) =>
        set((state) => ({
          settings: { ...state.settings, proxyApiKey: value },
        })),
      setLastUsedModelId: (value) =>
        set((state) => ({
          settings: { ...state.settings, lastUsedModelId: value.trim() },
        })),
      clearProxyApiKey: () =>
        set((state) => ({
          settings: { ...state.settings, proxyApiKey: "" },
        })),
      setSendKey: (value) =>
        set((state) => ({
          settings: { ...state.settings, sendKey: value },
        })),
      setMaxContextTokens: (value) =>
        set((state) => ({
          settings: { ...state.settings, maxContextTokens: value },
        })),
      setMaxOutputTokens: (value) =>
        set((state) => ({
          settings: { ...state.settings, maxOutputTokens: value },
        })),
      setStreamPersistThrottleMs: (value) =>
        set((state) => ({
          settings: { ...state.settings, streamPersistThrottleMs: value },
        })),
      setStreamMarkdownUpdateIntervalMs: (value) =>
        set((state) => ({
          settings: { ...state.settings, streamMarkdownUpdateIntervalMs: value },
        })),
      setCloudSyncEnabled: (value) =>
        set((state) => ({
          settings: { ...state.settings, cloudSyncEnabled: value },
        })),
      setSupabaseUrl: (value) =>
        set((state) => ({
          settings: { ...state.settings, supabaseUrl: value },
        })),
      setSupabaseAnonKey: (value) =>
        set((state) => ({
          settings: { ...state.settings, supabaseAnonKey: value },
        })),

      setSystemPromptPresets: (value) =>
        set((state) => ({
          settings: {
            ...state.settings,
            systemPromptPresets: {
              ...state.settings.systemPromptPresets,
              ...value,
            },
          },
        })),
    }),
    {
      name: "aether:settings",
      version: 2,
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<SettingsState> | undefined

        const persistedSettings = persisted?.settings
        const persistedSettingsRecord = asRecord(persistedSettings)
        const persistedPresets = asRecord(persistedSettingsRecord?.systemPromptPresets)
        const mergedSettings: AetherSettings = {
          locale:
            persistedSettings?.locale === "vi" || persistedSettings?.locale === "en"
              ? persistedSettings.locale
              : currentState.settings.locale,
          proxyBaseUrl:
            persistedSettings?.proxyBaseUrl?.trim() ||
            currentState.settings.proxyBaseUrl,
          proxyApiKey:
            persistedSettings?.proxyApiKey || currentState.settings.proxyApiKey,
          lastUsedModelId:
            typeof persistedSettings?.lastUsedModelId === "string"
              ? persistedSettings.lastUsedModelId.trim()
              : currentState.settings.lastUsedModelId,
          sendKey:
            persistedSettings?.sendKey === "ctrlEnter" || persistedSettings?.sendKey === "enter"
              ? persistedSettings.sendKey
              : currentState.settings.sendKey,
          maxContextTokens:
            typeof persistedSettings?.maxContextTokens === "number" && persistedSettings.maxContextTokens >= 0
              ? persistedSettings.maxContextTokens
              : currentState.settings.maxContextTokens,
          maxOutputTokens:
            typeof persistedSettings?.maxOutputTokens === "number" && persistedSettings.maxOutputTokens >= 0
              ? persistedSettings.maxOutputTokens
              : currentState.settings.maxOutputTokens,
          streamPersistThrottleMs:
            typeof persistedSettings?.streamPersistThrottleMs === "number" &&
            Number.isFinite(persistedSettings.streamPersistThrottleMs) &&
            persistedSettings.streamPersistThrottleMs >= 200
              ? Math.floor(persistedSettings.streamPersistThrottleMs)
              : currentState.settings.streamPersistThrottleMs,
          streamMarkdownUpdateIntervalMs:
            persistedSettings?.streamMarkdownUpdateIntervalMs === 100 ||
            persistedSettings?.streamMarkdownUpdateIntervalMs === 180 ||
            persistedSettings?.streamMarkdownUpdateIntervalMs === 300
              ? persistedSettings.streamMarkdownUpdateIntervalMs
              : currentState.settings.streamMarkdownUpdateIntervalMs,
          cloudSyncEnabled:
            typeof persistedSettings?.cloudSyncEnabled === "boolean"
              ? persistedSettings.cloudSyncEnabled
              : currentState.settings.cloudSyncEnabled,
          supabaseUrl:
            typeof persistedSettings?.supabaseUrl === "string"
              ? persistedSettings.supabaseUrl
              : currentState.settings.supabaseUrl,
          supabaseAnonKey:
            typeof persistedSettings?.supabaseAnonKey === "string"
              ? persistedSettings.supabaseAnonKey
              : currentState.settings.supabaseAnonKey,

          systemPromptPresets: {
            default:
              typeof persistedPresets?.default === "string"
                ? persistedPresets.default
                : currentState.settings.systemPromptPresets.default,
            concise:
              typeof persistedPresets?.concise === "string"
                ? persistedPresets.concise
                : currentState.settings.systemPromptPresets.concise,
            code:
              typeof persistedPresets?.code === "string"
                ? persistedPresets.code
                : currentState.settings.systemPromptPresets.code,
          },
        }

        return {
          ...currentState,
          ...persisted,
          settings: mergedSettings,
        }
      },
    }
  )
)
