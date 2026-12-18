const apiUrlInput = document.getElementById("apiUrl");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const loginBtn = document.getElementById("login-btn");
const importBtn = document.getElementById("import-btn");
const syncBtn = document.getElementById("sync-btn");
const logoutBtn = document.getElementById("logout-btn");
const loginForm = document.getElementById("login-form");
const importForm = document.getElementById("import-form");
const signedIn = document.getElementById("signed-in");
const statusEl = document.getElementById("status");
const syncStatusEl = document.getElementById("sync-status");

function setStatus(message, kind) {
  statusEl.textContent = message;
  statusEl.className = kind === "error" ? "error" : kind === "ok" ? "ok" : "muted";
}

function normalizeApiUrl(value) {
  return String(value || "")
    .trim()
    .replace(/\/$/, "");
}

function unwrap(body) {
  if (body && typeof body === "object" && body.data) {
    return body.data;
  }
  return body;
}

async function loadSession() {
  const stored = await chrome.storage.local.get([
    "apiUrl",
    "token",
    "tenantId",
    "email",
  ]);
  if (stored.apiUrl) apiUrlInput.value = stored.apiUrl;
  if (stored.email) emailInput.value = stored.email;
  const signedInReady = Boolean(stored.token && stored.tenantId && stored.apiUrl);
  loginForm.hidden = signedInReady;
  importForm.hidden = !signedInReady;
  if (signedInReady) {
    signedIn.textContent = `Signed in as ${stored.email || "OLOG user"}`;
  }
}

async function showSyncStatus() {
  if (!syncStatusEl) return;
  const stored = await chrome.storage.local.get("syncStatus");
  const status = stored.syncStatus;
  const lines = Array.isArray(status?.lines) ? status.lines.filter(Boolean) : [];
  syncStatusEl.textContent = lines.join("\n");
}

async function login() {
  const apiUrl = normalizeApiUrl(apiUrlInput.value);
  const email = emailInput.value.trim();
  const password = passwordInput.value;
  if (!apiUrl || !email || !password) {
    setStatus("Enter OLOG URL, email, and password.", "error");
    return;
  }

  loginBtn.disabled = true;
  setStatus("Signing in…");
  try {
    const response = await fetch(`${apiUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const body = unwrap(await response.json());
    if (!response.ok) {
      throw new Error(body.error || body.message || "Login failed.");
    }
    if (body.mfaRequired) {
      throw new Error("MFA is on for this account. Sign in on the OLOG website first, then try again.");
    }
    if (body.mustChangePassword) {
      throw new Error("Set your password on the OLOG website before using the plugin.");
    }
    if (!body.token || !body.tenantId) {
      throw new Error("This OLOG login cannot import Amazon data.");
    }

    await chrome.storage.local.set({
      apiUrl,
      token: body.token,
      tenantId: body.tenantId,
      email,
    });
    passwordInput.value = "";
    await loadSession();
    setStatus("Signed in. Leave Amazon open, then press Sync now.", "ok");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Login failed.", "error");
  } finally {
    loginBtn.disabled = false;
  }
}

async function importPage() {
  const stored = await chrome.storage.local.get(["apiUrl", "token", "tenantId"]);
  if (!stored.apiUrl || !stored.token || !stored.tenantId) {
    setStatus("Sign in to OLOG first.", "error");
    return;
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !tab.url.includes("logistics.amazon.com")) {
    setStatus("Open a logistics.amazon.com page first.", "error");
    return;
  }

  importBtn.disabled = true;
  setStatus("Reading Amazon page…");
  try {
    let response;
    try {
      response = await chrome.tabs.sendMessage(tab.id, {
        type: "OLOG_COLLECT_AMAZON_PAGE",
      });
    } catch {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content.js"],
      });
      response = await chrome.tabs.sendMessage(tab.id, {
        type: "OLOG_COLLECT_AMAZON_PAGE",
      });
    }

    if (!response?.ok || !response.payload) {
      throw new Error(response?.error || "Could not read the Amazon page.");
    }

    setStatus("Sending to OLOG…");
    const save = await fetch(`${stored.apiUrl}/api/v1/amazon-imports`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${stored.token}`,
        "x-tenant-id": stored.tenantId,
      },
      body: JSON.stringify(response.payload),
    });
    const body = unwrap(await save.json());
    if (!save.ok) {
      throw new Error(body.error || body.message || "Import failed.");
    }

    const label = body.label || "Amazon page";
    const summary = body.summary ? ` ${body.summary}` : "";
    setStatus(`Imported ${label}.${summary}`, "ok");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Import failed.", "error");
  } finally {
    importBtn.disabled = false;
  }
}

async function syncNow() {
  if (syncBtn) syncBtn.disabled = true;
  setStatus("Sync started. Leave Amazon signed in.", "ok");
  try {
    await chrome.runtime.sendMessage({ type: "OLOG_SYNC_NOW" });
    await showSyncStatus();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Sync failed.", "error");
  } finally {
    if (syncBtn) syncBtn.disabled = false;
  }
}

loginBtn.addEventListener("click", () => void login());
importBtn.addEventListener("click", () => void importPage());
if (syncBtn) syncBtn.addEventListener("click", () => void syncNow());
logoutBtn.addEventListener("click", () => {
  void chrome.storage.local.remove(["token", "tenantId"]).then(() => {
    void loadSession();
    setStatus("Signed out of the plugin.");
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.syncStatus) {
    void showSyncStatus();
  }
});

void loadSession();
void showSyncStatus();
