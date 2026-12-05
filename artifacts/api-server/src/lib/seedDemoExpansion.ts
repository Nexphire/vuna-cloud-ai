import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  db,
  farmPlotsTable,
  harvestListingsTable,
  plotRecordsTable,
  usersTable,
  type InsertPlotRecord,
} from "@workspace/db";

/**
 * Extra synthetic demo data: more farmers, plots across every province, plot statistics,
 * journal entries with bundled sample photos, and a broader set of market listings.
 * Every step is idempotent so it is safe to run on each server start.
 */

const extraFarmers = [
  { fullName: "Farai Chikwanha", email: "farai.chikwanha@vuna.example", organization: "Chikwanha Estates", province: "Mashonaland Central", district: "Bindura" },
  { fullName: "Nyasha Mlambo", email: "nyasha.mlambo@vuna.example", organization: "Chipinge Highlands Growers", province: "Manicaland", district: "Chipinge" },
  { fullName: "Blessing Sibanda", email: "blessing.sibanda@vuna.example", organization: "Sibanda Dryland Farm", province: "Matabeleland South", district: "Gwanda" },
  { fullName: "Tafadzwa Gumbo", email: "tafadzwa.gumbo@vuna.example", organization: "Lowveld Gumbo Holdings", province: "Masvingo", district: "Chiredzi" },
  { fullName: "Chipo Mutasa", email: "chipo.mutasa@vuna.example", organization: "Mutasa Fresh", province: "Mashonaland East", district: "Marondera" },
] as const;

type PlotSeed = {
  farmerEmail: string;
  name: string;
  province: string;
  district: string;
  cropType: string;
  acreage: number;
  latitude: number;
  longitude: number;
  plantedOn: string;
  growthStage: string;
  expectedYieldTonnes: number;
  soilType: string;
  irrigation: string;
};

const extraPlots: PlotSeed[] = [
  { farmerEmail: "farai.chikwanha@vuna.example", name: "Bindura Tobacco Lands", province: "Mashonaland Central", district: "Bindura", cropType: "Tobacco", acreage: 35, latitude: -17.3, longitude: 31.33, plantedOn: "2026-09-20", growthStage: "Rapid growth", expectedYieldTonnes: 38, soilType: "Sandy loam", irrigation: "Centre pivot" },
  { farmerEmail: "farai.chikwanha@vuna.example", name: "Mazowe Citrus Block", province: "Mashonaland Central", district: "Mazowe", cropType: "Citrus", acreage: 20, latitude: -17.5, longitude: 30.97, plantedOn: "2019-11-02", growthStage: "Fruit sizing", expectedYieldTonnes: 160, soilType: "Red clay loam", irrigation: "Micro-sprinkler" },
  { farmerEmail: "nyasha.mlambo@vuna.example", name: "Chipinge Macadamia Orchard", province: "Manicaland", district: "Chipinge", cropType: "Macadamia", acreage: 48, latitude: -20.19, longitude: 32.62, plantedOn: "2018-02-15", growthStage: "Nut set", expectedYieldTonnes: 62, soilType: "Deep red clay", irrigation: "Rain-fed" },
  { farmerEmail: "nyasha.mlambo@vuna.example", name: "Nyanga Seed Potatoes", province: "Manicaland", district: "Nyanga", cropType: "Potatoes", acreage: 14, latitude: -18.22, longitude: 32.74, plantedOn: "2026-10-05", growthStage: "Tuber initiation", expectedYieldTonnes: 170, soilType: "Granitic loam", irrigation: "Overhead sprinkler" },
  { farmerEmail: "blessing.sibanda@vuna.example", name: "Gwanda Sorghum Field", province: "Matabeleland South", district: "Gwanda", cropType: "Sorghum", acreage: 30, latitude: -20.94, longitude: 29.01, plantedOn: "2026-11-18", growthStage: "Emergence", expectedYieldTonnes: 33, soilType: "Sandy", irrigation: "Rain-fed" },
  { farmerEmail: "blessing.sibanda@vuna.example", name: "Lupane Groundnut Plot", province: "Matabeleland North", district: "Lupane", cropType: "Groundnuts", acreage: 9, latitude: -18.93, longitude: 27.8, plantedOn: "2026-11-25", growthStage: "Vegetative", expectedYieldTonnes: 6.5, soilType: "Kalahari sand", irrigation: "Rain-fed" },
  { farmerEmail: "tafadzwa.gumbo@vuna.example", name: "Chiredzi Sugarcane Estate", province: "Masvingo", district: "Chiredzi", cropType: "Sugarcane", acreage: 120, latitude: -21.05, longitude: 31.67, plantedOn: "2026-04-10", growthStage: "Grand growth", expectedYieldTonnes: 4300, soilType: "Heavy clay", irrigation: "Furrow" },
  { farmerEmail: "tafadzwa.gumbo@vuna.example", name: "Kwekwe Cotton Strip", province: "Midlands", district: "Kwekwe", cropType: "Cotton", acreage: 25, latitude: -18.93, longitude: 29.81, plantedOn: "2026-11-12", growthStage: "Squaring", expectedYieldTonnes: 14, soilType: "Sandy clay loam", irrigation: "Rain-fed" },
  { farmerEmail: "chipo.mutasa@vuna.example", name: "Marondera Soybean Field", province: "Mashonaland East", district: "Marondera", cropType: "Soybeans", acreage: 40, latitude: -18.19, longitude: 31.55, plantedOn: "2026-11-20", growthStage: "Vegetative", expectedYieldTonnes: 48, soilType: "Sandy loam", irrigation: "Rain-fed" },
  { farmerEmail: "chipo.mutasa@vuna.example", name: "Goromonzi Onion Beds", province: "Mashonaland East", district: "Goromonzi", cropType: "Onions", acreage: 6, latitude: -17.86, longitude: 31.37, plantedOn: "2026-08-28", growthStage: "Bulking", expectedYieldTonnes: 70, soilType: "Loam", irrigation: "Drip" },
];

/** Statistics for the original three seeded plots. */
const originalPlotStats: Record<string, Omit<PlotSeed, "farmerEmail" | "name" | "province" | "district" | "cropType" | "acreage" | "latitude" | "longitude">> = {
  "Chegutu North Maize": { plantedOn: "2026-11-08", growthStage: "V6 – six leaves", expectedYieldTonnes: 105, soilType: "Red clay loam", irrigation: "Supplementary sprinkler" },
  "Mhangura Maize Block": { plantedOn: "2026-11-15", growthStage: "V4 – four leaves", expectedYieldTonnes: 64, soilType: "Sandy loam", irrigation: "Rain-fed" },
  "Mutare Horticulture": { plantedOn: "2026-09-25", growthStage: "Flowering & fruit set", expectedYieldTonnes: 290, soilType: "Loam", irrigation: "Drip" },
};

const day = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(Date.now() - days * day);

type RecordSeed = Omit<InsertPlotRecord, "plotId" | "authorUserId">;

const photo = (file: string, title: string, note: string, daysAgo: number): RecordSeed => ({ kind: "photo", title, note, imageUrl: `plot-photos/${file}`, recordedAt: ago(daysAgo) });
const dev = (title: string, note: string, daysAgo: number): RecordSeed => ({ kind: "development", title, note, recordedAt: ago(daysAgo) });
const issue = (title: string, note: string, severity: "low" | "moderate" | "high" | "critical", daysAgo: number): RecordSeed => ({ kind: "issue", title, note, severity, recordedAt: ago(daysAgo) });
const measure = (metricLabel: string, values: number[], metricUnit: string, spacingDays: number): RecordSeed[] =>
  values.map((metricValue, i) => ({ kind: "measurement", title: `${metricLabel} reading`, metricLabel, metricValue, metricUnit, recordedAt: ago((values.length - 1 - i) * spacingDays + 1) }));

/** Sample journal entries keyed by crop. */
function recordsForCrop(cropType: string): RecordSeed[] {
  switch (cropType) {
    case "Maize":
      return [
        photo("maize-v8.jpg", "Stand looking even", "Good emergence across the block; rows closing in nicely.", 3),
        photo("maize-armyworm.jpg", "Leaf feeding on edge rows", "Window-pane feeding and frass in whorls on the eastern edge.", 6),
        issue("Fall armyworm scouting", "Found larvae on 8 of 50 plants checked on the eastern edge. Monitoring before deciding on control.", "moderate", 6),
        dev("Top dressing applied", "Applied ammonium nitrate at 150 kg/ha after good rains.", 9),
        dev("Planting completed", "Planted SC 719 at 37,000 seeds/ha with basal compound D.", 24),
        ...measure("Plant height", [18, 31, 46, 62], "cm", 6),
        ...measure("Soil moisture", [24, 31, 27, 33], "%", 6),
      ];
    case "Tomatoes":
      return [
        photo("tomato-flowering.jpg", "First trusses setting", "Second truss flowering, first fruit at marble size.", 2),
        photo("tomato-leaf-spot.jpg", "Spots on lower leaves", "Brown ringed spots on older leaves after humid nights.", 5),
        issue("Possible early blight", "Lower leaves affected in two beds. Removed worst leaves; extension officer visit booked.", "moderate", 5),
        photo("field-irrigation.jpg", "Drip lines replaced", "New drip tape on beds 3–6.", 12),
        dev("Staking and pruning done", "All plants staked and side shoots removed.", 18),
        ...measure("Fruit count per plant", [0, 4, 9, 14], "", 7),
        ...measure("Soil moisture", [35, 30, 33, 36], "%", 7),
      ];
    case "Tobacco":
      return [
        photo("tobacco-field.jpg", "Even canopy", "Leaves expanding well after the last rains.", 4),
        dev("Second fertiliser split", "Applied ammonium nitrate side dressing.", 10),
        issue("Aphids on a few plants", "Small colonies on 3% of plants near the windbreak.", "low", 7),
        ...measure("Leaf count", [8, 12, 15, 18], "leaves", 7),
      ];
    case "Citrus":
      return [
        photo("citrus-orchard.jpg", "Fruit sizing well", "Navel oranges at about 45 mm.", 3),
        issue("False codling moth traps", "Trap counts rising; 6 moths per trap this week.", "moderate", 4),
        dev("Fertigation round", "Applied potassium nitrate through the micro-sprinklers.", 11),
        ...measure("Fruit diameter", [32, 38, 42, 46], "mm", 7),
      ];
    case "Macadamia":
      return [
        photo("macadamia-trees.jpg", "Healthy nut set", "Good clusters on most trees in rows 1–20.", 5),
        issue("Stink bug damage check", "Sampled 100 nuts, 4 showed stink bug marks.", "low", 8),
        dev("Orchard floor mowed", "Mowed inter-rows and cleared drainage lines.", 14),
        ...measure("Nuts per raceme", [9, 11, 12], "nuts", 10),
      ];
    case "Potatoes":
      return [
        photo("potato-rows.jpg", "Ridges closed", "Canopy now covering the ridges.", 2),
        issue("Late blight risk", "Cool, wet forecast. Preventive programme brought forward.", "high", 3),
        dev("Hilling completed", "Second hilling done on all beds.", 9),
        ...measure("Tuber count per plant", [3, 6, 8], "tubers", 7),
      ];
    case "Sorghum":
      return [
        photo("sorghum-heads.jpg", "Last season's heads", "Reference photo of the variety at maturity.", 20),
        dev("Planting finished", "Planted Macia at 8 kg/ha after 30 mm of rain.", 15),
        issue("Patchy emergence", "Gaps on the sandy ridge; gap filling planned.", "low", 7),
        ...measure("Soil moisture", [14, 19, 16], "%", 5),
      ];
    case "Groundnuts":
      return [
        photo("groundnut-plants.jpg", "Plants established", "Uniform stand, first flowers showing.", 3),
        dev("Weeding done", "First hand weeding completed.", 6),
        ...measure("Plant height", [6, 10, 14], "cm", 5),
      ];
    case "Sugarcane":
      return [
        photo("sugarcane-field.jpg", "Grand growth", "Cane at about 2.4 m on block A.", 4),
        dev("Irrigation cycle", "Furrow irrigation round completed on blocks A–D.", 6),
        issue("Eldana borer sampling", "Low damage on 2% of stalks sampled.", "low", 9),
        ...measure("Stalk height", [180, 205, 228, 241], "cm", 10),
      ];
    case "Soybeans":
      return [
        photo("soybean-pods.jpg", "Reference: pod fill", "Last season's pod fill on this variety.", 30),
        dev("Inoculated seed planted", "Planted with rhizobium inoculant at 85 kg/ha.", 13),
        issue("Rust watch", "Neighbouring farm reported soybean rust; scouting weekly.", "moderate", 4),
        ...measure("Plant height", [5, 9, 14], "cm", 4),
      ];
    default:
      return [
        photo("field-irrigation.jpg", "Field set up", "Beds prepared and irrigation checked.", 6),
        dev("Crop established", "Transplanting / planting completed.", 14),
        ...measure("Soil moisture", [28, 32, 30], "%", 5),
      ];
  }
}

const extraListings: Array<{ farmerEmail: string; plotName?: string; cropType: string; estimatedTonnage: number; harvestDate: string; askingPricePerTonne: number; status?: "open" | "reserved" }> = [
  { farmerEmail: "farai.chikwanha@vuna.example", plotName: "Mazowe Citrus Block", cropType: "Citrus", estimatedTonnage: 60, harvestDate: "2027-04-15", askingPricePerTonne: 410 },
  { farmerEmail: "farai.chikwanha@vuna.example", cropType: "Wheat", estimatedTonnage: 45, harvestDate: "2027-10-20", askingPricePerTonne: 430 },
  { farmerEmail: "farai.chikwanha@vuna.example", cropType: "Barley", estimatedTonnage: 22, harvestDate: "2027-10-05", askingPricePerTonne: 395, status: "reserved" },
  { farmerEmail: "nyasha.mlambo@vuna.example", plotName: "Chipinge Macadamia Orchard", cropType: "Macadamia", estimatedTonnage: 30, harvestDate: "2027-03-20", askingPricePerTonne: 2600 },
  { farmerEmail: "nyasha.mlambo@vuna.example", cropType: "Avocados", estimatedTonnage: 18, harvestDate: "2027-03-01", askingPricePerTonne: 1250 },
  { farmerEmail: "nyasha.mlambo@vuna.example", cropType: "Coffee", estimatedTonnage: 4.5, harvestDate: "2027-06-10", askingPricePerTonne: 3800 },
  { farmerEmail: "nyasha.mlambo@vuna.example", cropType: "Tea", estimatedTonnage: 55, harvestDate: "2027-01-25", askingPricePerTonne: 310 },
  { farmerEmail: "nyasha.mlambo@vuna.example", plotName: "Nyanga Seed Potatoes", cropType: "Potatoes", estimatedTonnage: 80, harvestDate: "2027-02-05", askingPricePerTonne: 450 },
  { farmerEmail: "nyasha.mlambo@vuna.example", cropType: "Bananas", estimatedTonnage: 25, harvestDate: "2027-01-12", askingPricePerTonne: 440 },
  { farmerEmail: "blessing.sibanda@vuna.example", plotName: "Gwanda Sorghum Field", cropType: "Sorghum", estimatedTonnage: 28, harvestDate: "2027-04-28", askingPricePerTonne: 290 },
  { farmerEmail: "blessing.sibanda@vuna.example", cropType: "Pearl millet", estimatedTonnage: 12, harvestDate: "2027-04-10", askingPricePerTonne: 305 },
  { farmerEmail: "blessing.sibanda@vuna.example", plotName: "Lupane Groundnut Plot", cropType: "Groundnuts", estimatedTonnage: 5, harvestDate: "2027-04-02", askingPricePerTonne: 920 },
  { farmerEmail: "blessing.sibanda@vuna.example", cropType: "Cowpeas", estimatedTonnage: 3.5, harvestDate: "2027-03-18", askingPricePerTonne: 880 },
  { farmerEmail: "tafadzwa.gumbo@vuna.example", plotName: "Chiredzi Sugarcane Estate", cropType: "Sugarcane", estimatedTonnage: 3900, harvestDate: "2027-05-15", askingPricePerTonne: 46 },
  { farmerEmail: "tafadzwa.gumbo@vuna.example", plotName: "Kwekwe Cotton Strip", cropType: "Cotton", estimatedTonnage: 12, harvestDate: "2027-05-05", askingPricePerTonne: 480 },
  { farmerEmail: "tafadzwa.gumbo@vuna.example", cropType: "Sunflower", estimatedTonnage: 15, harvestDate: "2027-04-22", askingPricePerTonne: 470, status: "reserved" },
  { farmerEmail: "tafadzwa.gumbo@vuna.example", cropType: "Paprika", estimatedTonnage: 6, harvestDate: "2027-05-30", askingPricePerTonne: 2200 },
  { farmerEmail: "chipo.mutasa@vuna.example", plotName: "Marondera Soybean Field", cropType: "Soybeans", estimatedTonnage: 42, harvestDate: "2027-04-20", askingPricePerTonne: 560 },
  { farmerEmail: "chipo.mutasa@vuna.example", plotName: "Goromonzi Onion Beds", cropType: "Onions", estimatedTonnage: 55, harvestDate: "2027-01-30", askingPricePerTonne: 520 },
  { farmerEmail: "chipo.mutasa@vuna.example", cropType: "Blueberries", estimatedTonnage: 7, harvestDate: "2027-09-15", askingPricePerTonne: 5400 },
  { farmerEmail: "chipo.mutasa@vuna.example", cropType: "Cabbage", estimatedTonnage: 30, harvestDate: "2026-12-28", askingPricePerTonne: 230 },
  { farmerEmail: "chipo.mutasa@vuna.example", cropType: "Sugar beans", estimatedTonnage: 9, harvestDate: "2027-03-10", askingPricePerTonne: 1100 },
  { farmerEmail: "chipo.mutasa@vuna.example", cropType: "Butternut", estimatedTonnage: 20, harvestDate: "2027-02-14", askingPricePerTonne: 350 },
  { farmerEmail: "rudo.nyathi@vuna.example", cropType: "Peppers", estimatedTonnage: 4, harvestDate: "2027-01-20", askingPricePerTonne: 900 },
  { farmerEmail: "rudo.nyathi@vuna.example", cropType: "Sweet potatoes", estimatedTonnage: 14, harvestDate: "2027-03-25", askingPricePerTonne: 380 },
  { farmerEmail: "tariro.moyo@vuna.example", cropType: "Soybeans", estimatedTonnage: 20, harvestDate: "2027-04-12", askingPricePerTonne: 555 },
  { farmerEmail: "tariro.moyo@vuna.example", cropType: "Wheat", estimatedTonnage: 35, harvestDate: "2027-10-28", askingPricePerTonne: 425 },
];

export async function seedDemoExpansion(): Promise<void> {
  await db
    .insert(usersTable)
    .values(extraFarmers.map((farmer) => ({ ...farmer, role: "farmer" as const, phone: null })))
    .onConflictDoNothing();
  const users = await db.select({ id: usersTable.id, email: usersTable.email }).from(usersTable);
  const userIdByEmail = new Map(users.map((user) => [user.email, user.id]));

  const plotValues = extraPlots.flatMap(({ farmerEmail, ...plot }) => {
    const farmerId = userIdByEmail.get(farmerEmail);
    return farmerId ? [{ ...plot, farmerId }] : [];
  });
  if (plotValues.length) await db.insert(farmPlotsTable).values(plotValues).onConflictDoNothing();

  for (const [name, stats] of Object.entries(originalPlotStats)) {
    await db
      .update(farmPlotsTable)
      .set(stats)
      .where(and(eq(farmPlotsTable.name, name), isNull(farmPlotsTable.growthStage)));
  }

  const seededNames = [...extraPlots.map((plot) => plot.name), ...Object.keys(originalPlotStats)];
  const plots = await db
    .select({ id: farmPlotsTable.id, name: farmPlotsTable.name, cropType: farmPlotsTable.cropType, farmerId: farmPlotsTable.farmerId })
    .from(farmPlotsTable)
    .where(inArray(farmPlotsTable.name, seededNames));

  const plotsWithRecords = new Set(
    (await db.selectDistinct({ plotId: plotRecordsTable.plotId }).from(plotRecordsTable)).map((row) => row.plotId),
  );
  const recordValues = plots
    .filter((plot) => !plotsWithRecords.has(plot.id))
    .flatMap((plot) => recordsForCrop(plot.cropType).map((record) => ({ ...record, plotId: plot.id, authorUserId: plot.farmerId })));
  if (recordValues.length) await db.insert(plotRecordsTable).values(recordValues);

  const [marker] = await db
    .select({ id: harvestListingsTable.id })
    .from(harvestListingsTable)
    .where(eq(harvestListingsTable.cropType, "Macadamia"))
    .limit(1);
  if (!marker) {
    const plotIdByName = new Map(plots.map((plot) => [plot.name, plot.id]));
    const listingValues = extraListings.flatMap(({ farmerEmail, plotName, status, ...listing }) => {
      const farmerId = userIdByEmail.get(farmerEmail);
      return farmerId
        ? [{ ...listing, farmerId, plotId: plotName ? (plotIdByName.get(plotName) ?? null) : null, currencyCode: "USD", status: status ?? ("open" as const) }]
        : [];
    });
    if (listingValues.length) await db.insert(harvestListingsTable).values(listingValues);
  }
}
