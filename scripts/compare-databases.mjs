import { Pool } from "pg";

const OLD_DB =
  "postgres://postgres:postgres@localhost:51214/template1?sslmode=disable";
const NEW_DB =
  "postgresql://olog:olog_secret@localhost:5433/olog_logistics?schema=public";

const TABLES = [
  "tenants",
  "departments",
  "locations",
  "users",
  "employees",
  "certifications",
  "vehicles",
  "routes",
  "shifts",
  "shift_swaps",
  "open_shift_claims",
  "employee_work_schedules",
  "time_punches",
  "timesheets",
  "timesheet_entries",
  "leave_requests",
  "announcements",
  "announcement_read_receipts",
  "conversations",
  "conversation_members",
  "messages",
  "message_read_receipts",
  "vehicle_inspections",
  "user_invitations",
  "audit_logs",
  "notifications",
  "notification_read_receipts",
];

async function counts(pool, label) {
  console.log(`\n${label}`);
  for (const table of TABLES) {
    try {
      const { rows } = await pool.query(`SELECT COUNT(*)::int AS n FROM ${table}`);
      if (rows[0].n > 0) console.log(`  ${table}: ${rows[0].n}`);
    } catch {
      /* table missing */
    }
  }
}

const oldPool = new Pool({ connectionString: OLD_DB });
const newPool = new Pool({ connectionString: NEW_DB });
await counts(oldPool, "OLD (51214)");
await counts(newPool, "NEW (5433)");
await oldPool.end();
await newPool.end();
