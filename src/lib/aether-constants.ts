export type ModelOption = {
  id: string
  label: string
  contextLength?: number
  maxOutputTokens?: number
}

export const MODEL_OPTIONS: ModelOption[] = [
  { id: "gpt-4o", label: "GPT-4o" },
  { id: "gpt-4-turbo", label: "GPT-4 Turbo" },
  { id: "claude-3.5-sonnet", label: "Claude 3.5 Sonnet" },
  { id: "gemini-1.5-flash", label: "Gemini 1.5 Flash" },
  { id: "perplexity", label: "Perplexity" },
]

export type SystemPromptPreset = {
  id: string
  label: string
  prompt: string
}

export const SYSTEM_PROMPT_PRESETS: SystemPromptPreset[] = [
  {
    id: "default",
    label: "Default",
    prompt: "You are Aether, a helpful assistant.",
  },
  {
    id: "concise",
    label: "Concise",
    prompt: "You are Aether. Be concise, direct, and accurate.",
  },
  {
    id: "code",
    label: "Code",
    prompt: "You are Aether. Provide high-quality code and explain decisions briefly.",
  },
  {
    id: "custom",
    label: "Custom",
    prompt: "",
  },
]

export const DEFAULT_SYSTEM_PROMPT_PRESET_PROMPTS: Record<string, string> =
  Object.fromEntries(SYSTEM_PROMPT_PRESETS.map((p) => [p.id, p.prompt]))
