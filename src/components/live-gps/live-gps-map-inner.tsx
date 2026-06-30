"use client";

import { useEffect, useMemo } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import type { LiveDriverRecord, LocationHistoryPoint } from "@/lib/gps/types";
import "leaflet/dist/leaflet.css";

type LiveGpsMapInnerProps = {
  drivers: LiveDriverRecord[];
  selectedEmployeeId: string | null;
  trail: LocationHistoryPoint[];
  onSelectDriver: (employeeId: string) => void;
};

const workingIcon = L.divIcon({
  className: "",
  html: `<span style="display:block;width:14px;height:14px;border-radius:9999px;background:#16a34a;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)"></span>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

const breakIcon = L.divIcon({
  className: "",
  html: `<span style="display:block;width:14px;height:14px;border-radius:9999px;background:#f97316;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)"></span>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

const selectedIcon = L.divIcon({
  className: "",
  html: `<span style="display:block;width:18px;height:18px;border-radius:9999px;background:#0f2744;border:3px solid #f97316;box-shadow:0 1px 6px rgba(0,0,0,.4)"></span>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function MapViewport({
  drivers,
  selectedEmployeeId,
  trail,
}: {
  drivers: LiveDriverRecord[];
  selectedEmployeeId: string | null;
  trail: LocationHistoryPoint[];
}) {
  const map = useMap();

  const boundsPoints = useMemo(() => {
    const points: Array<[number, number]> = drivers.map((driver) => [
      driver.latitude,
      driver.longitude,
    ]);

    for (const point of trail) {
      points.push([point.latitude, point.longitude]);
    }

    return points;
  }, [drivers, trail]);

  useEffect(() => {
    if (boundsPoints.length === 0) return;

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 14);
      return;
    }

    map.fitBounds(boundsPoints, { padding: [48, 48], maxZoom: 15 });
  }, [boundsPoints, map, selectedEmployeeId]);

  return null;
}

export function LiveGpsMapInner({
  drivers,
  selectedEmployeeId,
  trail,
  onSelectDriver,
}: LiveGpsMapInnerProps) {
  const defaultCenter: [number, number] =
    drivers.length > 0
      ? [drivers[0].latitude, drivers[0].longitude]
      : [39.8283, -98.5795];

  const trailPositions = trail.map(
    (point) => [point.latitude, point.longitude] as [number, number]
  );

  return (
    <MapContainer
      center={defaultCenter}
      zoom={drivers.length > 0 ? 12 : 4}
      className="h-full min-h-[420px] w-full rounded-xl"
      scrollWheelZoom
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapViewport
        drivers={drivers}
        selectedEmployeeId={selectedEmployeeId}
        trail={trail}
      />
      {drivers.map((driver) => {
        const isSelected = driver.employeeId === selectedEmployeeId;
        const icon =
          isSelected
            ? selectedIcon
            : driver.status === "ON_BREAK"
              ? breakIcon
              : workingIcon;

        return (
          <Marker
            key={driver.employeeId}
            position={[driver.latitude, driver.longitude]}
            icon={icon}
            eventHandlers={{
              click: () => onSelectDriver(driver.employeeId),
            }}
          >
            <Popup>
              <div className="text-sm">
                <p className="font-semibold">{driver.name}</p>
                <p>{driver.employeeCode}</p>
                <p>
                  {driver.status === "ON_BREAK" ? "On break" : "On shift"}
                  {driver.shiftLocation ? ` · ${driver.shiftLocation}` : ""}
                </p>
              </div>
            </Popup>
          </Marker>
        );
      })}
      {trailPositions.length > 1 ? (
        <Polyline positions={trailPositions} pathOptions={{ color: "#f97316", weight: 4 }} />
      ) : null}
    </MapContainer>
  );
}
