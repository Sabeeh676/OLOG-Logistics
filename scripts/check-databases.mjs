import { Pool } from "pg";

async function check(label, connectionString) {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 4000 });
  try {
    const count = await pool.query("SELECT COUNT(*)::int AS n FROM employees");
    const names = await pool.query(
      "SELECT first_name, last_name, email FROM employees ORDER BY last_name LIMIT 30"
    );
    console.log(`\n=== ${label} ===`);
    console.log("employee count:", count.rows[0].n);
    for (const row of names.rows) {
      console.log(` - ${row.first_name} ${row.last_name} (${row.email})`);
    }
  } catch (error) {
    console.log(`\n=== ${label} ===`);
    console.log("unavailable:", error.message);
  } finally {
    await pool.end();
  }
}

await check(
  "Current app DB (Docker 5433)",
  "postgresql://olog:olog_secret@localhost:5433/olog_logistics?schema=public"
);
await check(
  "Old Prisma dev DB (51214)",
  "postgres://postgres:postgres@localhost:51214/template1?sslmode=disable"
);
