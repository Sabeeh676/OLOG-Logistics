export type LocationRecord = {
  id: string;
  tenantId: string;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  geofenceRadiusMeters: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type LocationFormValues = {
  name: string;
  address: string;
  latitude: string;
  longitude: string;
  geofenceRadiusMeters: string;
  isActive: boolean;
};

export function serializeLocation(row: {
  id: string;
  tenantId: string;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  geofenceRadiusMeters: number | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): LocationRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    address: row.address,
    latitude: row.latitude,
    longitude: row.longitude,
    geofenceRadiusMeters: row.geofenceRadiusMeters,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function locationToFormValues(location: LocationRecord): LocationFormValues {
  return {
    name: location.name,
    address: location.address ?? "",
    latitude: location.latitude != null ? String(location.latitude) : "",
    longitude: location.longitude != null ? String(location.longitude) : "",
    geofenceRadiusMeters:
      location.geofenceRadiusMeters != null
        ? String(location.geofenceRadiusMeters)
        : "",
    isActive: location.isActive,
  };
}
