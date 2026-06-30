/**
 * Copies employees (and linked users) from the old Prisma dev DB (51214)
 * into the current Docker DB (5433). Safe to run multiple times.
 *
 * Usage: node scripts/migrate-employees-from-old-db.mjs
 */
import { Pool } from "pg";

const OLD_DB =
  "postgres://postgres:postgres@localhost:51214/template1?sslmode=disable";
const NEW_DB =
  "postgresql://olog:olog_secret@localhost:5433/olog_logistics?schema=public";

async function main() {
  const oldPool = new Pool({ connectionString: OLD_DB, connectionTimeoutMillis: 5000 });
  const newPool = new Pool({ connectionString: NEW_DB, connectionTimeoutMillis: 5000 });

  try {
    const { rows: oldEmployees } = await oldPool.query(`
      SELECT e.*, u.email AS user_email, u.password_hash, u.role AS user_role, u.is_active AS user_is_active
      FROM employees e
      LEFT JOIN users u ON u.id = e.user_id
      ORDER BY e.created_at ASC
    `);

    const { rows: existingEmails } = await newPool.query(
      `SELECT email FROM employees`
    );
    const existing = new Set(existingEmails.map((row) => row.email.toLowerCase()));

    let migrated = 0;
    let skipped = 0;

    for (const emp of oldEmployees) {
      if (existing.has(emp.email.toLowerCase())) {
        skipped += 1;
        continue;
      }

      const client = await newPool.connect();
      try {
        await client.query("BEGIN");

        let userId = emp.user_id;
        if (userId && emp.user_email) {
          await client.query(
            `INSERT INTO users (id, tenant_id, email, password_hash, role, is_active, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             ON CONFLICT (id) DO NOTHING`,
            [
              userId,
              emp.tenant_id,
              emp.user_email,
              emp.password_hash,
              emp.user_role ?? "EMPLOYEE",
              emp.user_is_active ?? true,
              emp.created_at,
              emp.updated_at,
            ]
          );
        } else {
          userId = null;
        }

        await client.query(
          `INSERT INTO employees (
            id, tenant_id, user_id, employee_code, first_name, last_name, email, phone,
            hire_date, department_id, position, role, supervisor_id, hourly_rate, overtime_rate,
            payroll_id, driver_license, license_expiration, certification_alerts, is_active,
            created_at, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8,
            $9, $10, $11, $12, $13, $14, $15,
            $16, $17, $18, $19, $20,
            $21, $22
          )
          ON CONFLICT (id) DO NOTHING`,
          [
            emp.id,
            emp.tenant_id,
            userId,
            emp.employee_code,
            emp.first_name,
            emp.last_name,
            emp.email,
            emp.phone,
            emp.hire_date,
            emp.department_id,
            emp.position,
            emp.role,
            emp.supervisor_id,
            emp.hourly_rate,
            emp.overtime_rate,
            emp.payroll_id,
            emp.driver_license,
            emp.license_expiration,
            emp.certification_alerts,
            emp.is_active,
            emp.created_at,
            emp.updated_at,
          ]
        );

        await client.query("COMMIT");
        migrated += 1;
        console.log(`Migrated: ${emp.first_name} ${emp.last_name} (${emp.email})`);
      } catch (error) {
        await client.query("ROLLBACK");
        console.error(
          `Failed: ${emp.first_name} ${emp.last_name} (${emp.email})`,
          error.message
        );
      } finally {
        client.release();
      }
    }

    console.log(`\nDone. Migrated ${migrated}, skipped ${skipped} (already present).`);
  } finally {
    await oldPool.end();
    await newPool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
