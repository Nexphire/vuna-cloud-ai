import { Router, type IRouter } from "express";
import { GetWeatherForecastQueryParams, GetWeatherForecastResponse } from "@workspace/api-zod";
import { getDailyForecast } from "../lib/forecast";

const router: IRouter = Router();

router.get("/forecast", async (req, res): Promise<void> => {
  const parsed = GetWeatherForecastQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  try {
    const forecast = await getDailyForecast(parsed.data.latitude, parsed.data.longitude);
    const body = GetWeatherForecastResponse.parse({
      ...forecast,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      source: "MET Norway Locationforecast",
    });
    // Keep calendar dates as plain YYYY-MM-DD (zod coerces them to Date objects).
    res.json({ ...body, days: body.days.map((day, index) => ({ ...day, date: forecast.days[index].date })) });
  } catch (error) {
    req.log.warn({ err: error }, "Forecast lookup failed");
    res.status(502).json({ error: "The weather forecast is temporarily unavailable." });
  }
});

export default router;
