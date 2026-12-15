import { Building2Icon } from "lucide-react";

import { cn } from "@/lib/utils";

type Props = {
  labelClassName?: string; // e.g. hide the name on small screens
  tagline?: boolean; // "AI Real Estate Copilot" under the name
  className?: string;
};

// Logo + name.
export function Brand({ labelClassName, tagline, className }: Props) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-sm ring-1 ring-white/20">
        <Building2Icon className="size-[1.1rem]" />
      </span>
      <span className={cn("flex flex-col leading-tight", labelClassName)}>
        <span className="text-[1.05rem] font-semibold tracking-tight">EstateMind</span>
        {tagline && <span className="text-[0.7rem] font-medium opacity-60">AI Real Estate Copilot</span>}
      </span>
    </div>
  );
}
