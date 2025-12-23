"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import {
  PanelLeft,
  Plus,
  Settings,
  MessageSquare,
  Trash,
  Pencil,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"

import { useChatStore } from "@/stores/chat-store"
import { SettingsDialog } from "@/components/aether/settings-dialog"
import { DeleteChatAlert, RenameChatDialog } from "@/components/aether/chat-actions"
import { cn } from "@/lib/utils"

function groupLabel(createdAt: number): "today" | "yesterday" | "last7Days" {
  const now = new Date()
  const d = new Date(createdAt)

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOfThatDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

  const dayMs = 24 * 60 * 60 * 1000
  const diffDays = Math.floor((startOfToday - startOfThatDay) / dayMs)

  if (diffDays === 0) return "today"
  if (diffDays === 1) return "yesterday"
  return "last7Days"
}

export function Sidebar({ className }: { className?: string }) {
  const t = useTranslations("sidebar")

  const {
    chats,
    activeChatId,
    newChat,
    setActiveChatId,
    renameChat,
    deleteChat,
    sidebarCollapsed,
    toggleSidebarCollapsed,
  } = useChatStore()

  const [query, setQuery] = React.useState("")

  const filteredChats = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return chats

    return chats.filter((c) => {
      if (c.title.toLowerCase().includes(q)) return true
      const text = c.messages
        .flatMap((m) =>
          m.parts
            .filter((p) => p.type === "text")
            .map((p) => p.text)
        )
        .join(" ")
        .toLowerCase()
      return text.includes(q)
    })
  }, [chats, query])

  const grouped = React.useMemo(() => {
    const buckets: Record<string, typeof chats> = {
      today: [],
      yesterday: [],
      last7Days: [],
    }

    for (const chat of filteredChats) {
      const label = groupLabel(chat.createdAt)
      buckets[label].push(chat)
    }

    return buckets
  }, [filteredChats])

  return (
    <aside
      className={cn(
        "flex h-full flex-col border-r bg-sidebar text-sidebar-foreground",
        sidebarCollapsed ? "w-[72px]" : "w-[280px]",
        className
      )}
    >
      <div
        className={cn(
          "flex gap-2",
          sidebarCollapsed
            ? "flex-col items-center p-2"
            : "items-center justify-between p-3"
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={toggleSidebarCollapsed}
          aria-label={sidebarCollapsed ? t("expand") : t("collapse")}
        >
          <PanelLeft />
        </Button>

        {!sidebarCollapsed ? (
          <Button
            type="button"
            size="sm"
            className="gap-2"
            onClick={() => newChat()}
          >
            <Plus />
            {t("newChat")}
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            onClick={() => newChat()}
            aria-label={t("newChatAria")}
          >
            <Plus />
          </Button>
        )}
      </div>

      <Separator />

      {!sidebarCollapsed ? (
        <div className="p-3 pb-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
          />
        </div>
      ) : null}

      <ScrollArea className="flex-1">
        <div className={cn("p-2", sidebarCollapsed && "px-2")}>
          {!sidebarCollapsed && query.trim() ? (
            <div className="mb-2 px-2 text-xs font-medium text-muted-foreground">
              {t("results")}
            </div>
          ) : null}

          {(["today", "yesterday", "last7Days"] as const).map((label) => {
            const items = grouped[label]
            if (!items.length) return null

            return (
              <div key={label} className="mb-4">
                {!sidebarCollapsed ? (
                  <div className="px-2 pb-2 text-xs font-medium text-muted-foreground">
                    {t(label)}
                  </div>
                ) : null}

                <div className="space-y-1">
                  {items.map((chat) => {
                    const selected = chat.id === activeChatId

                    return (
                      <div
                        key={chat.id}
                        className={cn(
                          "flex items-center gap-2 rounded-md",
                          selected && "bg-sidebar-accent"
                        )}
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size={sidebarCollapsed ? "icon" : "sm"}
                          className={cn(
                            sidebarCollapsed
                              ? "h-10 w-full justify-center"
                              : "h-9 flex-1 justify-start gap-2"
                          )}
                          onClick={() => setActiveChatId(chat.id)}
                        >
                          <MessageSquare />
                          {!sidebarCollapsed ? (
                            <span className="truncate">{chat.title}</span>
                          ) : null}
                        </Button>

                        {!sidebarCollapsed ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9"
                                aria-label={t("chatActions")}
                              >
                                <span className="text-lg leading-none">⋯</span>
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <RenameChatDialog
                                title={chat.title}
                                onRename={(next) => renameChat(chat.id, next)}
                                trigger={
                                  <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                                    <Pencil />
                                    {t("rename")}
                                  </DropdownMenuItem>
                                }
                              />

                              <DeleteChatAlert
                                title={chat.title}
                                onDelete={() => deleteChat(chat.id)}
                                trigger={
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onSelect={(e) => e.preventDefault()}
                                  >
                                    <Trash />
                                    {t("delete")}
                                  </DropdownMenuItem>
                                }
                              />
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </ScrollArea>

      <Separator />

      <div className={cn("p-3", sidebarCollapsed && "px-2")}>
        <SettingsDialog
          trigger={
            <Button
              type="button"
              variant="ghost"
              className={cn(
                "w-full justify-start gap-2",
                sidebarCollapsed && "justify-center"
              )}
            >
              <Settings />
              {!sidebarCollapsed ? t("settings") : null}
            </Button>
          }
        />
      </div>
    </aside>
  )
}
