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
  sendKey: "enter" | "ctrlEnter"
  // Optional limits. If null/undefined, Aether does not enforce trimming/limits.
  // maxContextTokens is an approximate client-side trimming budget.
  maxContextTokens: number | null
  // maxOutputTokens is forwarded to the model provider (output token cap).
  maxOutputTokens: number | null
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
  clearProxyApiKey: () => void
  setSendKey: (value: "enter" | "ctrlEnter") => void
  setMaxContextTokens: (value: number | null) => void
  setMaxOutputTokens: (value: number | null) => void
  setCloudSyncEnabled: (value: boolean) => void
  setSupabaseUrl: (value: string) => void
  setSupabaseAnonKey: (value: string) => void

  setSystemPromptPresets: (value: Partial<EditableSystemPromptPresets>) => void
}

const DEFAULT_SETTINGS: AetherSettings = {
  locale: "en",
  proxyBaseUrl: "https://hoanghonghuy-proxy-api.hf.space",
  proxyApiKey: "proxy-api",
  sendKey: "enter",
  maxContextTokens: null,
  maxOutputTokens: null,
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
              typeof (persistedSettings as any)?.systemPromptPresets?.default === "string"
                ? (persistedSettings as any).systemPromptPresets.default
                : currentState.settings.systemPromptPresets.default,
            concise:
              typeof (persistedSettings as any)?.systemPromptPresets?.concise === "string"
                ? (persistedSettings as any).systemPromptPresets.concise
                : currentState.settings.systemPromptPresets.concise,
            code:
              typeof (persistedSettings as any)?.systemPromptPresets?.code === "string"
                ? (persistedSettings as any).systemPromptPresets.code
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
