import { z } from "zod";

const uuid = z.string().uuid();

const employeeRoleEnum = z.enum(["COMPANY_ADMIN", "SUPERVISOR", "EMPLOYEE"]);

const optionalDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
  .optional()
  .or(z.literal(""));

export const createEmployeeSchema = z.object({
  employeeCode: z.string().min(1).optional(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional(),
  role: employeeRoleEnum.default("EMPLOYEE"),
  hireDate: z.string().datetime().optional(),
  departmentId: uuid.optional(),
  position: z.string().optional(),
  jobRole: z.enum(["DRIVER", "LEAD_DRIVER", "DISPATCHER"]).optional().nullable(),
  supervisorId: uuid.optional(),
  driverLicense: z.string().optional(),
  licenseExpiration: optionalDateString,
  hourlyRate: z.coerce.number().min(0).optional(),
  overtimeRate: z.coerce.number().min(0).optional(),
  payrollId: z.string().optional(),
  certificationAlerts: z.record(z.string(), z.unknown()).optional(),
});

export const updateEmployeeSchema = createEmployeeSchema.partial();

export {
  createShiftSchema,
  updateShiftSchema,
} from "@/lib/validations/shifts";

export const createShiftSwapSchema = z.object({
  requesterShiftId: uuid,
  targetShiftId: uuid.optional(),
  targetEmployeeId: uuid.optional(),
  notes: z.string().optional(),
});

export const updateShiftSwapStatusSchema = z.object({
  status: z.enum(["REQUESTED", "PENDING_APPROVAL", "APPROVED", "REJECTED", "CANCELLED"]),
  approvedById: uuid.optional(),
});

export const createOpenShiftClaimSchema = z.object({
  shiftId: uuid,
  employeeId: uuid,
  notes: z.string().optional(),
});

export {
  createMessageSchema,
  openDirectConversationSchema,
  createAnnouncementSchema,
} from "@/lib/validations/communications";

export const createVehicleInspectionSchema = z.object({
  employeeId: uuid,
  vehicleId: uuid.optional(),
  inspectionType: z.enum(["PRE_TRIP", "POST_TRIP"]),
  tiresOk: z.boolean(),
  brakesOk: z.boolean(),
  lightsOk: z.boolean().optional(),
  mirrorsOk: z.boolean().optional(),
  windshieldOk: z.boolean().optional(),
  fuelLevel: z.string().optional(),
  mileage: z.number().int().optional(),
  hasDefects: z.boolean().optional(),
  defectNotes: z.string().optional(),
  defectSeverity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  defectPhotos: z.array(z.string()).optional(),
});
