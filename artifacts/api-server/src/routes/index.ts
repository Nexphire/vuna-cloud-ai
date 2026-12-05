import { Router, type IRouter } from "express";
import healthRouter from "./health";
import usersRouter from "./users";
import dashboardRouter from "./dashboard";
import farmPlotsRouter from "./farm-plots";
import pestAlertsRouter from "./pest-alerts";
import harvestListingsRouter from "./harvest-listings";
import environmentRouter from "./environment";
import plotRecordsRouter from "./plot-records";
import forecastRouter from "./forecast";

const router: IRouter = Router();

router.use(healthRouter);
router.use(usersRouter);
router.use(dashboardRouter);
router.use(farmPlotsRouter);
router.use(pestAlertsRouter);
router.use(harvestListingsRouter);
router.use(environmentRouter);
router.use(plotRecordsRouter);
router.use(forecastRouter);

export default router;
