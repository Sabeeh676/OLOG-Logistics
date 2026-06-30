export type CompanyHolidayRecord = {
  id: string;
  tenantId: string;
  name: string;
  date: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export function serializeCompanyHoliday(row: {
  id: string;
  tenantId: string;
  name: string;
  date: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): CompanyHolidayRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    date: row.date.toISOString().slice(0, 10),
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const DEFAULT_HOLIDAY_PAY_MULTIPLIER = 1.5;
