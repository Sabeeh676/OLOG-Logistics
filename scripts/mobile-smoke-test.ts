/**
 * Phase 2 mobile API smoke test — run with: npx tsx scripts/mobile-smoke-test.ts
 */
const API = process.env.API_URL ?? "http://localhost:3000";
const EMAIL = process.env.SMOKE_EMAIL ?? "driver@olog-demo.com";
const PASSWORD = process.env.SMOKE_PASSWORD ?? "Olog@2026!";

type ApiOk<T> = { success: true; data: T };
type ApiErr = { error: string };

async function request<T>(
  path: string,
  opts: {
    method?: string;
    token?: string;
    tenantId?: string;
    body?: unknown;
  } = {}
): Promise<{ status: number; data: T | ApiErr }> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.tenantId) headers["x-tenant-id"] = opts.tenantId;

  const res = await fetch(`${API}${path}`, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  const json = (await res.json()) as ApiOk<T> | ApiErr;
  if ("success" in json && json.success) {
    return { status: res.status, data: json.data };
  }
  return { status: res.status, data: json as ApiErr };
}

function pass(label: string, detail?: string) {
  console.log(`  ✓ ${label}${detail ? ` — ${detail}` : ""}`);
}

function fail(label: string, detail: string) {
  console.log(`  ✗ ${label} — ${detail}`);
  process.exitCode = 1;
}

async function main() {
  console.log(`\nOLOG Phase 2 smoke test → ${API}\n`);

  const health = await fetch(`${API}/api/v1/health`);
  if (!health.ok) {
    fail("Health", `HTTP ${health.status}`);
    return;
  }
  pass("Health", "200 OK");

  const login = await request<{
    token: string;
    tenantId: string | null;
    user: { name: string; role: string };
  }>("/api/v1/auth/login", {
    method: "POST",
    body: { email: EMAIL, password: PASSWORD },
  });

  if ((login.status !== 200 && login.status !== 201) || !("token" in (login.data as object))) {
    fail("Login", JSON.stringify(login.data));
    return;
  }
  const { token, tenantId, user } = login.data as {
    token: string;
    tenantId: string | null;
    user: { name: string; role: string };
  };
  if (!tenantId) {
    fail("Login", "missing tenantId");
    return;
  }
  pass("Login", `${user.name} (${user.role})`);

  const auth = { token, tenantId };

  const endpoints: Array<{ name: string; path: string; method?: string }> = [
    { name: "Mobile home", path: "/api/v1/mobile/home" },
    { name: "My shifts", path: "/api/v1/shifts/my-shifts" },
    { name: "Open shifts", path: "/api/v1/shift-marketplace/open-shifts" },
    { name: "Announcements", path: "/api/v1/communications/announcements" },
    { name: "Conversations", path: "/api/v1/communications/conversations" },
    { name: "Chat contacts", path: "/api/v1/communications/contacts" },
    { name: "My activity", path: "/api/v1/timesheets/my-activity" },
    { name: "Leave balances", path: "/api/v1/leave/balances" },
    { name: "My inspections", path: "/api/v1/vehicle-inspections?mine=true" },
    { name: "Vehicles", path: "/api/v1/vehicles" },
    { name: "Notifications feed", path: "/api/v1/notifications" },
  ];

  for (const ep of endpoints) {
    const res = await request(ep.path, { ...auth, method: ep.method });
    if (res.status >= 200 && res.status < 300) {
      const preview =
        Array.isArray(res.data)
          ? `${res.data.length} items`
          : typeof res.data === "object" && res.data !== null
            ? Object.keys(res.data as object).slice(0, 4).join(", ")
            : String(res.data);
      pass(ep.name, preview);
    } else {
      fail(ep.name, `HTTP ${res.status} ${JSON.stringify(res.data)}`);
    }
  }

  const home = await request<{
    hoursToday: number;
    unreadCount: number;
    openShiftCount: number;
    nextShift: { id: string } | null;
    attendance: { status: string };
  }>("/api/v1/mobile/home", auth);

  if (home.status === 200 && "attendance" in (home.data as object)) {
    const h = home.data as {
      hoursToday: number;
      unreadCount: number;
      openShiftCount: number;
      attendance: { status: string };
    };
    pass(
      "Home summary fields",
      `status=${h.attendance.status}, hours=${h.hoursToday}, unread=${h.unreadCount}, open=${h.openShiftCount}`
    );
  }

  const pushToken = "ExponentPushToken[smoke-test-token-phase2]";
  const reg = await request<{ registered: boolean }>(
    "/api/v1/mobile/push-tokens",
    {
      method: "POST",
      ...auth,
      body: { token: pushToken, platform: "android" },
    }
  );
  if (reg.status === 200) pass("Push token register");
  else fail("Push token register", JSON.stringify(reg.data));

  const unreg = await request<{ removed: boolean }>(
    "/api/v1/mobile/push-tokens",
    {
      method: "DELETE",
      ...auth,
      body: { token: pushToken },
    }
  );
  if (unreg.status === 200) pass("Push token unregister");
  else fail("Push token unregister", JSON.stringify(unreg.data));

  const contacts = await request<
    Array<{ userId: string | null; name: string; conversationId: string | null }>
  >("/api/v1/communications/contacts", auth);

  if (contacts.status === 200 && Array.isArray(contacts.data)) {
    const target = (contacts.data as Array<{ userId: string | null; name: string; canMessage?: boolean }>).find(
      (c) => c.userId && c.canMessage !== false
    );
    if (target?.userId) {
      const convo = await request<{ id: string }>(
        "/api/v1/communications/conversations",
        {
          method: "POST",
          ...auth,
          body: { targetUserId: target.userId },
        }
      );
      if (convo.status === 200 || convo.status === 201) {
        const convoId = (convo.data as { id: string }).id;
        pass("Open direct chat", `with ${target.name}`);

        const msg = await request<{ id: string; content: string }>(
          "/api/v1/communications/messages",
          {
            method: "POST",
            ...auth,
            body: {
              conversationId: convoId,
              content: `[smoke-test] Phase 2 ping ${new Date().toISOString()}`,
            },
          }
        );
        if (msg.status === 200 || msg.status === 201) {
          pass("Send chat message", (msg.data as { content: string }).content.slice(0, 40));
        } else {
          fail("Send chat message", JSON.stringify(msg.data));
        }
      } else {
        fail("Open direct chat", JSON.stringify(convo.data));
      }
    } else {
      pass("Open direct chat", "skipped — no contacts in seed");
    }
  }

  const vehicles = await request<Array<{ id: string; unitNumber: string }>>(
    "/api/v1/vehicles",
    auth
  );
  if (
    vehicles.status === 200 &&
    Array.isArray(vehicles.data) &&
    vehicles.data.length > 0
  ) {
    const vehicle = vehicles.data[0];
    const insp = await request<{ id: string; status: string }>(
      "/api/v1/vehicle-inspections",
      {
        method: "POST",
        ...auth,
        body: {
          vehicleId: vehicle.id,
          inspectionType: "PRE_TRIP",
          tiresOk: true,
          brakesOk: true,
          lightsOk: true,
          fluidsOk: true,
          defectNotes: "[smoke-test] Phase 2 DVIR",
        },
      }
    );
    if (insp.status === 200 || insp.status === 201) {
      pass(
        "Submit inspection",
        `unit ${vehicle.unitNumber} → ${(insp.data as { status: string }).status}`
      );
    } else {
      fail("Submit inspection", JSON.stringify(insp.data));
    }
  } else {
    pass("Submit inspection", "skipped — no vehicles in seed");
  }

  const openShifts = await request<Array<{ id: string; myClaimStatus: string | null }>>(
    "/api/v1/shift-marketplace/open-shifts",
    auth
  );
  if (openShifts.status === 200 && Array.isArray(openShifts.data)) {
    const available = openShifts.data.find((s) => !s.myClaimStatus);
    if (available) {
      const claim = await request("/api/v1/shift-marketplace/open-shifts", {
        method: "POST",
        ...auth,
        body: { shiftId: available.id },
      });
      if (claim.status === 200 || claim.status === 201) {
        pass("Claim open shift", available.id.slice(0, 8));
      } else if (claim.status === 409) {
        pass("Claim open shift", "already claimed (409 expected on re-run)");
      } else {
        fail("Claim open shift", JSON.stringify(claim.data));
      }
    } else {
      pass("Claim open shift", `skipped — ${openShifts.data.length} open, none claimable`);
    }
  }

  console.log(
    process.exitCode ? "\nSmoke test finished with failures.\n" : "\nAll smoke checks passed.\n"
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
