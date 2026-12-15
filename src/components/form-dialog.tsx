"use client";

import { useState, type ReactNode } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFleet } from "@/lib/store";
import { cn } from "@/lib/utils";

export function FormDialog({
  trigger,
  title,
  description,
  submitLabel,
  onSubmit,
  onOpen,
  children,
}: {
  trigger: ReactNode;
  title: string;
  description: string;
  submitLabel: string;
  onSubmit: () => boolean | void | Promise<boolean | void>;
  onOpen?: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) onOpen?.(); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          className="grid grid-cols-2 gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving) return;
            setSaving(true);
            try {
              if ((await onSubmit()) !== false) setOpen(false);
            } finally {
              setSaving(false);
            }
          }}
        >
          {children}
          <DialogFooter className="col-span-2 mt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>{saving ? "Menyimpan..." : submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Combobox shadcn (Popover + Command) untuk memilih kendaraan berdasarkan nopol, model, atau kota.
 */
export function VehicleSelect({
  value,
  onValueChange,
  disabled,
  placeholder = "Cari & pilih kendaraan…",
}: {
  value: string;
  onValueChange: (vehicleId: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const { vehicles } = useFleet();
  const [open, setOpen] = useState(false);
  const selected = vehicles.find((v) => v.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn("w-full justify-between font-normal", !selected && "text-muted-foreground")}
        >
          <span className="truncate">
            {selected ? `${selected.plate} · ${selected.model} (${selected.city})` : placeholder}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command>
          <CommandInput placeholder="Ketik nopol, tipe, atau kota…" />
          <CommandList>
            <CommandEmpty>Kendaraan tidak ditemukan.</CommandEmpty>
            <CommandGroup>
              {vehicles.map((v) => (
                <CommandItem
                  key={v.id}
                  value={`${v.plate} ${v.model} ${v.city}`}
                  onSelect={() => {
                    onValueChange(v.id);
                    setOpen(false);
                  }}
                >
                  <Check className={cn("mr-2 h-4 w-4", value === v.id ? "opacity-100" : "opacity-0")} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{v.plate}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {v.model} · {v.city}
                    </p>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export function useForm<T extends Record<string, string>>(init: () => T) {
  const [f, setF] = useState<T>(init);
  const bind = (k: keyof T & string) => ({
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setF((p) => ({ ...p, [k]: e.target.value })),
  });
  const bindValue = (k: keyof T & string) => ({
    value: f[k],
    onValueChange: (val: string) => setF((p) => ({ ...p, [k]: val })),
  });
  return { f, bind, bindValue, setF, reset: () => setF(init()) };
}
