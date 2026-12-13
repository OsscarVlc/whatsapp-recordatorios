import { DateTime } from "luxon";

// Todo este modulo es puro: no toca Mongo ni el reloj, recibe "now" y la zona como parametros

export type Recurrence =
  | { type: "once"; date: string; time: string }
  | { type: "monthly"; dayOfMonth: number; time: string }
  | { type: "weekly"; dayOfWeek: number; time: string };

export type Stage = "advance" | "due" | "followup";

export interface ScheduleState {
  dueAt: Date;
  stage: Stage;
  notifyAt: Date;
}

export interface ScheduleRules {
  advanceDays: number;
  hasAmount: boolean;
  followupHours: number;
  zone: string;
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Convierte "HH:mm" en horas y minutos, lanza error si el formato no es valido
export function parseTime(time: string): { hour: number; minute: number } {
  const match = TIME_RE.exec(time);
  if (!match) throw new Error(`Hora invalida: "${time}", se espera HH:mm`);
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

// Revisa que la recurrencia tenga los campos correctos para su tipo
export function validateRecurrence(rec: Recurrence): void {
  parseTime(rec.time);
  switch (rec.type) {
    case "once":
      if (!DATE_RE.test(rec.date) || !DateTime.fromISO(rec.date).isValid) {
        throw new Error(`Fecha invalida: "${rec.date}", se espera YYYY-MM-DD`);
      }
      break;
    case "monthly":
      if (!Number.isInteger(rec.dayOfMonth) || rec.dayOfMonth < 1 || rec.dayOfMonth > 31) {
        throw new Error("dayOfMonth debe estar entre 1 y 31");
      }
      break;
    case "weekly":
      if (!Number.isInteger(rec.dayOfWeek) || rec.dayOfWeek < 1 || rec.dayOfWeek > 7) {
        throw new Error("dayOfWeek debe estar entre 1 (lunes) y 7 (domingo)");
      }
      break;
  }
}

// Primera ocurrencia estrictamente posterior a "after", o null si ya no hay (once en el pasado)
export function nextDueAt(rec: Recurrence, after: Date, zone: string): Date | null {
  const { hour, minute } = parseTime(rec.time);
  const base = DateTime.fromJSDate(after, { zone });

  switch (rec.type) {
    case "once": {
      const at = DateTime.fromISO(rec.date, { zone }).set({ hour, minute, second: 0, millisecond: 0 });
      return at > base ? at.toJSDate() : null;
    }

    case "weekly": {
      // Luxon usa weekday ISO: 1 lunes ... 7 domingo
      let at = base.startOf("day").set({ hour, minute });
      at = at.plus({ days: (rec.dayOfWeek - at.weekday + 7) % 7 });
      if (at <= base) at = at.plus({ weeks: 1 });
      return at.toJSDate();
    }

    case "monthly": {
      // Siempre se parte del dayOfMonth original y se recorta al ultimo dia del mes,
      // asi el 31 cae en 28/29 de febrero pero vuelve al 31 en marzo
      for (let i = 0; i < 3; i++) {
        const month = base.startOf("month").plus({ months: i });
        const day = Math.min(rec.dayOfMonth, month.daysInMonth!);
        const at = month.set({ day, hour, minute });
        if (at > base) return at.toJSDate();
      }
      throw new Error("No se encontro la siguiente fecha mensual");
    }
  }
}

// Fecha del aviso anticipado: N dias antes a la misma hora local
function advanceNotifyAt(dueAt: Date, advanceDays: number, zone: string): Date {
  return DateTime.fromJSDate(dueAt, { zone }).minus({ days: advanceDays }).toJSDate();
}

// Arma el estado de la siguiente ocurrencia posterior a "after"
// Si el aviso anticipado ya quedo en el pasado se salta directo a la etapa due
export function planNextOccurrence(
  rec: Recurrence,
  after: Date,
  now: Date,
  rules: Pick<ScheduleRules, "advanceDays" | "zone">,
): ScheduleState | null {
  const dueAt = nextDueAt(rec, after, rules.zone);
  if (!dueAt) return null;

  if (rules.advanceDays > 0) {
    const advanceAt = advanceNotifyAt(dueAt, rules.advanceDays, rules.zone);
    if (advanceAt > now) return { dueAt, stage: "advance", notifyAt: advanceAt };
  }
  return { dueAt, stage: "due", notifyAt: dueAt };
}

// Estado inicial al crear un recordatorio
export function planInitial(
  rec: Recurrence,
  now: Date,
  rules: Pick<ScheduleRules, "advanceDays" | "zone">,
): ScheduleState | null {
  return planNextOccurrence(rec, now, now, rules);
}

// Etapa que realmente toca enviar: si el proceso estuvo apagado y la fecha de pago
// ya paso, no tiene sentido mandar primero el aviso anticipado
export function effectiveStage(state: ScheduleState, now: Date): Stage {
  if (state.stage === "advance" && state.dueAt <= now) return "due";
  return state.stage;
}

// Cierra la ocurrencia actual y planea la siguiente, partiendo de lo que sea mas tarde
// entre la fecha de la ocurrencia y ahora, para no mandar una rafaga de avisos atrasados
export function completeOccurrence(
  rec: Recurrence,
  state: ScheduleState,
  now: Date,
  rules: Pick<ScheduleRules, "advanceDays" | "zone">,
): ScheduleState | null {
  const after = state.dueAt > now ? state.dueAt : now;
  return planNextOccurrence(rec, after, now, rules);
}

// Calcula el siguiente estado despues de enviar la etapa "sentStage"
// Devuelve null cuando el recordatorio ya no tiene mas avisos (once terminado)
export function advanceAfterSend(
  rec: Recurrence,
  state: ScheduleState,
  sentStage: Stage,
  sentAt: Date,
  rules: ScheduleRules,
): ScheduleState | null {
  if (sentStage === "advance") {
    return { dueAt: state.dueAt, stage: "due", notifyAt: state.dueAt };
  }

  const next = completeOccurrence(rec, state, sentAt, rules);

  if (sentStage === "due" && rules.hasAmount) {
    const followupAt = DateTime.fromJSDate(sentAt).plus({ hours: rules.followupHours }).toJSDate();
    // Si el re-aviso chocaria con el primer aviso de la siguiente ocurrencia, se omite
    if (!next || followupAt < next.notifyAt) {
      return { dueAt: state.dueAt, stage: "followup", notifyAt: followupAt };
    }
  }

  return next;
}
