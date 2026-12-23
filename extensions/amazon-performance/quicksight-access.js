const ORIGINS = ["https://*.quicksight.aws.amazon.com/*"];
const MATCHES = ["https://*.quicksight.aws.amazon.com/embed/*"];
const SCRIPTS = [
  {
    id: "olog-qs-main",
    js: ["inject-quicksight.js"],
    runAt: "document_start",
    world: "MAIN",
  },
  {
    id: "olog-qs-isolated",
    js: ["quicksight-collect.js", "content-quicksight.js"],
    runAt: "document_idle",
    world: "ISOLATED",
  },
];

function fullScript(s) {
  return {
    id: s.id,
    js: s.js.slice(),
    matches: MATCHES.slice(),
    runAt: s.runAt,
    world: s.world,
    allFrames: true,
    persistAcrossSessions: true,
  };
}

function sameAs(reg, s) {
  return (
    !!reg &&
    JSON.stringify(reg.js || []) === JSON.stringify(s.js) &&
    reg.runAt === s.runAt &&
    (reg.world || "ISOLATED") === s.world &&
    reg.allFrames === true &&
    JSON.stringify(reg.matches || []) === JSON.stringify(MATCHES)
  );
}

let chain = Promise.resolve();

export const QS_ORIGINS = ORIGINS;

export async function hasQuickSightAccess() {
  try {
    return Boolean(await chrome.permissions.contains({ origins: ORIGINS }));
  } catch {
    return false;
  }
}

async function syncScripts() {
  const has = await hasQuickSightAccess();
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: SCRIPTS.map((s) => s.id) }).catch(() => []);
  const byId = {};
  for (const reg of existing || []) {
    if (reg?.id) byId[reg.id] = reg;
  }
  if (!has) {
    const ids = Object.keys(byId);
    if (ids.length) {
      await chrome.scripting.unregisterContentScripts({ ids }).catch(() => null);
    }
    return false;
  }
  const stale = SCRIPTS.filter((s) => byId[s.id] && !sameAs(byId[s.id], s)).map((s) => s.id);
  if (stale.length) {
    await chrome.scripting.unregisterContentScripts({ ids: stale }).catch(() => null);
  }
  const missing = SCRIPTS.filter((s) => !byId[s.id] || stale.includes(s.id)).map(fullScript);
  if (!missing.length) return true;
  try {
    await chrome.scripting.registerContentScripts(missing);
  } catch (error) {
    if (!/already|duplicate/i.test(String(error?.message || error))) throw error;
  }
  return true;
}

export function ensureQuickSightScripts() {
  const run = chain.then(syncScripts, syncScripts);
  chain = run.catch(() => {});
  return run;
}