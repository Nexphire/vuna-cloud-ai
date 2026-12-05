import { and, desc, eq } from "drizzle-orm";
import OpenAI from "openai";
import { Router, type IRouter } from "express";
import {
  AnalyzePestImageBody,
  AnalyzePestImageResponse,
  AskCropAssistantBody,
  AskCropAssistantResponse,
  CreatePestAlertBody,
  CreatePestAlertResponse,
  GetPestAlertParams,
  GetPestAlertResponse,
  ListPestAlertsQueryParams,
  ListPestAlertsResponse,
} from "@workspace/api-zod";
import { db, farmPlotsTable, pestAlertsTable, usersTable } from "@workspace/db";

const router: IRouter = Router();

/** Shona mode: free-text fields come back in Shona; JSON keys and severity values stay in English. */
function languageInstruction(language?: "en" | "sn"): string {
  return language === "sn"
    ? " Write all free text (likelyIssue, guidance, disclaimer, and replies) in chiShona as spoken in Zimbabwe, using simple everyday words. Keep JSON keys and the severity value in English. Crop and product names may stay in English where no common Shona word exists."
    : "";
}
/** Simple in-memory hourly limiter that protects shared AI credits. */
function createHourlyLimiter(perIp: number, total: number) {
  const timesByIp = new Map<string, number[]>();
  let allTimes: number[] = [];
  return (ip: string, now: number): boolean => {
    const oneHourAgo = now - 60 * 60 * 1000;
    allTimes = allTimes.filter((time) => time > oneHourAgo);
    for (const [key, times] of timesByIp) {
      const recentTimes = times.filter((time) => time > oneHourAgo);
      if (recentTimes.length === 0) timesByIp.delete(key);
      else timesByIp.set(key, recentTimes);
    }
    const ipTimes = timesByIp.get(ip) ?? [];
    if (allTimes.length >= total || ipTimes.length >= perIp) return false;
    allTimes.push(now);
    ipTimes.push(now);
    timesByIp.set(ip, ipTimes);
    return true;
  };
}

const consumeAnalysisAllowance = createHourlyLimiter(3, 12);
const consumeAssistantAllowance = createHourlyLimiter(20, 80);

function isImageSignatureValid(image: Buffer, mimeType: string): boolean {
  return (
    (mimeType === "image/jpeg" && image[0] === 0xff && image[1] === 0xd8) ||
    (mimeType === "image/png" &&
      image.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) ||
    (mimeType === "image/webp" &&
      image.toString("ascii", 0, 4) === "RIFF" &&
      image.toString("ascii", 8, 12) === "WEBP")
  );
}

function getOpenAIClient(): OpenAI | null {
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  const baseURL = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  return apiKey && baseURL ? new OpenAI({ apiKey, baseURL }) : null;
}

function serializeAlert(alert: typeof pestAlertsTable.$inferSelect) {
  return {
    ...alert,
    observedAt: alert.observedAt.toISOString(),
    createdAt: alert.createdAt.toISOString(),
  };
}

router.get("/pest-alerts", async (req, res): Promise<void> => {
  const parsed = ListPestAlertsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const filters = [];
  if (parsed.data.province) filters.push(eq(pestAlertsTable.province, parsed.data.province));
  if (parsed.data.cropType) filters.push(eq(pestAlertsTable.cropType, parsed.data.cropType));
  if (parsed.data.severity) filters.push(eq(pestAlertsTable.severity, parsed.data.severity));

  const alerts = await db
    .select()
    .from(pestAlertsTable)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(pestAlertsTable.observedAt));

  res.json(ListPestAlertsResponse.parse(alerts.map(serializeAlert)));
});

router.post("/pest-alerts", async (req, res): Promise<void> => {
  const parsed = CreatePestAlertBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { plotId, reporterUserId, observedAt, ...fields } = parsed.data;
  if (plotId) {
    const [plot] = await db.select().from(farmPlotsTable).where(eq(farmPlotsTable.id, plotId)).limit(1);
    if (!plot || (reporterUserId && plot.farmerId !== reporterUserId)) {
      res.status(400).json({ error: "The selected plot does not match this reporter." });
      return;
    }
  }
  if (reporterUserId) {
    const [reporter] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, reporterUserId))
      .limit(1);
    if (!reporter) {
      res.status(400).json({ error: "Choose a valid profile." });
      return;
    }
  }

  const [alert] = await db
    .insert(pestAlertsTable)
    .values({
      ...fields,
      plotId: plotId ?? null,
      reporterUserId: reporterUserId ?? null,
      observedAt: new Date(observedAt),
    })
    .returning();
  res.status(201).json(CreatePestAlertResponse.parse(serializeAlert(alert)));
});

router.post("/pest-alerts/analyze", async (req, res): Promise<void> => {
  const parsed = AnalyzePestImageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { imageBase64, mimeType, language } = parsed.data;
  const cleanedBase64 = imageBase64.replace(/^data:image\/(?:jpeg|png|webp);base64,/, "");
  const image = Buffer.from(cleanedBase64, "base64");
  if (image.byteLength === 0 || image.byteLength > 5 * 1024 * 1024) {
    res.status(413).json({ error: "Choose a valid crop image smaller than 5 MB." });
    return;
  }

  if (!isImageSignatureValid(image, mimeType)) {
    res.status(400).json({ error: "The image content does not match its file type." });
    return;
  }
  if (!consumeAnalysisAllowance(req.ip ?? "unknown", Date.now())) {
    res.status(429).json({ error: "Image analysis is limited to protect shared credits. Try again later." });
    return;
  }

  const openai = getOpenAIClient();
  if (!openai) {
    res.status(503).json({ error: "AI image analysis is not configured." });
    return;
  }

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-mini",
      max_completion_tokens: 8192,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You provide cautious crop-image triage for farmers in Zimbabwe. This is not a definitive diagnosis. If the photo is unclear or does not show a crop, say so and use low severity. Never invent certainty. Return one JSON object with likelyIssue, severity (low, moderate, high, critical), confidence (0 to 1), guidance, and disclaimer. Keep guidance practical and advise field confirmation before treatment." +
            languageInstruction(language),
        },
        {
          role: "user",
          content: [
            { type: "text", text: "Assess visible signs of pests or disease in this crop photo." },
            {
              type: "image_url",
              image_url: { url: `data:${mimeType};base64,${cleanedBase64}`, detail: "low" },
            },
          ],
        },
      ],
    });

    const resultText = response.choices[0]?.message.content;
    if (typeof resultText !== "string") {
      req.log.warn("AI image analysis returned no text");
      res.status(502).json({ error: "The image assessment could not be read. Please try again." });
      return;
    }

    const assessment = JSON.parse(resultText) as unknown;
    res.json(AnalyzePestImageResponse.parse(assessment));
  } catch (error) {
    req.log.error({ err: error }, "AI image analysis failed");
    res.status(502).json({ error: "Image analysis is temporarily unavailable. Please try again later." });
  }
});

router.get("/pest-alerts/:alertId", async (req, res): Promise<void> => {
  const params = GetPestAlertParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [alert] = await db
    .select()
    .from(pestAlertsTable)
    .where(eq(pestAlertsTable.id, params.data.alertId))
    .limit(1);
  if (!alert) {
    res.status(404).json({ error: "Alert not found." });
    return;
  }

  const [reporter] = alert.reporterUserId
    ? await db
        .select({ fullName: usersTable.fullName, organization: usersTable.organization })
        .from(usersTable)
        .where(eq(usersTable.id, alert.reporterUserId))
        .limit(1)
    : [];
  const [plot] = alert.plotId
    ? await db.select().from(farmPlotsTable).where(eq(farmPlotsTable.id, alert.plotId)).limit(1)
    : [];

  res.json(
    GetPestAlertResponse.parse({
      ...serializeAlert(alert),
      reporterName: reporter?.fullName ?? null,
      reporterOrganization: reporter?.organization ?? null,
      plot: plot
        ? {
            ...plot,
            createdAt: plot.createdAt.toISOString(),
            ndviObservedAt: plot.ndviObservedAt?.toISOString() ?? null,
          }
        : null,
    }),
  );
});

router.post("/pest-alerts/assistant", async (req, res): Promise<void> => {
  const parsed = AskCropAssistantBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { messages, context, imageBase64, mimeType, language } = parsed.data;
  if (messages[messages.length - 1]?.role !== "user") {
    res.status(400).json({ error: "The last message must be a question." });
    return;
  }

  let imagePart: OpenAI.Chat.Completions.ChatCompletionContentPartImage | null = null;
  if (imageBase64 && mimeType) {
    const cleanedBase64 = imageBase64.replace(/^data:image\/(?:jpeg|png|webp);base64,/, "");
    const image = Buffer.from(cleanedBase64, "base64");
    if (image.byteLength === 0 || image.byteLength > 5 * 1024 * 1024 || !isImageSignatureValid(image, mimeType)) {
      res.status(400).json({ error: "The attached image is not a valid crop photo under 5 MB." });
      return;
    }
    imagePart = { type: "image_url", image_url: { url: `data:${mimeType};base64,${cleanedBase64}`, detail: "low" } };
  }

  if (!consumeAssistantAllowance(req.ip ?? "unknown", Date.now())) {
    res.status(429).json({ error: "The assistant is limited to protect shared credits. Try again later." });
    return;
  }

  const openai = getOpenAIClient();
  if (!openai) {
    res.status(503).json({ error: "The AI assistant is not configured." });
    return;
  }

  const contextLines = [
    `Crop: ${context.cropType}`,
    context.province ? `Province: ${context.province}` : null,
    context.likelyIssue ? `Assessed issue: ${context.likelyIssue}` : null,
    context.severity ? `Severity: ${context.severity}` : null,
    context.confidence != null ? `Assessment confidence: ${Math.round(context.confidence * 100)}%` : null,
    context.guidance ? `Earlier guidance: ${context.guidance}` : null,
  ].filter(Boolean).join("\n");

  try {
    const firstUserIndex = messages.findIndex((message) => message.role === "user");
    const history: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = messages.map((message, index) => {
      if (message.role === "assistant") return { role: "assistant", content: message.content };
      if (index === firstUserIndex && imagePart) {
        return { role: "user", content: [{ type: "text", text: message.content }, imagePart] };
      }
      return { role: "user", content: message.content };
    });

    const response = await openai.chat.completions.create({
      model: "gpt-5-mini",
      max_completion_tokens: 8192,
      messages: [
        {
          role: "system",
          content:
            "You are VunaCloud's crop health assistant for smallholder and commercial farmers in Zimbabwe. Answer follow-up questions about a crop pest or disease assessment. Be practical, concise (under 180 words unless asked for more), and use plain language. Prefer integrated pest management, field scouting steps, and locally relevant advice. When mentioning chemical control, tell the farmer to use products registered in Zimbabwe, follow the label, and consult an AGRITEX extension officer. Never claim certainty; the earlier assessment is AI-assisted, not a confirmed diagnosis. Decline questions unrelated to farming politely." +
            languageInstruction(language) +
            "\n\nAssessment context:\n" +
            contextLines,
        },
        ...history,
      ],
    });

    const reply = response.choices[0]?.message.content;
    if (typeof reply !== "string" || reply.trim() === "") {
      req.log.warn("Crop assistant returned no text");
      res.status(502).json({ error: "The assistant could not answer. Please try again." });
      return;
    }
    res.json(AskCropAssistantResponse.parse({ reply: reply.trim() }));
  } catch (error) {
    req.log.error({ err: error }, "Crop assistant failed");
    res.status(502).json({ error: "The assistant is temporarily unavailable. Please try again later." });
  }
});

export default router;
