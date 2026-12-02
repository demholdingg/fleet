"use client";

import { useState } from "react";
import { Gauge } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useFleet } from "@/lib/store";
import type { Vehicle } from "@/lib/types";

export function OdometerDialog({ vehicle }: { vehicle: Vehicle }) {
  const { updateOdometer } = useFleet();
  const [open, setOpen] = useState(false);
  const [km, setKm] = useState(String(vehicle.odometer));

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setKm(String(vehicle.odometer)); }}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm"><Gauge className="h-4 w-4" />Update km</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Update odometer</DialogTitle>
          <DialogDescription>{vehicle.plate} · {vehicle.model}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            updateOdometer(vehicle.id, Number(km));
            toast.success(`Odometer ${vehicle.plate} diperbarui ke ${Number(km).toLocaleString("id-ID")} km.`);
            setOpen(false);
          }}
        >
          <Field label="Odometer (km)">
            <Input required type="number" min={vehicle.odometer} value={km} onChange={(e) => setKm(e.target.value)} />
          </Field>
          <DialogFooter className="mt-1">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
            <Button type="submit">Simpan odometer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
