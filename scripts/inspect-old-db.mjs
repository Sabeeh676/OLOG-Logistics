import { Pool } from "pg";

const OLD_DB =
  "postgres://postgres:postgres@localhost:51214/template1?sslmode=disable";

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

const pool = new Pool({ connectionString: OLD_DB, connectionTimeoutMillis: 5000 });

try {
  for (const table of TABLES) {
    try {
      const { rows } = await pool.query(`SELECT COUNT(*)::int AS n FROM ${table}`);
      if (rows[0].n > 0) {
        console.log(`${table}: ${rows[0].n}`);
      }
    } catch {
      console.log(`${table}: (missing)`);
    }
  }
} catch (error) {
  console.error("Old DB unavailable:", error.message);
  process.exit(1);
} finally {
  await pool.end();
}
