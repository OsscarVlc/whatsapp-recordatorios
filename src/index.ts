import type { Server } from "node:http";
import { env } from "./config/env.js";
import { connectDb, disconnectDb } from "./db/connection.js";
import { createApp } from "./app.js";

let server: Server | undefined;

// Orden de arranque: env (ya validado al importar) -> Mongo -> HTTP
async function main(): Promise<void> {
  await connectDb(env.MONGODB_URI, env.MONGODB_DB);

  const app = createApp();
  server = app.listen(env.PORT, () => {
    console.info(`[http] escuchando en puerto ${env.PORT} (${env.NODE_ENV}, TZ ${env.TZ_NAME})`);
  });
}

// Cierra HTTP y Mongo antes de salir para no cortar operaciones a medias
async function shutdown(signal: string): Promise<void> {
  console.info(`[app] ${signal} recibido, cerrando`);
  if (server) {
    await new Promise<void>((resolve) => server!.close(() => resolve()));
  }
  await disconnectDb();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

main().catch((err) => {
  console.error("[app] error fatal al arrancar", err);
  process.exit(1);
});
