import { tableFromArrays } from "apache-arrow";

// Hourly smart-meter readings for a portfolio of office buildings (fictional, but shaped like
// real ones: occupancy schedule, heating/cooling load from outdoor temperature, standby base load).
const SITES = [
  ["Harbor Point", 18_400],
  ["Maple Court", 6_200],
  ["Riverside Plaza", 24_800],
  ["Northgate House", 9_700],
  ["Elm Street 12", 3_100],
  ["Station Square", 15_600],
  ["Kingsway Tower", 21_300],
  ["Old Mill", 4_800],
  ["Lakeview Offices", 11_200],
  ["Bridge House", 7_400],
  ["Canal Works", 5_600],
  ["Westfield Park", 13_900],
  ["Granary Lofts", 3_900],
  ["Parkside", 8_800],
  ["Market Hall", 10_500],
  ["Quayside One", 19_700],
  ["Foundry Yard", 6_900],
  ["Hilltop Campus", 23_100],
  ["Orchard House", 4_300],
  ["Central Exchange", 16_800],
] as const;

// A few buildings leave plant running overnight: the thing the example hunts for.
const LEAKY = new Set(["Old Mill", "Kingsway Tower", "Granary Lofts"]);
const DAYS = 208; // 20 sites × 208 days × 24 hours ≈ 100k rows
const ROWS = SITES.length * DAYS * 24;

/** Seeded, so every reload shows the same numbers. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function build() {
  const next = random(42);
  const site: string[] = Array.from({ length: ROWS });
  const area = new Float64Array(ROWS);
  const day = new Int32Array(ROWS);
  const weekday = new Int32Array(ROWS);
  const hour = new Int32Array(ROWS);
  const outdoor = new Float64Array(ROWS);
  const kwh = new Float64Array(ROWS);

  // One weather series shared by all sites: seasonal swing plus a daily cycle.
  const weather = Float64Array.from({ length: DAYS * 24 }, (_, i) => {
    const d = i / 24;
    const h = i % 24;
    return (
      11 -
      9 * Math.cos(((d + 10) / 365) * 2 * Math.PI) -
      4 * Math.cos(((h - 3) / 24) * 2 * Math.PI) +
      (next() - 0.5) * 3
    );
  });

  let row = 0;
  for (const [name, m2] of SITES) {
    const leaky = LEAKY.has(name);
    for (let d = 0; d < DAYS; d++) {
      const wd = d % 7; // 0 = Monday
      for (let h = 0; h < 24; h++, row++) {
        const t = weather[d * 24 + h]!;
        const occupied = wd < 5 && h >= 8 && h < 18;
        const standby = leaky ? 0.006 : 0.0018; // kWh per m² per hour
        const people = occupied ? 0.011 : 0;
        const hvacRunning = occupied || leaky;
        const hvac = hvacRunning ? Math.abs(t - 20) * 0.00045 : 0;

        site[row] = name;
        area[row] = m2;
        day[row] = d + 1;
        weekday[row] = wd;
        hour[row] = h;
        outdoor[row] = Math.round(t * 10) / 10;
        kwh[row] = Math.round(m2 * (standby + people + hvac) * (0.9 + next() * 0.2) * 10) / 10;
      }
    }
  }

  return tableFromArrays({ site, area_m2: area, day, weekday, hour, outdoor_c: outdoor, kwh });
}

const CITIES = ["Leeds", "Bristol", "Manchester", "Glasgow"];

/** One row per building: the readings' `site` column points here. */
function buildBuildings() {
  const next = random(7);
  return tableFromArrays({
    site: SITES.map(([name]) => name),
    city: SITES.map((_, i) => CITIES[i % CITIES.length]!),
    area_m2: Float64Array.from(SITES, ([, m2]) => m2),
    year_built: Int32Array.from(SITES, () => 1890 + Math.floor(next() * 130)),
    floors: Int32Array.from(SITES, ([, m2]) => Math.max(1, Math.round(m2 / 1500 + next() * 3))),
  });
}

/** The built-in tables, importable as `import { readings, buildings } from "playground"`. */
export const SAMPLES = [
  {
    name: "readings",
    table: build(),
    about: `Hourly smart-meter readings from ${SITES.length} office buildings over ${DAYS} days. day: 1 = 1 January; weekday: 0 = Monday … 6 = Sunday; hour: 0–23; outdoor_c: °C; kwh: electricity used in that hour.`,
  },
  {
    name: "buildings",
    table: buildBuildings(),
    about: "One row per office building in `readings`, keyed by site.",
  },
];
