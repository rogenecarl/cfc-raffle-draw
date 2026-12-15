import { cn } from "@/lib/utils";

/** Small brand mark used on the login page and admin header. */
export default function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <span aria-hidden className="grid size-7 place-items-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">
        CFC
      </span>
      Raffle Draw
    </span>
  );
}
