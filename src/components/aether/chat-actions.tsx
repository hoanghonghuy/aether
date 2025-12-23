"use client"

import * as React from "react"
import { useTranslations } from "next-intl"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function RenameChatDialog({
  trigger,
  title,
  onRename,
}: {
  trigger: React.ReactNode
  title: string
  onRename: (next: string) => void
}) {
  const td = useTranslations("dialogs")
  const ts = useTranslations("settings")

  const [open, setOpen] = React.useState(false)
  const [value, setValue] = React.useState(title)

  React.useEffect(() => {
    if (!open) return
    setValue(title)
  }, [open, title])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{td("renameChatTitle")}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-2">
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={td("chatTitlePlaceholder")}
            autoFocus
          />
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
            {ts("cancel")}
          </Button>
          <Button
            type="button"
            onClick={() => {
              const next = value.trim()
              if (!next) return
              onRename(next)
              setOpen(false)
            }}
          >
            {ts("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function DeleteChatAlert({
  trigger,
  title,
  onDelete,
}: {
  trigger: React.ReactNode
  title: string
  onDelete: () => void
}) {
  const td = useTranslations("dialogs")
  const ts = useTranslations("settings")
  const tSidebar = useTranslations("sidebar")

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{td("deleteChatTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {td("deleteChatDesc", { title })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{ts("cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onDelete}>{tSidebar("delete")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
