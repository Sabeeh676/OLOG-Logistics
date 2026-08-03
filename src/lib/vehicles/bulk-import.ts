import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";
import type {
  CsvImportParseResult,
  CsvImportRowError,
  CsvVehicleRow,
  PreparedVehicleImport,
} from "@/lib/vehicles/csv-import";
import {
  allocateNextVehicleUnitNumber,
  isValidVehicleUnitNumber,
  normalizeVehicleUnitNumber,
} from "@/lib/vehicles/codes";
import { isValidVin, normalizeVin } from "@/lib/vehicles/scan";
import type { VehicleStatus } from "@/lib/vehicles/types";

export type BulkImportResult = {
  fileName?: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  created: number;
  skipped: number;
  parseErrors: CsvImportRowError[];
  skippedLicensePlates: string[];
  message: string;
};

const FIELD_ALIASES: Record<
  string,
  "make" | "model" | "year" | "licensePlate" | "insuranceExpiration" | "vin" | "status" | "unitNumber"
> = {
  make: "make",
  manufacturer: "make",
  model: "model",
  year: "year",
  licenseplate: "licensePlate",
  "license plate": "licensePlate",
  plate: "licensePlate",
  insuranceexpiration: "insuranceExpiration",
  "insurance expiration": "insuranceExpiration",
  "insurance exp": "insuranceExpiration",
  expiration: "insuranceExpiration",
  expiry: "insuranceExpiration",
  "expiration date": "insuranceExpiration",
  vin: "vin",
  status: "status",
  unitnumber: "unitNumber",
  "unit number": "unitNumber",
  unit: "unitNumber",
};

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/\s+/g, " ");
}

function mapStatus(value: string): VehicleStatus | null {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, "_");

  const direct: Record<string, VehicleStatus> = {
    active: "ACTIVE",
    operational: "ACTIVE",
    grounded_active: "GROUNDED_ACTIVE",
    grounded: "GROUNDED_ACTIVE",
    grounded_inactive: "GROUNDED_INACTIVE",
    maintenance: "MAINTENANCE",
    out_of_service: "OUT_OF_SERVICE",
    oos: "OUT_OF_SERVICE",
  };

  return direct[normalized] ?? null;
}

function normalizeExpiration(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, month, day, year] = slashMatch;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }

  return undefined;
}

function normalizeLicensePlate(value: string): string {
  return value.trim().toUpperCase();
}

function normalizeCsvRecord(record: Record<string, unknown>): Omit<CsvVehicleRow, "rowNumber"> {
  const mapped = {
    make: "",
    model: "",
    year: "",
    licensePlate: "",
    insuranceExpiration: "",
    vin: "",
    status: "",
    unitNumber: "",
  };

  for (const [key, rawValue] of Object.entries(record)) {
    const field = FIELD_ALIASES[normalizeHeader(key)];
    if (!field) continue;
    mapped[field] = String(rawValue ?? "").trim();
  }

  return mapped;
}

/** Validates and maps raw CSV row objects (from PapaParse) into Prisma-ready payloads. */
export function prepareVehicleImportRows(
  rows: Record<string, unknown>[]
): CsvImportParseResult {
  const prepared: PreparedVehicleImport[] = [];
  const errors: CsvImportRowError[] = [];
  const parsedRows: CsvImportParseResult["rows"] = [];

  rows.forEach((record, index) => {
    const rowNumber = index + 2;
    const row = normalizeCsvRecord(record);

    parsedRows.push({ rowNumber, ...row });

    if (!row.make || !row.model || !row.year || !row.licensePlate) {
      errors.push({
        rowNumber,
        message: "Make, Model, Year, and License Plate are required.",
        raw: row,
      });
      return;
    }

    const year = Number.parseInt(row.year, 10);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      errors.push({
        rowNumber,
        message: `Invalid year "${row.year}". Use a whole number between 1900 and 2100.`,
        raw: row,
      });
      return;
    }

    let insuranceExpiration: string | undefined;
    if (row.insuranceExpiration) {
      insuranceExpiration = normalizeExpiration(row.insuranceExpiration);
      if (!insuranceExpiration) {
        errors.push({
          rowNumber,
          message: `Invalid insurance expiration "${row.insuranceExpiration}". Use YYYY-MM-DD or MM/DD/YYYY.`,
          raw: row,
        });
        return;
      }
    }

    let status: VehicleStatus = "ACTIVE";
    if (row.status) {
      const mappedStatus = mapStatus(row.status);
      if (!mappedStatus) {
        errors.push({
          rowNumber,
          message: `Unrecognized status "${row.status}".`,
          raw: row,
        });
        return;
      }
      status = mappedStatus;
    }

    let unitNumber: string | undefined;
    if (row.unitNumber?.trim()) {
      const normalized = normalizeVehicleUnitNumber(row.unitNumber);
      if (!isValidVehicleUnitNumber(normalized)) {
        errors.push({
          rowNumber,
          message: `Vehicle ID "${row.unitNumber}" must be 1–6 letters or numbers (e.g. OLOG1).`,
          raw: row,
        });
        return;
      }
      unitNumber = normalized;
    }

    const vin = normalizeVin(row.vin || "");
    if (!isValidVin(vin)) {
      errors.push({
        rowNumber,
        message: "VIN is required and must be a valid 17-character VIN (fleet permanent key).",
        raw: row,
      });
      return;
    }

    prepared.push({
      rowNumber,
      make: row.make,
      model: row.model,
      year,
      licensePlate: normalizeLicensePlate(row.licensePlate),
      insuranceExpiration,
      vin,
      status,
      unitNumber,
    });
  });

  return {
    headers: Object.keys(rows[0] ?? {}),
    rows: parsedRows,
    prepared,
    errors,
  };
}

/** Bulk-inserts validated vehicles with duplicate-safe createMany. */
export async function bulkInsertVehicles(
  tenantId: string,
  prepared: PreparedVehicleImport[],
  fileName?: string
): Promise<BulkImportResult> {
  await ensureTenantExists(tenantId);

  const existingVehicles = await prisma.vehicle.findMany({
    where: { tenantId },
    select: { licensePlate: true, unitNumber: true, vin: true, isActive: true },
  });

  const existingPlates = new Set(
    existingVehicles
      .map((vehicle) => vehicle.licensePlate?.trim().toUpperCase())
      .filter((plate): plate is string => Boolean(plate))
  );
  const existingActiveUnitNumbers = new Set(
    existingVehicles
      .filter((vehicle) => vehicle.isActive)
      .map((vehicle) => normalizeVehicleUnitNumber(vehicle.unitNumber))
  );
  const existingVins = new Set(
    existingVehicles
      .map((vehicle) => vehicle.vin?.trim().toUpperCase())
      .filter((vin): vin is string => Boolean(vin))
  );

  const seenPlates = new Set<string>();
  const seenUnitNumbers = new Set<string>();
  const seenVins = new Set<string>();
  const toInsert: PreparedVehicleImport[] = [];
  const skippedLicensePlates: string[] = [];

  for (const row of prepared) {
    const plateKey = row.licensePlate;
    const vinKey = row.vin?.trim().toUpperCase() ?? "";

    if (existingPlates.has(plateKey) || seenPlates.has(plateKey)) {
      skippedLicensePlates.push(row.licensePlate);
      continue;
    }

    if (!vinKey || existingVins.has(vinKey) || seenVins.has(vinKey)) {
      skippedLicensePlates.push(row.licensePlate);
      continue;
    }

    if (row.unitNumber) {
      const unitKey = normalizeVehicleUnitNumber(row.unitNumber);
      if (existingActiveUnitNumbers.has(unitKey) || seenUnitNumbers.has(unitKey)) {
        skippedLicensePlates.push(row.licensePlate);
        continue;
      }
      seenUnitNumbers.add(unitKey);
    }

    seenPlates.add(plateKey);
    seenVins.add(vinKey);
    toInsert.push(row);
  }

  let created = 0;

  if (toInsert.length > 0) {
    await prisma.$transaction(async (tx) => {
      for (const row of toInsert) {
        const unitNumber = row.unitNumber
          ? normalizeVehicleUnitNumber(row.unitNumber)
          : await allocateNextVehicleUnitNumber(tenantId, tx);

        const createdVehicle = await tx.vehicle.create({
          data: withTenant(tenantId, {
            unitNumber,
            make: row.make,
            model: row.model,
            year: row.year,
            licensePlate: row.licensePlate,
            vin: row.vin,
            status: row.status,
            statusReason: "Imported via CSV",
            statusStartAt: new Date(),
            inServiceAt: new Date(),
            onboardedAt: new Date(),
            insuranceExpiration: row.insuranceExpiration
              ? new Date(`${row.insuranceExpiration}T00:00:00.000Z`)
              : undefined,
          }),
        });
        await tx.vehicleStatusHistory.create({
          data: withTenant(tenantId, {
            vehicleId: createdVehicle.id,
            status: createdVehicle.status,
            note: "Imported via CSV",
            startedAt: new Date(),
          }),
        });
        created += 1;
      }
    });
  }

  return {
    fileName,
    totalRows: prepared.length,
    validRows: prepared.length,
    invalidRows: 0,
    created,
    skipped: skippedLicensePlates.length,
    parseErrors: [],
    skippedLicensePlates,
    message:
      created > 0
        ? `Successfully imported ${created} vehicle${created === 1 ? "" : "s"}.`
        : "No new vehicles were inserted.",
  };
}

export async function runBulkVehicleImport(
  tenantId: string,
  rows: Record<string, unknown>[],
  fileName?: string
): Promise<BulkImportResult & { parseErrors: CsvImportRowError[] }> {
  const parsed = prepareVehicleImportRows(rows);

  if (parsed.rows.length === 0) {
    return {
      fileName,
      totalRows: 0,
      validRows: 0,
      invalidRows: parsed.errors.length,
      created: 0,
      skipped: 0,
      parseErrors: parsed.errors,
      skippedLicensePlates: [],
      message: parsed.errors[0]?.message ?? "No vehicle rows found in CSV.",
    };
  }

  const insertResult = await bulkInsertVehicles(tenantId, parsed.prepared, fileName);

  return {
    ...insertResult,
    totalRows: parsed.rows.length,
    validRows: parsed.prepared.length,
    invalidRows: parsed.errors.length,
    parseErrors: parsed.errors,
  };
}
