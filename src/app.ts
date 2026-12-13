import express, { type Express } from "express";
import { healthRouter } from "./routes/health.routes.js";

// Construye la app de Express sin levantar el servidor, para poder probarla aislada
export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(healthRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: "not_found" });
  });

  return app;
}
