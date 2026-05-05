import { useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface MultiSelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface MultiSelectProps {
  options: MultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  allLabel?: string;
  className?: string;
}

export function MultiSelect({
  options,
  selected,
  onChange,
  placeholder = "Select...",
  allLabel,
  className,
}: MultiSelectProps) {
  const [open, setOpen] = useState(false);

  const toggle = (value: string) => {
    if (selected.includes(value)) onChange(selected.filter((v) => v !== value));
    else onChange([...selected, value]);
  };

  const display =
    selected.length === 0
      ? allLabel ?? placeholder
      : selected.length === 1
      ? options.find((o) => o.value === selected[0])?.label ?? selected[0]
      : `${selected.length} selected`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "w-full flex items-center justify-between gap-2 bg-surface2 border border-border rounded-[10px] px-3.5 py-2.5 text-foreground outline-none cursor-pointer transition-all hover:border-border2 focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm text-left",
            className
          )}
        >
          <span className={cn("truncate", selected.length === 0 && "text-text3")}>{display}</span>
          <div className="flex items-center gap-1 shrink-0">
            {selected.length > 0 && (
              <X
                size={14}
                className="text-text3 hover:text-foreground"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange([]);
                }}
              />
            )}
            <ChevronDown size={14} className="text-text3" />
          </div>
        </button>
      </PopoverTrigger>
      <PopoverContent className="p-0 w-[var(--radix-popover-trigger-width)] max-h-72 overflow-y-auto" align="start">
        {options.length === 0 ? (
          <div className="px-3 py-2 text-xs text-text3">No options</div>
        ) : (
          <ul className="py-1">
            {options.map((opt) => {
              const isSelected = selected.includes(opt.value);
              return (
                <li key={opt.value}>
                  <button
                    type="button"
                    onClick={() => toggle(opt.value)}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-secondary/60 transition-colors"
                  >
                    <span
                      className={cn(
                        "w-4 h-4 rounded border flex items-center justify-center shrink-0",
                        isSelected ? "bg-primary border-primary" : "border-border"
                      )}
                    >
                      {isSelected && <Check size={12} className="text-primary-foreground" />}
                    </span>
                    <span className="truncate flex-1">{opt.label}</span>
                    {opt.sublabel && <span className="text-xs text-text3 shrink-0">{opt.sublabel}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
