/**
 * Calls an OLOG cron API route with CRON_SECRET.
 * Uses APP_URL when set; otherwise Netlify's URL env var.
 *
 * Kept outside netlify/functions so Netlify does not deploy this as its own function.
 */
export async function invokeCron(jobPath) {
  const baseUrl = (process.env.APP_URL || process.env.URL || "").replace(/\/$/, "");
  const secret = process.env.CRON_SECRET?.trim();

  if (!baseUrl) {
    throw new Error("APP_URL (or Netlify URL) is not configured for scheduled cron jobs.");
  }

  if (!secret) {
    throw new Error("CRON_SECRET is not configured for scheduled cron jobs.");
  }

  const url = `${baseUrl}/api/v1/cron/${jobPath}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "x-cron-secret": secret,
      "Content-Type": "application/json",
    },
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Cron ${jobPath} failed (${response.status}): ${text.slice(0, 500)}`);
  }

  console.log(`[cron:${jobPath}] ok`, text.slice(0, 500));
  return { statusCode: 200, body: text };
}
