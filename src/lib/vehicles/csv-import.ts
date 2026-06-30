import type { VehicleStatus } from "@/lib/vehicles/types";

export type CsvVehicleRow = {
  rowNumber: number;
  make: string;
  model: string;
  year: string;
  licensePlate: string;
  insuranceExpiration: string;
  vin: string;
  status: string;
  unitNumber: string;
};

export type PreparedVehicleImport = {
  rowNumber: number;
  make: string;
  model: string;
  year: number;
  licensePlate: string;
  insuranceExpiration?: string;
  vin?: string;
  status: VehicleStatus;
  unitNumber?: string;
};

export type CsvImportRowError = {
  rowNumber: number;
  message: string;
  raw?: Partial<CsvVehicleRow>;
};

export type CsvImportParseResult = {
  headers: string[];
  rows: CsvVehicleRow[];
  prepared: PreparedVehicleImport[];
  errors: CsvImportRowError[];
};
