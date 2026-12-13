import { env } from "../config/env.js";
import { planInitial, validateRecurrence, type Recurrence } from "../domain/recurrence.js";
import { Reminder, type ReminderDoc } from "../models/Reminder.js";
import { nextSequence } from "../models/Counter.js";

export interface CreateReminderInput {
  title: string;
  recurrence: Recurrence;
  amount?: number;
  advanceDays?: number;
}

export class ReminderInputError extends Error {}

// Valida la entrada, calcula el primer aviso y guarda el recordatorio
export async function createReminder(input: CreateReminderInput, now = new Date()): Promise<ReminderDoc> {
  const title = input.title.trim();
  if (!title) throw new ReminderInputError("El titulo no puede estar vacio");
  if (input.amount !== undefined && (!Number.isFinite(input.amount) || input.amount < 0)) {
    throw new ReminderInputError("El monto debe ser un numero positivo");
  }

  try {
    validateRecurrence(input.recurrence);
  } catch (err) {
    throw new ReminderInputError((err as Error).message);
  }

  const advanceDays = input.advanceDays ?? 0;
  const plan = planInitial(input.recurrence, now, { advanceDays, zone: env.TZ_NAME });
  if (!plan) throw new ReminderInputError("Esa fecha ya paso");

  // El codigo se pide hasta el final para no gastar numeros en entradas invalidas
  const code = await nextSequence("reminder");

  return Reminder.create({
    code,
    title,
    amount: input.amount,
    recurrence: input.recurrence,
    advanceDays,
    currentDueAt: plan.dueAt,
    stage: plan.stage,
    nextNotifyAt: plan.notifyAt,
  });
}

// Recordatorios activos ordenados por el proximo aviso
export async function listActiveReminders(): Promise<ReminderDoc[]> {
  return Reminder.find({ active: true }).sort({ nextNotifyAt: 1 });
}
