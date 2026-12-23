import { fetchMonthInvoices, priorCalendarMonth } from "./recon-invoices-fetch.js";
import { monthPeriod } from "./recon-invoices-lib.js";
import { postFleetInvoices } from "./sync.js";

export async function publishFleetMonthlyInvoices(stored, pluginConfig, importCtx) {
  const station = String(importCtx?.stationCode || pluginConfig?.stationCode || "").trim().toUpperCase();
  const boardDate = String(importCtx?.importDay || "").slice(0, 10);
  const month = priorCalendarMonth(boardDate);
  if (!station || !month) {
    return "Fleet invoices: no station or board date.";
  }
  const res = await fetchMonthInvoices({ month, stationCode: station });
  if (!res.ok) {
    return `Fleet invoices (${month}): ${res.text || res.reason || "could not load."}`;
  }
  const period = monthPeriod(month);
  const summary = await postFleetInvoices(stored, {
    stationCode: station,
    month,
    monthLabel: period?.label || month,
    files: {
      prepayment: res.prepayment,
      reconciliation: res.reconciliation,
    },
  });
  return `Fleet invoices (${month}): ${summary}`;
}