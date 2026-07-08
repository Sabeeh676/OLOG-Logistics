export type CatalogSeedItem = {
  category: string;
  name: string;
};

export const DEFAULT_MAINTENANCE_CATALOG: CatalogSeedItem[] = [
  { category: "Engine Fluids and Filters", name: "Engine oil and oil filter replacement" },
  { category: "Engine Fluids and Filters", name: "Engine oil replacement" },
  { category: "Engine Fluids and Filters", name: "Engine oil filter replacement" },
  { category: "Engine Fluids and Filters", name: "Engine air filter replacement" },
  { category: "Engine Fluids and Filters", name: "Cabin air filter replacement" },
  { category: "Engine Fluids and Filters", name: "Diesel fuel filter replacement" },
  { category: "Engine Fluids and Filters", name: "Gasoline fuel filter replacement" },
  { category: "Engine Fluids and Filters", name: "Engine coolant flush and replacement" },
  { category: "Engine Fluids and Filters", name: "Diesel Exhaust Fluid (DEF) top off" },
  { category: "Drivetrain and Transmission", name: "Transmission fluid flush" },
  { category: "Drivetrain and Transmission", name: "Transmission fluid filter replacement" },
  { category: "Drivetrain and Transmission", name: "Rear differential fluid replacement" },
  { category: "Drivetrain and Transmission", name: "Front differential fluid replacement (AWD models)" },
  { category: "Drivetrain and Transmission", name: "Transfer case fluid replacement (AWD models)" },
  { category: "Drivetrain and Transmission", name: "CV axle boot inspection" },
  { category: "Drivetrain and Transmission", name: "Drive shaft universal joints (U-joints) lubrication" },
  { category: "Drivetrain and Transmission", name: "Serpentine drive belt replacement" },
  { category: "Braking System", name: "Brake fluid flush and replacement" },
  { category: "Braking System", name: "Front brake pad replacement" },
  { category: "Braking System", name: "Rear brake pad replacement" },
  { category: "Braking System", name: "Front brake rotor replacement" },
  { category: "Braking System", name: "Rear brake rotor replacement" },
  { category: "Braking System", name: "Parking brake adjustment and inspection" },
  { category: "Steering and Suspension", name: "Wheel alignment check" },
  { category: "Steering and Suspension", name: "Tire rotation" },
  { category: "Steering and Suspension", name: "Tire pressure (PSI) balancing" },
  { category: "Steering and Suspension", name: "Front shock/strut replacement" },
  { category: "Steering and Suspension", name: "Rear shock/strut/leaf spring inspection" },
  { category: "Steering and Suspension", name: "Tie rod end replacement" },
  { category: "Steering and Suspension", name: "Ball joint replacement" },
  {
    category: "Steering and Suspension",
    name: "Power steering fluid top off/flush (hydraulic steering models)",
  },
  { category: "Ignition and Electrical", name: "Spark plug replacement (gasoline only)" },
  { category: "Ignition and Electrical", name: "Ignition coil pack replacement" },
  { category: "Ignition and Electrical", name: "12V primary starting battery replacement" },
  { category: "Ignition and Electrical", name: "Auxiliary secondary battery check" },
  { category: "Ignition and Electrical", name: "Alternator voltage output test" },
  { category: "Ignition and Electrical", name: "Windshield wiper blade replacement" },
  { category: "Exhaust and Emissions", name: "Diesel Particulate Filter (DPF) regeneration check" },
  { category: "Exhaust and Emissions", name: "EGR valve cleaning" },
  { category: "Exhaust and Emissions", name: "Oxygen (O2) sensor inspection" },
  {
    category: "Box/Cube Specific Components",
    name: "Rear cargo door hinge and latch lubrication",
  },
  {
    category: "Box/Cube Specific Components",
    name: "Roll-up door pull strap and track inspection",
  },
  {
    category: "Box/Cube Specific Components",
    name: "Box body clearance light (LED) replacement",
  },
  {
    category: "Box/Cube Specific Components",
    name: "Backup camera and rear sonar sensor cleaning",
  },
];

export const MAINTENANCE_CATALOG_CATEGORIES = [
  "Engine Fluids and Filters",
  "Drivetrain and Transmission",
  "Braking System",
  "Steering and Suspension",
  "Ignition and Electrical",
  "Exhaust and Emissions",
  "Box/Cube Specific Components",
] as const;
