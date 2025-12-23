"use client"

import * as React from "react"
import { useTranslations } from "next-intl"

import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

export function SystemPromptDialog({
  trigger,
  value,
  onSave,
}: {
  trigger: React.ReactNode
  value: string
  onSave: (next: string) => void
}) {
  const tChat = useTranslations("chat")
  const tSettings = useTranslations("settings")

  const [open, setOpen] = React.useState(false)
  const [draft, setDraft] = React.useState(value)

  React.useEffect(() => {
    if (!open) return
    setDraft(value)
  }, [open, value])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tChat("systemPrompt")}</DialogTitle>
        </DialogHeader>

        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={tChat("systemPrompt") + "..."}
          className="min-h-[180px]"
        />

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
            {tSettings("cancel")}
          </Button>
          <Button
            type="button"
            onClick={() => {
              onSave(draft.trim())
              setOpen(false)
            }}
          >
            {tSettings("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
