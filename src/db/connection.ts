import mongoose from "mongoose";

// Abre la conexion unica que comparten todos los modelos de Mongoose
export async function connectDb(uri: string, dbName: string): Promise<void> {
  mongoose.connection.on("disconnected", () => console.warn("[db] desconectado"));
  mongoose.connection.on("reconnected", () => console.info("[db] reconectado"));
  mongoose.connection.on("error", (err) => console.error("[db] error", err));

  // dbName fuerza la base aunque la URI no la incluya o traiga otra
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10_000 });
  console.info(`[db] conectado a "${dbName}"`);
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}

// readyState 1 significa conectado
export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
