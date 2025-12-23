export type CloudSyncStatus =
  | { state: "disabled" }
  | { state: "not-configured" }
  | { state: "ready" }
  | { state: "syncing" }
  | { state: "error"; message: string }

export type CloudSyncConfig = {
  enabled: boolean
  provider: "supabase"
  supabaseUrl: string
  supabaseAnonKey: string
}

export type CloudSync = {
  getStatus(): CloudSyncStatus
  syncNow(): Promise<void>
}

export function createCloudSync(config: CloudSyncConfig): CloudSync {
  if (!config.enabled) {
    return {
      getStatus: () => ({ state: "disabled" }),
      syncNow: async () => {},
    }
  }

  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    return {
      getStatus: () => ({ state: "not-configured" }),
      syncNow: async () => {},
    }
  }

  // Placeholder: intentionally no-op until Supabase tables/auth are defined.
  return {
    getStatus: () => ({ state: "ready" }),
    syncNow: async () => {
      // Future: push/pull chats.
    },
  }
}
