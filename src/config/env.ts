import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, "Debe empezar con mongodb:// o mongodb+srv://"),
  MONGODB_DB: z.string().min(1).default("recordatorios"),
  TZ_NAME: z.string().min(1).default("America/Mexico_City"),
});

export type Env = z.infer<typeof envSchema>;

// Valida process.env una sola vez al arrancar y termina el proceso si falta algo
function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error("Variables de entorno invalidas:\n" + z.prettifyError(result.error));
    process.exit(1);
  }
  return result.data;
}

export const env = loadEnv();
