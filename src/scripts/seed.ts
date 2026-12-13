import { DateTime } from "luxon";
import { env } from "../config/env.js";
import { connectDb, disconnectDb } from "../db/connection.js";
import { Reminder, toRecurrence } from "../models/Reminder.js";
import { Notification } from "../models/Notification.js";
import { Counter } from "../models/Counter.js";
import { createReminder, listActiveReminders } from "../services/reminder.service.js";
import { formatAmount, formatDateTime } from "../utils/format.js";

// Crea recordatorios de ejemplo; con --reset borra antes los datos del bot
async function seed(): Promise<void> {
  await connectDb(env.MONGODB_URI, env.MONGODB_DB);

  if (process.argv.includes("--reset")) {
    await Promise.all([Reminder.deleteMany({}), Notification.deleteMany({}), Counter.deleteMany({})]);
    console.info("[seed] datos borrados");
  }

  // Aviso de prueba unos 3 minutos en el futuro, redondeado al minuto porque la hora es HH:mm
  const soon = DateTime.now().setZone(env.TZ_NAME).plus({ minutes: 3 }).startOf("minute");

  await createReminder({
    title: "Prueba de aviso",
    recurrence: { type: "once", date: soon.toISODate()!, time: soon.toFormat("HH:mm") },
  });

  await createReminder({
    title: "Netflix",
    amount: 299,
    advanceDays: 2,
    recurrence: { type: "monthly", dayOfMonth: 5, time: "10:00" },
  });

  await createReminder({
    title: "Sacar la basura",
    recurrence: { type: "weekly", dayOfWeek: 2, time: "20:00" },
  });

  const reminders = await listActiveReminders();
  console.info(`[seed] ${reminders.length} recordatorios activos:`);
  for (const r of reminders) {
    const amount = r.amount != null ? ` ${formatAmount(r.amount, r.currency ?? "MXN")}` : "";
    console.info(
      `  #${r.code} ${r.title}${amount} [${toRecurrence(r).type}] ` +
        `vence ${formatDateTime(r.currentDueAt, env.TZ_NAME)}, ` +
        `proximo aviso (${r.stage}) ${formatDateTime(r.nextNotifyAt, env.TZ_NAME)}`,
    );
  }
}

seed()
  .catch((err) => {
    console.error("[seed] error", err);
    process.exitCode = 1;
  })
  .finally(() => disconnectDb());
