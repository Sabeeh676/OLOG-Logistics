import { defaultScheduleRecord, SCHEDULE } from "./extension-config.js";
import {
  cleanTimes,
  computeDueSlot,
  findTickCollisions,
  formatSlotHint,
  nextSlotAfter,
} from "./schedule.js";

const TICK = SCHEDULE.TICK_MINUTES;
const MAX_TIMES = SCHEDULE.MAX_TIMES;

function $(id) {
  return document.getElementById(id);
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatNext(config) {
  return formatSlotHint(nextSlotAfter(new Date(), config));
}

function renderTickWarning(el, times) {
  if (!el) return;
  const pairs = findTickCollisions(times, TICK);
  if (!pairs.length) {
    el.hidden = true;
    el.textContent = "";
    return;
  }
  const collisions = pairs.map(([a, b]) => `${a} and ${b}`);
  el.hidden = false;
  el.textContent = `${collisions.join(", ")} ${collisions.length === 1 ? "will run as one sync" : "will each run as one sync"} because they are closer than ${TICK} minutes apart.`;
}

function renderChips(container, times, onRemove) {
  if (!container) return;
  container.innerHTML = "";
  for (const t of times) {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = t;
    const x = document.createElement("button");
    x.type = "button";
    x.className = "chip-x";
    x.textContent = "×";
    x.addEventListener("click", () => onRemove(t));
    chip.appendChild(x);
    container.appendChild(chip);
  }
}

function bindScheduleEditor(options) {
  const {
    storageKey,
    enabledId,
    chipsId,
    newTimeId,
    addBtnId,
    warnId,
    weekdaysId,
    nextNoteId,
    saveBtnId,
    savedNoteId,
    stationSelectId,
    showStation,
  } = options;

  const enabledEl = $(enabledId);
  const chipsEl = $(chipsId);
  const newTimeEl = $(newTimeId);
  const addBtn = $(addBtnId);
  const warnEl = $(warnId);
  const weekdaysEl = $(weekdaysId);
  const nextNoteEl = $(nextNoteId);
  const saveBtn = $(saveBtnId);
  const savedNoteEl = $(savedNoteId);
  const stationEl = stationSelectId ? $(stationSelectId) : null;

  let draftTimes = SCHEDULE.DEFAULT_TIMES.slice();
  let draftDays = [1, 2, 3, 4, 5];

  function draftConfig() {
    return {
      times: draftTimes,
      days: weekdaysEl?.checked ? [1, 2, 3, 4, 5] : null,
    };
  }

  function refreshUi() {
    renderChips(chipsEl, draftTimes, (t) => {
      draftTimes = draftTimes.filter((row) => row !== t);
      refreshUi();
    });
    renderTickWarning(warnEl, draftTimes);
    if (nextNoteEl) nextNoteEl.textContent = formatNext(draftConfig());
  }

  async function load() {
    const stored = await chrome.storage.local.get(storageKey);
    const sched = { ...defaultScheduleRecord(), ...(stored[storageKey] || {}) };
    draftTimes = Array.isArray(sched.times) && sched.times.length ? sched.times.slice() : SCHEDULE.DEFAULT_TIMES.slice();
    draftDays = Array.isArray(sched.days) ? sched.days : [1, 2, 3, 4, 5];
    if (enabledEl) enabledEl.checked = !!sched.enabled;
    if (weekdaysEl) weekdaysEl.checked = !sched.days || sched.days.length === 5;
    if (stationEl && sched.stationCode) stationEl.value = sched.stationCode;
    refreshUi();
  }

  enabledEl?.addEventListener("change", async () => {
    const stored = await chrome.storage.local.get(storageKey);
    const sched = { ...defaultScheduleRecord(), ...(stored[storageKey] || {}) };
    sched.enabled = Boolean(enabledEl.checked);
    await chrome.storage.local.set({ [storageKey]: sched });
  });

  addBtn?.addEventListener("click", () => {
    const value = String(newTimeEl?.value || "").slice(0, 5);
    if (!value) return;
    draftTimes = cleanTimes([...draftTimes, value], MAX_TIMES);
    refreshUi();
  });

  saveBtn?.addEventListener("click", async () => {
    const stored = await chrome.storage.local.get(storageKey);
    const sched = { ...defaultScheduleRecord(), ...(stored[storageKey] || {}) };
    sched.times = cleanTimes(draftTimes, MAX_TIMES);
    sched.days = weekdaysEl?.checked ? [1, 2, 3, 4, 5] : null;
    if (enabledEl) sched.enabled = Boolean(enabledEl.checked);
    if (stationEl) sched.stationCode = stationEl.value || "";
    if (!sched.times.length) {
      sched.times = SCHEDULE.DEFAULT_TIMES.slice();
      draftTimes = sched.times.slice();
      refreshUi();
    }
    await chrome.storage.local.set({ [storageKey]: sched });
    if (savedNoteEl) {
      savedNoteEl.hidden = false;
      setTimeout(() => {
        savedNoteEl.hidden = true;
      }, 2000);
    }
  });

  void load();
  return { load, getDue: (sched) => computeDueSlot(new Date(), sched, sched.lastSuccessAt) };
}

export function initAutoSyncSchedules() {
  bindScheduleEditor({
    storageKey: "fleetSchedule",
    enabledId: "schedule-enabled",
    chipsId: "time-chips",
    newTimeId: "new-time-input",
    addBtnId: "add-time-btn",
    warnId: "tick-warning",
    weekdaysId: "weekdays-only",
    nextNoteId: "next-run-note",
    saveBtnId: "save-fleet-schedule-btn",
    savedNoteId: "fleet-saved-note",
    stationSelectId: "fleet-schedule-station",
    showStation: true,
  });

  bindScheduleEditor({
    storageKey: "demandSchedule",
    enabledId: "demand-schedule-enabled",
    chipsId: "demand-time-chips",
    newTimeId: "demand-new-time-input",
    addBtnId: "demand-add-time-btn",
    warnId: "demand-tick-warning",
    weekdaysId: "demand-weekdays-only",
    nextNoteId: "demand-next-run-note",
    saveBtnId: "save-demand-schedule-btn",
    savedNoteId: "demand-saved-note",
  });

  bindScheduleEditor({
    storageKey: "perfDailySchedule",
    enabledId: "perf-daily-schedule-enabled",
    chipsId: "perf-daily-time-chips",
    newTimeId: "perf-daily-new-time-input",
    addBtnId: "perf-daily-add-time-btn",
    warnId: "perf-daily-tick-warning",
    weekdaysId: "perf-daily-weekdays-only",
    nextNoteId: "perf-daily-next-run-note",
    saveBtnId: "save-perf-daily-schedule-btn",
    savedNoteId: "perf-daily-saved-note",
    stationSelectId: "perf-daily-station",
  });
}

export function fillScheduleStationSelects(config) {
  for (const id of ["fleet-schedule-station", "perf-daily-station"]) {
    const el = $(id);
    if (!el) continue;
    el.innerHTML = "";
    const stations = Array.isArray(config?.stations) ? config.stations : [];
    for (const station of stations) {
      const option = document.createElement("option");
      option.value = station.code;
      option.textContent = `${station.name} (${station.code})`;
      el.appendChild(option);
    }
    if (stations.length === 0) {
      const option = document.createElement("option");
      option.value = "WNY2";
      option.textContent = "WNY2";
      el.appendChild(option);
    }
  }
}