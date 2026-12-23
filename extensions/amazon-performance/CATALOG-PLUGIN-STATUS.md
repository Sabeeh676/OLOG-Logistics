# Daily Sync catalog → plugin status

Maps **Settings → Daily Sync** ids (`src/lib/ops-settings/amazon-import-catalog.ts`) to what the Chrome plugin does in **v1.14.0**.

| Catalog id | Label | Plugin status | How it runs |
|------------|-------|---------------|-------------|
| `fleet_roster` | Fleet roster | **Done** | `VehiclesData.xlsx` → OLOG vans; first in full sync when enabled |
| `demand` | Demand / route targets | **Done** | Tab: scheduling planning → `OLOG_CAPTURE_DEMAND` |
| `daily_performance` | Daily performance | **Done** | Tab: performance → `OLOG_CAPTURE_DAILY` (multi-station) |
| `dispatch_routes` | Dispatch routes | **Done** | Tab: today routes workbook export |
| `dvic_pretrip` | DVIC pre-trip | **Done** | Tab + DVIC file download; inspection times |
| `itineraries` | End of day / itineraries | **Done** | Tab: itineraries workbook export |
| `dvic_posttrip` | DVIC post-trip | **Done** | Per-van inspections (`publishDvicByVan`) |
| `meal_breaks` | Meal breaks + packages | **Done** | Package scan gaps + meal compliance page |
| `capacity_plan` | Capacity plan | **Done (API)** | Service worker GET route-plan API → `POST /amazon-imports/feeds` *(also planning page scrape when enabled)* |
| `weekly_roster` | Weekly roster | **Done (API)** | Service worker GET rosters API → feeds endpoint |
| `daily_safety` | Daily safety | **Done (API)** | Service worker GET perf `getData` safety dataset → feeds endpoint |
| `fleet_payment` | Fleet payment | **Done (API)** | Service worker AFS + LMR weeks → feeds endpoint *(van list scrape also when enabled)* |
| `report_dvic_file` | DVIC pre-trip file | **Done** | Part of DVIC / reports pass |
| `report_escalations` | Escalations | **Partial** | Supplementary reports pass when Amazon lists them |
| `report_netradyne` | Netradyne | **Partial** | Same |
| `report_lap_belt` | No lap belt | **Partial** | Same |
| `report_fleet_execution` | Fleet execution | **Done (QS)** | QuickSight harvest when optional QS permission granted |
| `report_fleet_condition` | Fleet condition | **Done (QS)** | Same |
| `report_controllable_vans` | Controllable vans | **Done (QS)** | Same |
| `report_engine_off` | Engine off | **Done (QS)** | Same |
| `weekly_performance` | Weekly performance | **Done** | Performance page + POD / CSV / scorecard PDF |
| `invoice_recon` | Invoice recon files | **Done** | Harmony WST zip + Capacity xlsx + revenue/FANTASTIC PDFs (`invoice-recon-runner.js`) |
| `fleet_monthly_invoices` | Fleet monthly invoices | **Done** | Flex Payments prepayment + reconciliation CSVs for prior month |

## Still missing vs DriveIQ

| Area | Status |
|------|--------|
| Harmony invoice recon (WST zip, capacity xlsx, invoice bundle) | **Done (v1.12+)** — WST zip downloadable from Routes |
| Fleet invoice CSVs (monthly) | **Done (v1.13)** |
| QuickSight row harvest (QS dashboards) | **Done (v1.13)** — `inject-quicksight.js` + `content-quicksight.js`; grant QS host in popup |
| Extra routes (wait summaries → export) | **Done (v1.14)** — compares Amazon route list to OLOG, re-imports when new codes appear |
| DVIC van photos | **Missing** |
| Wave-timed DVIC (+30 min) / EOD / extra route times | **Done (v1.14)** — `jobSchedules` + Waves from OLOG; 15-min plugin tick |
| App-orchestrated Daily Sync (poll jobs from OLOG cloud) | **Missing** — laptop schedules + OLOG config (same model as DriveIQ importer) |
| OLOG UI consumers for structured **feeds** JSON | **Done (core)** — `feeds` saves EFR to Vans; capacity API merges into Scheduling/Routes; station card + run log; **My Schedule → Amazon roster overlay** |

## Notes

- **Feeds** need DSP code + Amazon company id in OLOG Company settings (same as daily performance).
- **Fleet payment** feed resolves `serviceAreaId` from Amazon’s station list when OLOG does not store one.
- Reload the extension after upgrading; full **Sync now** runs API feeds after page targets when any feed job is enabled.