/** DriveIQ-style Amazon import names grouped for Settings → Daily Sync. */
export type AmazonImportCatalogEntry = {
  id: string;
  label: string;
  description: string;
  source: "plugin";
};

export type AmazonImportCatalogGroup = {
  id: string;
  title: string;
  items: AmazonImportCatalogEntry[];
};

export const AMAZON_IMPORT_CATALOG: AmazonImportCatalogGroup[] = [
  {
    id: "morning",
    title: "Start of day",
    items: [
      {
        id: "fleet_roster",
        label: "Fleet roster",
        description: "VehiclesData.xlsx — adds, updates, and archives vans from Amazon.",
        source: "plugin",
      },
      {
        id: "demand",
        label: "Demand / route targets",
        description: "Route targets and demand from Amazon performance.",
        source: "plugin",
      },
      {
        id: "daily_performance",
        label: "Daily performance",
        description: "Station daily scorecard pages.",
        source: "plugin",
      },
      {
        id: "dispatch_routes",
        label: "Dispatch routes",
        description: "Today's routes workbook for dispatch and Load Out.",
        source: "plugin",
      },
      {
        id: "dvic_pretrip",
        label: "DVIC pre-trip",
        description: "Inspection times and pre-trip file.",
        source: "plugin",
      },
    ],
  },
  {
    id: "load_out",
    title: "Load Out & end of day",
    items: [
      {
        id: "itineraries",
        label: "End of day / itineraries",
        description: "Itineraries file after routes complete.",
        source: "plugin",
      },
      {
        id: "extra_routes",
        label: "Extra routes",
        description: "Routes added on Amazon after the morning import.",
        source: "plugin",
      },
      {
        id: "dvic_posttrip",
        label: "DVIC post-trip",
        description: "Post-trip inspections per van.",
        source: "plugin",
      },
      {
        id: "meal_breaks",
        label: "Meal breaks + packages",
        description: "Meal compliance and package scan gaps.",
        source: "plugin",
      },
    ],
  },
  {
    id: "feeds",
    title: "Amazon data feeds",
    items: [
      {
        id: "capacity_plan",
        label: "Capacity plan",
        description: "Weekly route targets and schedule routes row.",
        source: "plugin",
      },
      {
        id: "weekly_roster",
        label: "Weekly roster",
        description: "Amazon roster for schedule overlay.",
        source: "plugin",
      },
      {
        id: "daily_safety",
        label: "Daily safety",
        description: "Safety feed history.",
        source: "plugin",
      },
      {
        id: "fleet_payment",
        label: "Fleet payment",
        description: "EFR / fleet payment workbook.",
        source: "plugin",
      },
    ],
  },
  {
    id: "reports",
    title: "Amazon reports (files)",
    items: [
      { id: "report_dvic_file", label: "DVIC pre-trip file", description: "", source: "plugin" },
      { id: "report_escalations", label: "Escalations (infractions)", description: "", source: "plugin" },
      { id: "report_netradyne", label: "Netradyne camera insights", description: "", source: "plugin" },
      { id: "report_lap_belt", label: "No lap belt", description: "", source: "plugin" },
      { id: "report_fleet_execution", label: "Fleet execution", description: "", source: "plugin" },
      { id: "report_fleet_condition", label: "Fleet condition assessment", description: "", source: "plugin" },
      { id: "report_controllable_vans", label: "DSP controllable vans", description: "", source: "plugin" },
      { id: "report_engine_off", label: "Engine off compliance", description: "", source: "plugin" },
    ],
  },
  {
    id: "weekly",
    title: "Weekly",
    items: [
      {
        id: "weekly_performance",
        label: "Weekly performance",
        description: "Official weekly scorecard; replaces predicted standing.",
        source: "plugin",
      },
      {
        id: "invoice_recon",
        label: "Invoice recon files",
        description: "Weekly invoice reconciliation exports.",
        source: "plugin",
      },
      {
        id: "fleet_monthly_invoices",
        label: "Fleet monthly invoices",
        description: "Fleet prepayment and reconciliation CSVs for the prior month.",
        source: "plugin",
      },
    ],
  },
];