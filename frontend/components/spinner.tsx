import { Loader2Icon } from "lucide-react";

/** Full-area loading indicator. */
export function Spinner({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex flex-1 items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
      <Loader2Icon className="size-4 animate-spin" />
      {label}
    </div>
  );
}
