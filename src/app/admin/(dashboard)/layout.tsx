import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { logout } from "@/app/actions";
import Wordmark from "@/components/Wordmark";
import { Button, buttonVariants } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-svh bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Wordmark className="text-sm whitespace-nowrap" />
            <span className="hidden text-sm text-muted-foreground sm:inline">/ Admin</span>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <Link href="/" target="_blank" aria-label="Open draw" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <span className="hidden sm:inline">Open draw</span> <ExternalLink />
            </Link>
            <form action={logout}>
              <Button type="submit" variant="ghost" size="sm">Sign out</Button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <Toaster theme="light" position="bottom-right" />
    </div>
  );
}
