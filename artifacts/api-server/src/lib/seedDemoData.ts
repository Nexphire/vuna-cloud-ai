import { db } from "@workspace/db";
import { seedDemoExpansion } from "./seedDemoExpansion";
import {
  farmPlotsTable,
  harvestListingsTable,
  pestAlertsTable,
  usersTable,
} from "@workspace/db";

const demoUsers = [
  {
    role: "farmer" as const,
    fullName: "Tariro Moyo",
    email: "tariro.moyo@vuna.example",
    phone: null,
    organization: "Moyo Family Farm",
    province: "Mashonaland West",
    district: "Chegutu",
  },
  {
    role: "farmer" as const,
    fullName: "Rudo Nyathi",
    email: "rudo.nyathi@vuna.example",
    phone: null,
    organization: "Nyathi Fresh Produce",
    province: "Manicaland",
    district: "Mutare",
  },
  {
    role: "buyer" as const,
    fullName: "Tendai Ndlovu",
    email: "tendai.ndlovu@bulawayo-bulk.example",
    phone: null,
    organization: "Bulawayo Grain Traders",
    province: "Bulawayo",
    district: "Bulawayo",
  },
  {
    role: "buyer" as const,
    fullName: "Kudzai Moyo",
    email: "kudzai.moyo@matopos-produce.example",
    phone: null,
    organization: "Matopos Produce Buyers",
    province: "Bulawayo",
    district: "Bulawayo",
  },
];

export async function seedDemoData(): Promise<void> {
  await db.insert(usersTable).values(demoUsers).onConflictDoNothing();
  const users = await db.select().from(usersTable);
  const farmerOne = users.find((user) => user.email === "tariro.moyo@vuna.example");
  const farmerTwo = users.find((user) => user.email === "rudo.nyathi@vuna.example");

  if (!farmerOne || !farmerTwo) {
    throw new Error("Unable to seed the VunaCloud demo farmer profiles");
  }

  await db
    .insert(farmPlotsTable)
    .values([
      {
        farmerId: farmerOne.id,
        name: "Chegutu North Maize",
        province: "Mashonaland West",
        district: "Chegutu",
        cropType: "Maize",
        acreage: 42,
        latitude: -18.13,
        longitude: 30.14,
        ndviScore: null,
        ndviObservedAt: null,
      },
      {
        farmerId: farmerOne.id,
        name: "Mhangura Maize Block",
        province: "Mashonaland West",
        district: "Mhangura",
        cropType: "Maize",
        acreage: 28,
        latitude: -16.89,
        longitude: 30.15,
        ndviScore: null,
        ndviObservedAt: null,
      },
      {
        farmerId: farmerTwo.id,
        name: "Mutare Horticulture",
        province: "Manicaland",
        district: "Mutare",
        cropType: "Tomatoes",
        acreage: 11.5,
        latitude: -18.97,
        longitude: 32.67,
        ndviScore: null,
        ndviObservedAt: null,
      },
    ])
    .onConflictDoNothing();

  const plots = await db.select().from(farmPlotsTable);
  const chegutuPlot = plots.find((plot) => plot.name === "Chegutu North Maize");
  const mutarePlot = plots.find((plot) => plot.name === "Mutare Horticulture");

  if (!chegutuPlot || !mutarePlot) {
    throw new Error("Unable to seed the VunaCloud demo farm plots");
  }

  const [existingAlerts] = await db.select({ id: pestAlertsTable.id }).from(pestAlertsTable).limit(1);
  if (!existingAlerts) {
    await db.insert(pestAlertsTable).values([
      {
        plotId: chegutuPlot.id,
        reporterUserId: farmerOne.id,
        province: "Mashonaland West",
        cropType: "Maize",
        severity: "high",
        diagnosis: "Demo report: possible fall armyworm pressure; confirm in the field.",
        observedAt: new Date(Date.now() - 18 * 60 * 60 * 1000),
      },
      {
        plotId: mutarePlot.id,
        reporterUserId: farmerTwo.id,
        province: "Manicaland",
        cropType: "Tomatoes",
        severity: "moderate",
        diagnosis: "Demo report: leaf damage observed; field identification is still needed.",
        observedAt: new Date(Date.now() - 40 * 60 * 60 * 1000),
      },
    ]);
  }

  const [existingListings] = await db
    .select({ id: harvestListingsTable.id })
    .from(harvestListingsTable)
    .limit(1);

  if (!existingListings) {
    await db.insert(harvestListingsTable).values([
      {
        farmerId: farmerOne.id,
        plotId: chegutuPlot.id,
        cropType: "Maize",
        estimatedTonnage: 18.5,
        harvestDate: "2027-01-18",
        askingPricePerTonne: 315,
        currencyCode: "USD",
        status: "open",
      },
      {
        farmerId: farmerTwo.id,
        plotId: mutarePlot.id,
        cropType: "Tomatoes",
        estimatedTonnage: 6.2,
        harvestDate: "2027-01-09",
        askingPricePerTonne: 480,
        currencyCode: "USD",
        status: "open",
      },
      {
        farmerId: farmerTwo.id,
        plotId: mutarePlot.id,
        cropType: "Leafy greens",
        estimatedTonnage: 2.4,
        harvestDate: "2026-12-22",
        askingPricePerTonne: 620,
        currencyCode: "USD",
        status: "reserved",
      },
    ]);
  }

  await seedDemoExpansion();
}
