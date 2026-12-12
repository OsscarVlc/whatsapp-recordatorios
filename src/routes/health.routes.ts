import { Router } from "express";
import { isDbConnected } from "../db/connection.js";

export const healthRouter = Router();

// Responde 503 si Mongo no esta conectado, util para monitores externos
healthRouter.get("/health", (_req, res) => {
  const db = isDbConnected();
  res.status(db ? 200 : 503).json({
    status: db ? "ok" : "degraded",
    db,
    uptimeSeconds: Math.round(process.uptime()),
  });
});
