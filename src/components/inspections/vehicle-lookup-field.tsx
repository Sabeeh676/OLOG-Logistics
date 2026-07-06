"use client";

import { useCallback, useState } from "react";
import { QrCode, ScanLine } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { cn } from "@/lib/utils";

type VehicleLookupFieldProps = {
  onVehicleSelected: (vehicleId: string, label: string) => void;
  className?: string;
};

export function VehicleLookupField({
  onVehicleSelected,
  className,
}: VehicleLookupFieldProps) {
  const [vinInput, setVinInput] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [lookingUp, setLookingUp] = useState(false);

  const lookup = useCallback(
    async (raw: string) => {
      const value = raw.trim();
      if (!value) return;

      setLookingUp(true);
      setError("");
      setNotice("");

      try {
        const vehicle = await apiClient<{
          id: string;
          unitNumber: string;
          licensePlate: string | null;
          make: string | null;
          model: string | null;
        }>(`/api/v1/vehicles/lookup?q=${encodeURIComponent(value)}`);

        const label = [
          `Unit ${vehicle.unitNumber}`,
          vehicle.licensePlate,
          vehicle.make && vehicle.model ? `${vehicle.make} ${vehicle.model}` : null,
        ]
          .filter(Boolean)
          .join(" · ");

        onVehicleSelected(vehicle.id, label);
        setNotice(`Vehicle selected: ${label}`);
        setVinInput("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Vehicle not found.");
      } finally {
        setLookingUp(false);
      }
    },
    [onVehicleSelected]
  );

  return (
    <div className={cn("space-y-3 rounded-lg border border-border bg-canvas/30 p-3", className)}>
      <p className="text-sm font-medium text-navy">Scan or enter vehicle</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() =>
            setNotice(
              "Use the OLOG mobile app to scan a vehicle QR code or VIN barcode, or enter the VIN below."
            )
          }
          className="inline-flex items-center gap-2 rounded-lg border border-orange/40 bg-orange/5 px-3 py-2 text-sm font-medium text-navy hover:bg-orange/10"
        >
          <QrCode className="h-4 w-4 text-orange" />
          QR scan (mobile)
        </button>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={vinInput}
          onChange={(e) => setVinInput(e.target.value.toUpperCase())}
          placeholder="Enter VIN or unit number"
          className="flex-1 rounded-lg border border-input px-3 py-2.5 font-mono text-sm uppercase"
        />
        <button
          type="button"
          disabled={lookingUp || vinInput.trim().length < 3}
          onClick={() => void lookup(vinInput)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          <ScanLine className="h-4 w-4" />
          {lookingUp ? "Looking up…" : "Find vehicle"}
        </button>
      </div>
      {notice ? <p className="text-sm text-emerald-700">{notice}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
