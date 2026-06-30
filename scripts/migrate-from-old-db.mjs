/**
 * Migrates all tenant data from the old Prisma dev DB (port 51214)
 * into the current Docker DB (port 5433). Preserves UUIDs where possible.
 * Remaps employee FKs when seed data reused the same emails with new IDs.
 *
 * Usage: npm run db:migrate-old
 */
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
  "employee_work_schedules",
  "shifts",
  "shift_swaps",
  "open_shift_claims",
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

const EMPLOYEE_FK_COLUMNS = [
  "employee_id",
  "supervisor_id",
  "driver_id",
  "requester_id",
  "target_employee_id",
];

async function getColumns(pool, table) {
  const { rows } = await pool.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1
     ORDER BY ordinal_position`,
    [table]
  );
  return new Set(rows.map((r) => r.column_name));
}

async function tableExists(pool, table) {
  const { rows } = await pool.query(
    `SELECT 1 FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name = $1`,
    [table]
  );
  return rows.length > 0;
}

function remapEmployeeIds(row, employeeIdMap) {
  const copy = { ...row };
  for (const col of EMPLOYEE_FK_COLUMNS) {
    if (copy[col] && employeeIdMap.has(copy[col])) {
      copy[col] = employeeIdMap.get(copy[col]);
    }
  }
  return copy;
}

async function buildEmployeeIdMap(oldPool, newPool) {
  const { rows: oldRows } = await oldPool.query(
    `SELECT id, email FROM employees`
  );
  const { rows: newRows } = await newPool.query(
    `SELECT id, email FROM employees`
  );
  const newByEmail = new Map(
    newRows.map((r) => [r.email.toLowerCase(), r.id])
  );
  const map = new Map();
  for (const row of oldRows) {
    const newId = newByEmail.get(row.email.toLowerCase());
    if (newId) map.set(row.id, newId);
  }
  return map;
}

async function insertRow(newPool, table, row, newColumns) {
  const cols = Object.keys(row).filter((c) => newColumns.has(c));
  if (cols.length === 0) return "skip";

  const placeholders = cols.map((_, i) => `$${i + 1}`).join(", ");
  const sql = `INSERT INTO "${table}" (${cols.map((c) => `"${c}"`).join(", ")})
               VALUES (${placeholders})
               ON CONFLICT (id) DO NOTHING`;

  const result = await newPool.query(
    sql,
    cols.map((c) => row[c])
  );
  return result.rowCount === 1 ? "copied" : "exists";
}

async function migrateEmployees(oldPool, newPool, employeeIdMap, newColumns) {
  const { rows } = await oldPool.query(`SELECT * FROM employees`);
  let copied = 0;
  let mapped = 0;
  let exists = 0;

  for (const row of rows) {
    if (employeeIdMap.has(row.id)) {
      mapped += 1;
      continue;
    }

    const remapped = remapEmployeeIds(row, employeeIdMap);
    try {
      const status = await insertRow(newPool, "employees", remapped, newColumns);
      if (status === "copied") {
        copied += 1;
        employeeIdMap.set(row.id, row.id);
        console.log(`    + employee: ${row.first_name} ${row.last_name}`);
      } else {
        exists += 1;
        employeeIdMap.set(row.id, row.id);
      }
    } catch (error) {
      console.error(
        `    ! employee ${row.email}: ${error.message}`
      );
    }
  }

  return { copied, mapped, exists, total: rows.length };
}

async function migrateTable(
  oldPool,
  newPool,
  table,
  newColumns,
  employeeIdMap,
  { remapEmployees = false } = {}
) {
  if (!(await tableExists(oldPool, table))) {
    return { table, skipped: true, reason: "missing in old DB" };
  }
  if (!(await tableExists(newPool, table))) {
    return { table, skipped: true, reason: "missing in new DB" };
  }

  if (table === "employees") {
    const result = await migrateEmployees(
      oldPool,
      newPool,
      employeeIdMap,
      newColumns
    );
    return { table, ...result };
  }

  const { rows } = await oldPool.query(`SELECT * FROM "${table}"`);
  if (rows.length === 0) {
    return { table, copied: 0, exists: 0, total: 0 };
  }

  let copied = 0;
  let exists = 0;
  let errors = 0;

  for (const raw of rows) {
    const row = remapEmployees ? remapEmployeeIds(raw, employeeIdMap) : raw;
    try {
      const status = await insertRow(newPool, table, row, newColumns);
      if (status === "copied") copied += 1;
      else exists += 1;
    } catch (error) {
      errors += 1;
      if (errors <= 3) {
        console.error(`    ! ${table} row ${raw.id}: ${error.message}`);
      }
    }
  }

  if (errors > 3) {
    console.error(`    ! ${table}: ${errors - 3} more errors omitted`);
  }

  return { table, copied, exists, errors, total: rows.length };
}

const EMPLOYEE_REMAP_TABLES = new Set([
  "employees",
  "routes",
  "employee_work_schedules",
  "shifts",
  "shift_swaps",
  "open_shift_claims",
  "time_punches",
  "timesheets",
  "timesheet_entries",
  "leave_requests",
  "vehicle_inspections",
]);

async function main() {
  const oldPool = new Pool({
    connectionString: OLD_DB,
    connectionTimeoutMillis: 8000,
  });
  const newPool = new Pool({
    connectionString: NEW_DB,
    connectionTimeoutMillis: 8000,
  });

  const columnCache = new Map();
  async function colsFor(table) {
    if (!columnCache.has(table)) {
      columnCache.set(table, await getColumns(newPool, table));
    }
    return columnCache.get(table);
  }

  try {
    await oldPool.query("SELECT 1");
    console.log("Old DB (51214): connected");
    await newPool.query("SELECT 1");
    console.log("New DB (5433): connected\n");

    const employeeIdMap = await buildEmployeeIdMap(oldPool, newPool);
    console.log(
      `Employee ID map: ${employeeIdMap.size} email matches (seed → old IDs remapped)\n`
    );

    await newPool.query("SET session_replication_role = 'replica'");

    const results = [];
    for (const table of TABLES) {
      try {
        const result = await migrateTable(
          oldPool,
          newPool,
          table,
          await colsFor(table),
          employeeIdMap,
          { remapEmployees: EMPLOYEE_REMAP_TABLES.has(table) }
        );
        results.push(result);
        if (result.skipped) {
          console.log(`  ${table}: skipped (${result.reason})`);
        } else if (table === "employees") {
          console.log(
            `  ${table}: ${result.copied} copied, ${result.mapped} mapped by email, ${result.exists} already present`
          );
        } else {
          console.log(
            `  ${table}: ${result.copied} copied, ${result.exists ?? 0} already present` +
              (result.errors ? `, ${result.errors} errors` : "") +
              ` (${result.total} in old)`
          );
        }
      } catch (error) {
        console.error(`  ${table}: ERROR — ${error.message}`);
        results.push({ table, error: error.message });
      }
    }

    await newPool.query("SET session_replication_role = 'origin'");

    // Fix routes that were copied before employee remap existed
    for (const [oldId, newId] of employeeIdMap) {
      if (oldId !== newId) {
        await newPool.query(
          `UPDATE routes SET driver_id = $1 WHERE driver_id = $2`,
          [newId, oldId]
        );
      }
    }

    const { rows: employees } = await newPool.query(
      `SELECT first_name, last_name, email FROM employees ORDER BY first_name, last_name`
    );
    console.log("\nEmployees in new DB:");
    for (const e of employees) {
      console.log(`  - ${e.first_name} ${e.last_name} (${e.email})`);
    }

    const { rows: counts } = await newPool.query(`
      SELECT 'vehicles' AS t, COUNT(*)::int AS n FROM vehicles
      UNION ALL SELECT 'shifts', COUNT(*)::int FROM shifts
      UNION ALL SELECT 'time_punches', COUNT(*)::int FROM time_punches
      UNION ALL SELECT 'leave_requests', COUNT(*)::int FROM leave_requests
      UNION ALL SELECT 'announcements', COUNT(*)::int FROM announcements
    `);
    console.log("\nKey record counts:");
    for (const c of counts) console.log(`  ${c.t}: ${c.n}`);

    const totalCopied = results.reduce((n, r) => n + (r.copied ?? 0), 0);
    console.log(`\nDone. ${totalCopied} new rows copied this run.`);
  } catch (error) {
    console.error("Migration failed:", error.message);
    console.error(
      "Ensure old Prisma dev DB is running (npx prisma dev) and Docker Postgres is on port 5433."
    );
    process.exit(1);
  } finally {
    await oldPool.end();
    await newPool.end();
  }
}

main();
