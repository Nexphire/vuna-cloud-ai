import { Router, type IRouter } from "express";
import { asc } from "drizzle-orm";
import { ListUsersResponse } from "@workspace/api-zod";
import { db, usersTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/users", async (req, res): Promise<void> => {
  const users = await db.select().from(usersTable).orderBy(asc(usersTable.fullName));
  res.json(ListUsersResponse.parse(users));
});

export default router;
