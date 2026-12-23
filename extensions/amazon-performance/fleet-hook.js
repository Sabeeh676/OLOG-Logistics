(function () {
  if (window.__OLOG_FLEET_HOOKED__) return;
  window.__OLOG_FLEET_HOOKED__ = true;

  let armed = false;
  let posted = false;
  let vehicles = [];
  let routeSummaries = null;
  let routeDetails = null;
  let routeDetailsId = "";
  let itinerarySummaries = null;
  const originalCreate = URL.createObjectURL;
  const originalFetch = window.fetch;
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  function rememberVehicles(json) {
    const list = json && json.data && json.data.vehicles;
    if (!Array.isArray(list) || list.length === 0) return;
    const next = [];
    for (const vehicle of list) {
      if (!vehicle || typeof vehicle.vin !== "string" || !vehicle.vin.trim()) continue;
      const station =
        vehicle.serviceStation && typeof vehicle.serviceStation.stationCode === "string"
          ? vehicle.serviceStation.stationCode
          : null;
      const fleetType =
        typeof vehicle.vehicleType === "string"
          ? vehicle.vehicleType
          : typeof vehicle.type === "string"
            ? vehicle.type
            : typeof vehicle.fleetType === "string"
              ? vehicle.fleetType
              : null;
      next.push({
        vin: vehicle.vin.trim().toUpperCase(),
        fleetType,
        stationCode: station,
      });
    }
    if (next.length) vehicles = next;
  }

  function rememberRoutes(url, json) {
    const href = String(url || "");
    if (/\/api\/route-summaries(?:[?#]|$)/.test(href) && json && Array.isArray(json.rmsRouteSummaries)) {
      routeSummaries = json;
      return;
    }
    if (/\/api\/summaries(?:[?#]|$)/.test(href) && json && Array.isArray(json.itinerarySummaries)) {
      itinerarySummaries = json;
      return;
    }
    const details = href.match(/\/api\/route-details\/([^/?#]+)/);
    if (details && json && json.rmsRouteDetails) {
      routeDetails = json;
      routeDetailsId = decodeURIComponent(details[1]);
    }
  }

  function readJson(text, url) {
    try {
      const json = JSON.parse(text);
      rememberVehicles(json);
      rememberRoutes(url, json);
    } catch {
      /* not a captured Amazon list */
    }
  }

  function fileNameFromResponse(response, url) {
    const cd = response.headers.get("content-disposition") || "";
    const nameMatch = cd.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i);
    if (nameMatch?.[1]) return decodeURIComponent(nameMatch[1].trim());
    const tail = decodeURIComponent(String(url || "").split("/").pop() || "").split("?")[0];
    return tail || "performance.csv";
  }

  function responseLooksLikeExport(response, url) {
    const cd = response.headers.get("content-disposition") || "";
    const ct = response.headers.get("content-type") || "";
    const href = String(url || "");
    return (
      /attachment/i.test(cd) ||
      /text\/csv|spreadsheet|pdf|octet-stream/i.test(ct) ||
      /\.(csv|xlsx|pdf)(\?|$)/i.test(href) ||
      /\.(csv|xlsx|pdf)(\?|$)/i.test(fileNameFromResponse(response, href))
    );
  }

  window.fetch = function (input) {
    const pending = originalFetch.apply(this, arguments);
    const url = typeof input === "string" ? input : input && input.url;
    pending
      .then((response) => {
        if (armed && !posted && response.ok && responseLooksLikeExport(response, url || response.url)) {
          response
            .clone()
            .arrayBuffer()
            .then((buffer) => postBytes(new Uint8Array(buffer), fileNameFromResponse(response, url || response.url)))
            .catch(() => null);
        }
        response
          .clone()
          .text()
          .then((text) => readJson(text, url || response.url))
          .catch(() => null);
      })
      .catch(() => null);
    return pending;
  };

  XMLHttpRequest.prototype.open = function (method, url) {
    this.__ologUrl = url;
    return originalOpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function () {
    this.addEventListener("load", function () {
      if (typeof this.responseText === "string") readJson(this.responseText, this.__ologUrl || this.responseURL);
    });
    return originalSend.apply(this, arguments);
  };

  function postBytes(bytes, name) {
    if (posted || !bytes || bytes.length < 4) return;
    const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
    const pdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
    const sample = String.fromCharCode.apply(null, Array.from(bytes.slice(0, 180)));
    const csv = /\.csv$/i.test(name || "") || (!zip && !pdf && sample.includes(",") && /[A-Za-z]/.test(sample));
    if (!zip && !csv && !pdf) return;
    posted = true;
    armed = false;
    window.postMessage(
      {
        source: "OLOG_FLEET",
        ok: true,
        fileName: name || (zip ? "VehiclesData.xlsx" : pdf ? "performance.pdf" : "performance.csv"),
        bytes: Array.from(bytes),
      },
      window.location.origin
    );
  }

  function readBlob(blob, name) {
    if (!armed || posted || !blob) return;
    blob.arrayBuffer().then((buffer) => postBytes(new Uint8Array(buffer), name)).catch(() => null);
  }

  URL.createObjectURL = function (blob) {
    const url = originalCreate.call(URL, blob);
    try {
      readBlob(blob, blob && blob.name);
    } catch {
      /* keep the real download */
    }
    return url;
  };

  document.addEventListener(
    "click",
    function (event) {
      if (!armed || posted) return;
      const anchor = event.target && event.target.closest ? event.target.closest("a") : null;
      const href = anchor && (anchor.href || "");
      if (!href) return;
      const downloadName = anchor.getAttribute("download") || "";
      if (href.indexOf("blob:") === 0) {
        fetch(href)
          .then((response) => response.blob())
          .then((blob) => readBlob(blob, downloadName))
          .catch(() => null);
        return;
      }
      if (
        /^https?:/i.test(href) &&
        (/\.(csv|xlsx|pdf)(\?|$)/i.test(href) || /\.(csv|xlsx|pdf)$/i.test(downloadName))
      ) {
        originalFetch
          .call(window, href, { credentials: "include", redirect: "follow" })
          .then((response) => response.arrayBuffer())
          .then((buffer) =>
            postBytes(
              new Uint8Array(buffer),
              downloadName || decodeURIComponent(href.split("/").pop() || "performance.csv")
            )
          )
          .catch(() => null);
      }
    },
    true
  );

  window.addEventListener("message", function (event) {
    if (event.source !== window || !event.data) return;
    if (event.data.source === "OLOG_FLEET_ARM") {
      armed = true;
      posted = false;
      return;
    }
    if (event.data.source === "OLOG_FLEET_VANS_QUERY") {
      window.postMessage({ source: "OLOG_FLEET_VANS", vans: vehicles }, window.location.origin);
    }
    if (event.data.source === "OLOG_ROUTE_SUMMARIES_QUERY") {
      window.postMessage({ source: "OLOG_ROUTE_SUMMARIES", body: routeSummaries }, window.location.origin);
    }
    if (event.data.source === "OLOG_ITINERARY_SUMMARIES_QUERY") {
      window.postMessage({ source: "OLOG_ITINERARY_SUMMARIES", body: itinerarySummaries }, window.location.origin);
    }
    if (event.data.source === "OLOG_ROUTE_DETAILS_QUERY") {
      window.postMessage(
        {
          source: "OLOG_ROUTE_DETAILS",
          routeId: routeDetailsId,
          body: routeDetails,
        },
        window.location.origin
      );
    }
  });
})();
