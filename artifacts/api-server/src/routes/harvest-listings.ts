import { and, asc, eq, or } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateHarvestListingBody,
  CreateHarvestListingResponse,
  ListHarvestListingsQueryParams,
  ListHarvestListingsResponse,
  UpdateHarvestListingBody,
  UpdateHarvestListingParams,
  UpdateHarvestListingResponse,
} from "@workspace/api-zod";
import { db, farmPlotsTable, harvestListingsTable, usersTable } from "@workspace/db";

const router: IRouter = Router();

function serializeListing(
  row: {
    listing: typeof harvestListingsTable.$inferSelect;
    farmerName: string;
    farmerProvince: string | null;
    farmerDistrict: string | null;
    plotProvince: string | null;
    plotDistrict: string | null;
  },
) {
  return {
    ...row.listing,
    farmerName: row.farmerName,
    province: row.plotProvince ?? row.farmerProvince ?? "Zimbabwe",
    district: row.plotDistrict ?? row.farmerDistrict ?? "",
    createdAt: row.listing.createdAt.toISOString(),
  };
}

async function getListingWithOwner(id: string) {
  const [row] = await db
    .select({
      listing: harvestListingsTable,
      farmerName: usersTable.fullName,
      farmerProvince: usersTable.province,
      farmerDistrict: usersTable.district,
      plotProvince: farmPlotsTable.province,
      plotDistrict: farmPlotsTable.district,
    })
    .from(harvestListingsTable)
    .innerJoin(usersTable, eq(harvestListingsTable.farmerId, usersTable.id))
    .leftJoin(farmPlotsTable, eq(harvestListingsTable.plotId, farmPlotsTable.id))
    .where(eq(harvestListingsTable.id, id))
    .limit(1);
  return row ? serializeListing(row) : null;
}

router.get("/harvest-listings", async (req, res): Promise<void> => {
  const parsed = ListHarvestListingsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const filters = [];
  if (parsed.data.cropType) {
    filters.push(eq(harvestListingsTable.cropType, parsed.data.cropType));
  }
  if (parsed.data.status) filters.push(eq(harvestListingsTable.status, parsed.data.status));
  if (parsed.data.province) {
    filters.push(
      or(
        eq(farmPlotsTable.province, parsed.data.province),
        eq(usersTable.province, parsed.data.province),
      ),
    );
  }

  const rows = await db
    .select({
      listing: harvestListingsTable,
      farmerName: usersTable.fullName,
      farmerProvince: usersTable.province,
      farmerDistrict: usersTable.district,
      plotProvince: farmPlotsTable.province,
      plotDistrict: farmPlotsTable.district,
    })
    .from(harvestListingsTable)
    .innerJoin(usersTable, eq(harvestListingsTable.farmerId, usersTable.id))
    .leftJoin(farmPlotsTable, eq(harvestListingsTable.plotId, farmPlotsTable.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(asc(harvestListingsTable.harvestDate));

  res.json(ListHarvestListingsResponse.parse(rows.map(serializeListing)));
});

router.post("/harvest-listings", async (req, res): Promise<void> => {
  const parsed = CreateHarvestListingBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { farmerId, plotId, currencyCode, ...fields } = parsed.data;
  const [farmer] = await db
    .select({ id: usersTable.id, role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, farmerId))
    .limit(1);
  if (!farmer || farmer.role !== "farmer") {
    res.status(400).json({ error: "Choose a valid farmer profile." });
    return;
  }

  if (plotId) {
    const [plot] = await db
      .select({ id: farmPlotsTable.id })
      .from(farmPlotsTable)
      .where(and(eq(farmPlotsTable.id, plotId), eq(farmPlotsTable.farmerId, farmerId)))
      .limit(1);
    if (!plot) {
      res.status(400).json({ error: "The selected plot does not belong to this farmer." });
      return;
    }
  }

  const [listing] = await db
    .insert(harvestListingsTable)
    .values({
      ...fields,
      farmerId,
      plotId: plotId ?? null,
      harvestDate: fields.harvestDate.toISOString().slice(0, 10),
      currencyCode: currencyCode.toUpperCase(),
    })
    .returning();
  const result = await getListingWithOwner(listing.id);
  res.status(201).json(CreateHarvestListingResponse.parse(result));
});

router.patch("/harvest-listings/:listingId", async (req, res): Promise<void> => {
  const params = UpdateHarvestListingParams.safeParse(req.params);
  const body = UpdateHarvestListingBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.error?.message ?? body.error?.message });
    return;
  }
  if (Object.keys(body.data).length === 0) {
    res.status(400).json({ error: "Provide at least one field to update." });
    return;
  }

  const { harvestDate, currencyCode, ...fields } = body.data;
  const update: Partial<typeof harvestListingsTable.$inferInsert> = {
    ...fields,
    ...(harvestDate ? { harvestDate: harvestDate.toISOString().slice(0, 10) } : {}),
    ...(currencyCode ? { currencyCode: currencyCode.toUpperCase() } : {}),
  };
  const [listing] = await db
    .update(harvestListingsTable)
    .set(update)
    .where(eq(harvestListingsTable.id, params.data.listingId))
    .returning({ id: harvestListingsTable.id });
  if (!listing) {
    res.status(404).json({ error: "Harvest listing not found." });
    return;
  }

  const result = await getListingWithOwner(listing.id);
  res.json(UpdateHarvestListingResponse.parse(result));
});

export default router;
