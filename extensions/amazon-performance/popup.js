import { formatActivityTime } from "./activity-log.js";
import {
  calendarDay,
  currentWeekInput,
  fetchPluginConfig,
  stationForCode,
} from "./plugin-config.js";
import { initPacingEditor } from "./popup-pacing.js";
import { fillScheduleStationSelects, initAutoSyncSchedules } from "./popup-schedules.js";
import { QS_ORIGINS, hasQuickSightAccess, ensureQuickSightScripts } from "./quicksight-access.js";

const versionLabel = document.getElementById("extension-version");
if (versionLabel) {
  try {
    const v = chrome.runtime.getManifest().version;
    versionLabel.textContent = `Data importer · v${v}`;
  } catch {
    versionLabel.textContent = "Data importer";
  }
}

const apiUrlInput = document.getElementById("apiUrl");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const loginBtn = document.getElementById("login-btn");
const loginForm = document.getElementById("login-form");
const importForm = document.getElementById("import-form");
const signedIn = document.getElementById("signed-in");
const statusLogin = document.getElementById("status");
const statusMain = document.getElementById("status-main");
const syncBtn = document.getElementById("sync-btn");
const logoutBtn = document.getElementById("logout-btn");
const routesStation = document.getElementById("routes-station");
const fleetStation = document.getElementById("fleet-station");
const routesDay = document.getElementById("routes-day");
const importRoutesBtn = document.getElementById("import-routes-btn");
const importFleetBtn = document.getElementById("import-fleet-btn");
const perfWeek = document.getElementById("perf-week");
const importPerfBtn = document.getElementById("import-perf-btn");
const dspCodeInput = document.getElementById("dsp-code");
const jobDemandBtn = document.getElementById("job-demand-btn");
const jobDailyBtn = document.getElementById("job-daily-btn");
const jobDvicBtn = document.getElementById("job-dvic-btn");
const jobPackagesBtn = document.getElementById("job-packages-btn");
const dsStatus = document.getElementById("ds-status");
const dsSwitch = document.getElementById("ds-switch");
const dsCheckBtn = document.getElementById("ds-check-btn");
const refreshConfigBtn = document.getElementById("refresh-config-btn");
const dsHistory = document.getElementById("ds-history");
const activityLogEl = document.getElementById("activity-log");
const manualFileInput = document.getElementById("manual-file");

function setStatus(message, kind, target = statusMain) {
  if (!target) return;
  target.textContent = message;
  target.className = `status ${kind === "error" ? "error" : kind === "ok" ? "ok" : "hint"}`;
}

function normalizeApiUrl(value) {
  return String(value || "")
    .trim()
    .replace(/\/$/, "");
}

function unwrap(body) {
  if (body && typeof body === "object" && body.data) return body.data;
  return body;
}

function fillStationSelect(select, config) {
  if (!select) return;
  select.innerHTML = "";
  const stations = Array.isArray(config?.stations) ? config.stations : [];
  for (const station of stations) {
    const option = document.createElement("option");
    option.value = station.code;
    option.textContent = `${station.name} (${station.code})`;
    select.appendChild(option);
  }
  if (stations.length === 0) {
    const option = document.createElement("option");
    option.value = "WNY2";
    option.textContent = "WNY2";
    select.appendChild(option);
  }
}

function renderDailySyncStatus(config) {
  if (!dsStatus) return;
  if (!config) {
    dsStatus.textContent = "Could not load OLOG company settings.";
    return;
  }
  const daily = config.dailySync || {};
  const mode =
    daily.startMode === "auto_manager"
      ? `Auto after ${String(daily.notBeforeTime || "05:00").slice(0, 5)} (company time)`
      : daily.startMode === "first_sync"
        ? "Manual first sync of the day (Settings → Company)"
        : "Scheduled sync";
  const enabled = daily.enabled ? "On" : "Off";
  dsStatus.textContent = `Daily Sync ${enabled} in OLOG · ${mode}. This computer runs jobs when the toggle below is on.`;
}

function renderActivityLog(entries) {
  if (!activityLogEl) return;
  activityLogEl.innerHTML = "";
  const list = Array.isArray(entries) ? entries : [];
  if (list.length === 0) {
    const empty = document.createElement("li");
    empty.className = "log-line log-muted";
    empty.textContent = "No activity yet. Run Sync fleet or Import routes.";
    activityLogEl.appendChild(empty);
    return;
  }
  for (const row of list.slice(0, 40)) {
    const li = document.createElement("li");
    li.className = `log-line log-${row.kind || "ok"}`;
    const time = document.createElement("time");
    time.textContent = formatActivityTime(row.at);
    li.appendChild(time);
    li.append(`${row.text}`);
    activityLogEl.appendChild(li);
  }
}

function renderDsHistory(entries) {
  if (!dsHistory) return;
  dsHistory.innerHTML = "";
  const list = Array.isArray(entries) ? entries : [];
  if (list.length === 0) {
    const empty = document.createElement("li");
    empty.className = "log-line log-muted";
    empty.textContent = "No recent jobs.";
    dsHistory.appendChild(empty);
    return;
  }
  for (const row of list.slice(0, 8)) {
    const li = document.createElement("li");
    li.className = `log-line log-${row.kind || "ok"}`;
    li.textContent = `${formatActivityTime(row.at)} — ${row.text}`;
    dsHistory.appendChild(li);
  }
}

function applyPluginConfig(config) {
  if (!config) return;
  fillStationSelect(routesStation, config);
  fillStationSelect(fleetStation, config);
  fillScheduleStationSelects(config);
  const station = stationForCode(config, config.defaultStationCode);
  routesDay.value = calendarDay(station.timezone);
  perfWeek.value = currentWeekInput(station.timezone);
  dspCodeInput.value = String(config.amazon?.dspCode || "").trim();
  renderDailySyncStatus(config);
}

async function loadSession() {
  const stored = await chrome.storage.local.get([
    "apiUrl",
    "token",
    "tenantId",
    "email",
    "ologPluginConfig",
    "localDailySyncEnabled",
    "activityLog",
  ]);
  if (stored.apiUrl) apiUrlInput.value = stored.apiUrl;
  if (stored.email) emailInput.value = stored.email;
  if (dsSwitch) {
    dsSwitch.checked = stored.localDailySyncEnabled !== false;
  }
  const signedInReady = Boolean(stored.token && stored.tenantId && stored.apiUrl);
  loginForm.hidden = signedInReady;
  importForm.hidden = !signedInReady;
  renderActivityLog(stored.activityLog);
  renderDsHistory(stored.activityLog);
  if (signedInReady) {
    signedIn.textContent = `Signed in as ${stored.email || "OLOG user"}`;
    applyPluginConfig(stored.ologPluginConfig);
    if (!stored.ologPluginConfig) {
      void refreshConfig();
    }
  }
}

async function refreshConfig() {
  const stored = await chrome.storage.local.get(["apiUrl", "token", "tenantId"]);
  if (!stored.token) return;
  try {
    const config = await fetchPluginConfig(stored);
    applyPluginConfig(config);
    setStatus("Company settings refreshed.", "ok");
  } catch (error) {
    setStatus(
      error instanceof Error ? error.message : "Could not load company settings.",
      "error"
    );
  }
}

async function login() {
  const apiUrl = normalizeApiUrl(apiUrlInput.value);
  const email = emailInput.value.trim();
  const password = passwordInput.value;
  if (!apiUrl || !email || !password) {
    setStatus("Enter OLOG URL, email, and password.", "error", statusLogin);
    return;
  }

  loginBtn.disabled = true;
  setStatus("Signing in…", undefined, statusLogin);
  try {
    const response = await fetch(`${apiUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const body = unwrap(await response.json());
    if (!response.ok) throw new Error(body.error || body.message || "Login failed.");
    if (body.mfaRequired) throw new Error("MFA is on. Sign in on the OLOG website first.");
    if (body.mustChangePassword) throw new Error("Set your password on the OLOG website first.");
    if (!body.token || !body.tenantId) throw new Error("This login cannot use the importer.");

    await chrome.storage.local.set({
      apiUrl,
      token: body.token,
      tenantId: body.tenantId,
      email,
      localDailySyncEnabled: true,
    });
    passwordInput.value = "";
    await fetchPluginConfig({ apiUrl, token: body.token, tenantId: body.tenantId });
    await loadSession();
    setStatus("Signed in. Leave Amazon open in Chrome, then run an import.", "ok");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Login failed.", "error", statusLogin);
  } finally {
    loginBtn.disabled = false;
  }
}

async function importRoutes() {
  importRoutesBtn.disabled = true;
  setStatus("Opening Amazon and importing routes…");
  try {
    const response = await chrome.runtime.sendMessage({
      type: "OLOG_IMPORT_ROUTES",
      stationCode: routesStation.value,
      importDay: routesDay.value,
    });
    if (!response?.ok) throw new Error(response?.error || response?.line || "Import failed.");
    setStatus(response.line || "Routes imported.", "ok");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Import failed.", "error");
  } finally {
    importRoutesBtn.disabled = false;
  }
}

async function importFleet() {
  importFleetBtn.disabled = true;
  setStatus("Syncing fleet from Amazon…");
  try {
    const response = await chrome.runtime.sendMessage({
      type: "OLOG_IMPORT_FLEET",
      stationCode: fleetStation.value,
    });
    if (!response?.ok) throw new Error(response?.error || response?.line || "Fleet sync failed.");
    setStatus(response.line || "Fleet synced.", "ok");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Fleet sync failed.", "error");
  } finally {
    importFleetBtn.disabled = false;
  }
}

async function importPerformance() {
  importPerfBtn.disabled = true;
  setStatus("Importing weekly performance files…");
  try {
    const dspOverride = dspCodeInput.value.trim();
    if (dspOverride) {
      const stored = await chrome.storage.local.get("ologPluginConfig");
      const config = stored.ologPluginConfig || {};
      await chrome.storage.local.set({
        ologPluginConfig: {
          ...config,
          amazon: { ...config.amazon, dspCode: dspOverride },
        },
      });
    }
    const response = await chrome.runtime.sendMessage({
      type: "OLOG_IMPORT_PERFORMANCE",
      stationCode: routesStation.value,
      weekInput: perfWeek.value,
    });
    if (!response?.ok) throw new Error(response?.error || response?.line || "Import failed.");
    setStatus(response.line || "Performance imported.", "ok");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Import failed.", "error");
  } finally {
    importPerfBtn.disabled = false;
  }
}

async function syncNow() {
  syncBtn.disabled = true;
  setStatus("Running all enabled sync jobs…", "ok");
  try {
    await chrome.runtime.sendMessage({ type: "OLOG_SYNC_NOW" });
    setStatus("Sync finished. See Activity below.", "ok");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Sync failed.", "error");
  } finally {
    syncBtn.disabled = false;
  }
}

async function runJob(jobId, button) {
  if (button) button.disabled = true;
  setStatus("Starting sync…");
  try {
    const response = await chrome.runtime.sendMessage({ type: "OLOG_SYNC_SINGLE_JOB", jobId });
    if (!response?.ok) throw new Error(response?.error || response?.line || "Sync failed.");
    setStatus(response.line || "Done.", "ok");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Sync failed.", "error");
  } finally {
    if (button) button.disabled = false;
  }
}

function disableWhileRunning(disabled) {
  for (const el of [
    importRoutesBtn,
    importFleetBtn,
    importPerfBtn,
    syncBtn,
    jobDemandBtn,
    jobDailyBtn,
    jobDvicBtn,
    jobPackagesBtn,
    dsCheckBtn,
  ]) {
    if (el) el.disabled = disabled;
  }
}

loginBtn.addEventListener("click", () => void login());
importRoutesBtn.addEventListener("click", () => void importRoutes());
importFleetBtn.addEventListener("click", () => void importFleet());
importPerfBtn.addEventListener("click", () => void importPerformance());
syncBtn.addEventListener("click", () => void syncNow());
jobDemandBtn.addEventListener("click", () => void runJob("demand", jobDemandBtn));
jobDailyBtn.addEventListener("click", () => void runJob("daily_performance", jobDailyBtn));
jobDvicBtn.addEventListener("click", () => void runJob("dvic_posttrip", jobDvicBtn));
jobPackagesBtn.addEventListener("click", () => void runJob("meal_breaks", jobPackagesBtn));
dsCheckBtn.addEventListener("click", () => void syncNow());
refreshConfigBtn.addEventListener("click", () => void refreshConfig());

dsSwitch?.addEventListener("change", () => {
  void chrome.storage.local.set({ localDailySyncEnabled: Boolean(dsSwitch.checked) });
});

manualFileInput?.addEventListener("change", () => {
  const file = manualFileInput.files?.[0];
  if (!file) return;
  setStatus(`Uploading ${file.name}…`);
  void file
    .arrayBuffer()
    .then((buffer) =>
      chrome.runtime.sendMessage({
        type: "OLOG_MANUAL_FILE",
        fileName: file.name,
        bytes: [...new Uint8Array(buffer)],
      })
    )
    .then((response) => {
      if (!response?.ok) throw new Error(response?.error || "Upload failed.");
      setStatus(response.line || "File uploaded.", "ok");
    })
    .catch((error) => {
      setStatus(error instanceof Error ? error.message : "Upload failed.", "error");
    })
    .finally(() => {
      manualFileInput.value = "";
    });
});

logoutBtn.addEventListener("click", () => {
  void chrome.storage.local
    .remove(["token", "tenantId", "ologPluginConfig", "ologPluginConfigFetchedAt"])
    .then(() => {
      void loadSession();
      setStatus("Signed out.", undefined, statusLogin);
    });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.ologPluginConfig) {
    applyPluginConfig(changes.ologPluginConfig.newValue);
  }
  if (changes.activityLog) {
    renderActivityLog(changes.activityLog.newValue);
    renderDsHistory(changes.activityLog.newValue);
  }
  if (changes.syncStatus?.newValue?.running === true) {
    disableWhileRunning(true);
  }
  if (changes.syncStatus?.newValue?.running === false) {
    disableWhileRunning(false);
  }
});

async function renderQsAccess() {
  const stateEl = document.getElementById("qs-access-state");
  const allowBtn = document.getElementById("qs-allow-btn");
  if (!stateEl) return;
  const has = await hasQuickSightAccess();
  stateEl.textContent = has ? "Allowed (QuickSight embeds)" : "Not allowed yet";
  if (allowBtn) allowBtn.hidden = has;
}

document.getElementById("qs-allow-btn")?.addEventListener("click", () => {
  void chrome.permissions
    .request({ origins: QS_ORIGINS })
    .then(() => ensureQuickSightScripts())
    .then(() => renderQsAccess())
    .catch(() => renderQsAccess());
});

chrome.permissions?.onAdded?.addListener(() => void renderQsAccess());
chrome.permissions?.onRemoved?.addListener(() => void renderQsAccess());

initAutoSyncSchedules();
void initPacingEditor();
void loadSession();
void renderQsAccess();