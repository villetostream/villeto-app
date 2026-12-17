import { ReactNode } from "react"
import { Loader2 } from "lucide-react"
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

interface ConfirmDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    title: string
    description: string | ReactNode
    cancelText?: string
    confirmText?: string
    loadingText?: string
    loading?: boolean
    onConfirm: () => void
    variant?: "default" | "destructive"
}

export function ConfirmDialog({
    open,
    onOpenChange,
    title,
    description,
    cancelText = "Cancel",
    confirmText = "Confirm",
    loadingText,
    loading = false,
    onConfirm,
    variant = "default",
}: ConfirmDialogProps) {
    return (
        <AlertDialog
            open={open}
            onOpenChange={(nextOpen) => {
                if (loading) return
                onOpenChange(nextOpen)
            }}
        >
            <AlertDialogContent className="sm:max-w-[425px] rounded-2xl border-none shadow-2xl">
                <AlertDialogHeader>
                    <AlertDialogTitle className="text-xl font-semibold">{title}</AlertDialogTitle>
                    <AlertDialogDescription className="text-sm text-muted-foreground mt-2">
                        {description}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="mt-6 gap-3">
                    <AlertDialogCancel
                        disabled={loading}
                        className="mt-0 h-10 px-4 py-2 border-border text-foreground hover:bg-muted font-medium disabled:opacity-50"
                    >
                        {cancelText}
                    </AlertDialogCancel>
                    <AlertDialogAction
                        disabled={loading}
                        onClick={(e) => {
                            e.preventDefault()
                            if (loading) return
                            onConfirm()
                        }}
                        className={`h-10 px-4 py-2 font-medium transition-colors disabled:opacity-60 ${
                            variant === "destructive"
                            ? "bg-red-600 hover:bg-red-700 text-white shadow-sm shadow-red-500/20"
                            : "bg-primary hover:bg-primary/90 text-primary-foreground"
                        }`}
                    >
                        {loading ? (
                            <span className="inline-flex items-center gap-2">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                {loadingText || confirmText}
                            </span>
                        ) : (
                            confirmText
                        )}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}
