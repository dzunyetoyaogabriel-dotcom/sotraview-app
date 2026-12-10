import { useMemo, useState, type ReactNode } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import type { Stop } from "@/lib/network";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function StopSelect({
  stops,
  value,
  onChange,
  placeholder,
  variant = "outline",
  icon,
}: {
  stops: Stop[];
  value: string | null;
  onChange: (code: string) => void;
  placeholder: string;
  variant?: "outline" | "chip";
  icon?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => stops.find((s) => s.code === value), [stops, value]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant={variant === "outline" ? "outline" : "ghost"}
          role="combobox"
          aria-expanded={open}
          className={cn(
            "justify-between text-left font-normal",
            variant === "outline" &&
              "h-12 w-full rounded-xl border-border bg-card px-4",
            variant === "chip" &&
              "h-9 w-auto shrink-0 justify-start gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-3.5 text-sm hover:bg-secondary",
          )}
        >
          {icon}
          <span className={cn("truncate", variant === "outline" && "flex-1", !selected && "text-muted-foreground")}>
            {selected ? selected.name : placeholder}
          </span>
          {variant === "outline" && <ChevronsUpDown className="size-4 shrink-0 opacity-50" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="z-[1000] w-[--radix-popover-trigger-width] p-0" align="start">
        <Command>
          <CommandInput placeholder="Rechercher un arrêt…" />
          <CommandList>
            <CommandEmpty>Aucun arrêt trouvé.</CommandEmpty>
            <CommandGroup>
              {stops.map((stop) => (
                <CommandItem
                  key={stop.code}
                  value={`${stop.name} ${stop.district}`}
                  onSelect={() => {
                    onChange(stop.code);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn("mr-2 size-4", value === stop.code ? "opacity-100" : "opacity-0")}
                  />
                  <span className="flex-1">{stop.name}</span>
                  <span className="text-xs text-muted-foreground">{stop.district}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
