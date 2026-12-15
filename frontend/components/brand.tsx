import { Building2Icon } from "lucide-react";

// Logo + name. `labelClassName` lets the nav hide the name on small screens.
export function Brand({ labelClassName }: { labelClassName?: string }) {
  return (
    <div className="flex items-center gap-2 font-semibold">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Building2Icon className="size-4" />
      </span>
      <span className={labelClassName}>EstateMind</span>
    </div>
  );
}
