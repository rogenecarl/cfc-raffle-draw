import type { Metadata } from "next";
import Link from "next/link";
import Wordmark from "@/components/Wordmark";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-muted/40 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Wordmark className="text-base" />
        </div>
        <div className="rounded-xl border bg-card p-6 shadow-xs sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight">Admin sign in</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">Manage the names in the draw and review winners.</p>
          <LoginForm />
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          <Link href="/" className="underline-offset-4 hover:text-foreground hover:underline">Back to the draw</Link>
        </p>
      </div>
    </main>
  );
}
