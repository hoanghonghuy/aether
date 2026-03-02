"use client"

import * as React from "react"
import { Menu } from "lucide-react"
import { useTranslations } from "next-intl"

import { Sidebar } from "@/components/aether/sidebar"
import { ChatPanel } from "@/components/aether/chat"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useChatStore } from "@/stores/chat-store"
import { useSettingsStore } from "@/stores/settings-store"

export function AppShell() {
  const tMobile = useTranslations("mobile")
  const tApp = useTranslations("app")

  const { chats, activeChatId, newChat, setActiveChatId, hasHydrated } = useChatStore()
  const locale = useSettingsStore((s) => s.settings.locale)
  const [mobileSidebarOpen, setMobileSidebarOpen] = React.useState(false)

  React.useEffect(() => {
    if (typeof document === "undefined") return
    if (document.cookie.includes("NEXT_LOCALE=")) return
    document.cookie = `NEXT_LOCALE=${locale}; path=/; max-age=31536000`
  }, [locale])

  React.useEffect(() => {
    if (!hasHydrated) return

    const activeExists = activeChatId
      ? chats.some((c) => c.id === activeChatId)
      : false
    if (activeExists) return

    if (chats.length === 0) {
      newChat()
      return
    }

    const emptyChat = [...chats]
      .filter((c) => c.messages.length === 0)
      .sort((a, b) => b.createdAt - a.createdAt)[0]

    if (emptyChat) {
      setActiveChatId(emptyChat.id)
      return
    }

    setActiveChatId(chats[0]!.id)
  }, [activeChatId, chats, hasHydrated, newChat, setActiveChatId])

  return (
    <div className="flex h-dvh w-full">
      <div className="hidden md:block">
        <Sidebar className="h-dvh" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 items-center justify-between border-b px-3 md:hidden">
          <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={tMobile("openSidebar")}>
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0">
              <SheetHeader className="sr-only">
                <SheetTitle>{tMobile("sidebarTitle")}</SheetTitle>
              </SheetHeader>
              <Sidebar
                className="h-dvh w-full"
                onOpenChat={() => setMobileSidebarOpen(false)}
                onCreateChat={() => setMobileSidebarOpen(false)}
              />
            </SheetContent>
          </Sheet>

          <div className="text-sm font-semibold">{tApp("title")}</div>

          <div className="w-9" />
        </div>

        <ChatPanel />
      </div>
    </div>
  )
}
