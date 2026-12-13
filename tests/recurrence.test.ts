import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import {
  advanceAfterSend,
  completeOccurrence,
  effectiveStage,
  nextDueAt,
  planInitial,
  validateRecurrence,
  type Recurrence,
  type ScheduleRules,
} from "../src/domain/recurrence.js";

const ZONE = "America/Mexico_City";

// Fecha local de CDMX "yyyy-MM-dd HH:mm" a Date
const mx = (local: string): Date =>
  DateTime.fromFormat(local, "yyyy-MM-dd HH:mm", { zone: ZONE }).toJSDate();

// Date a texto local de CDMX para comparar facil
const fmt = (d: Date | null | undefined): string | null =>
  d ? DateTime.fromJSDate(d, { zone: ZONE }).toFormat("yyyy-MM-dd HH:mm") : null;

const rules = (overrides: Partial<ScheduleRules> = {}): ScheduleRules => ({
  advanceDays: 0,
  hasAmount: false,
  followupHours: 24,
  zone: ZONE,
  ...overrides,
});

describe("nextDueAt", () => {
  describe("monthly", () => {
    const netflix: Recurrence = { type: "monthly", dayOfMonth: 5, time: "10:00" };

    it("toma el dia de este mes si aun no pasa", () => {
      expect(fmt(nextDueAt(netflix, mx("2026-12-01 08:00"), ZONE))).toBe("2026-12-05 10:00");
    });

    it("pasa al mes siguiente si ya paso, cruzando de anio", () => {
      expect(fmt(nextDueAt(netflix, mx("2026-12-05 10:00"), ZONE))).toBe("2027-01-05 10:00");
    });

    it("guarda en UTC con el offset de CDMX (UTC-6)", () => {
      expect(nextDueAt(netflix, mx("2026-12-01 08:00"), ZONE)?.toISOString()).toBe(
        "2026-12-05T16:00:00.000Z",
      );
    });

    it("recorta el 31 al ultimo dia de febrero y vuelve al 31 en marzo", () => {
      const rent: Recurrence = { type: "monthly", dayOfMonth: 31, time: "09:00" };
      const feb = nextDueAt(rent, mx("2027-02-01 00:00"), ZONE)!;
      expect(fmt(feb)).toBe("2027-02-28 09:00");
      expect(fmt(nextDueAt(rent, feb, ZONE))).toBe("2027-03-31 09:00");
    });

    it("respeta anios bisiestos", () => {
      const rent: Recurrence = { type: "monthly", dayOfMonth: 30, time: "09:00" };
      expect(fmt(nextDueAt(rent, mx("2028-02-01 00:00"), ZONE))).toBe("2028-02-29 09:00");
    });

    it("recorta el 31 a 30 en meses de 30 dias", () => {
      const rent: Recurrence = { type: "monthly", dayOfMonth: 31, time: "09:00" };
      expect(fmt(nextDueAt(rent, mx("2027-04-01 00:00"), ZONE))).toBe("2027-04-30 09:00");
    });
  });

  describe("weekly", () => {
    const gym: Recurrence = { type: "weekly", dayOfWeek: 1, time: "07:30" };

    it("va al siguiente lunes desde un miercoles", () => {
      // 2026-12-16 es miercoles
      expect(fmt(nextDueAt(gym, mx("2026-12-16 12:00"), ZONE))).toBe("2026-12-21 07:30");
    });

    it("usa el mismo lunes si la hora aun no llega", () => {
      expect(fmt(nextDueAt(gym, mx("2026-12-14 07:00"), ZONE))).toBe("2026-12-14 07:30");
    });

    it("salta una semana si es justo la hora del aviso", () => {
      expect(fmt(nextDueAt(gym, mx("2026-12-14 07:30"), ZONE))).toBe("2026-12-21 07:30");
    });

    it("maneja domingo (7)", () => {
      const sunday: Recurrence = { type: "weekly", dayOfWeek: 7, time: "20:00" };
      expect(fmt(nextDueAt(sunday, mx("2026-12-14 07:00"), ZONE))).toBe("2026-12-20 20:00");
    });
  });

  describe("once", () => {
    const dentist: Recurrence = { type: "once", date: "2027-01-15", time: "16:00" };

    it("devuelve la fecha si es futura", () => {
      expect(fmt(nextDueAt(dentist, mx("2026-12-12 10:00"), ZONE))).toBe("2027-01-15 16:00");
    });

    it("devuelve null si ya paso", () => {
      expect(nextDueAt(dentist, mx("2027-01-15 16:00"), ZONE)).toBeNull();
    });
  });
});

describe("validateRecurrence", () => {
  it("rechaza horas y campos invalidos", () => {
    expect(() => validateRecurrence({ type: "once", date: "2027-02-30", time: "10:00" })).toThrow();
    expect(() => validateRecurrence({ type: "monthly", dayOfMonth: 32, time: "10:00" })).toThrow();
    expect(() => validateRecurrence({ type: "weekly", dayOfWeek: 0, time: "10:00" })).toThrow();
    expect(() => validateRecurrence({ type: "weekly", dayOfWeek: 1, time: "24:00" })).toThrow();
    expect(() => validateRecurrence({ type: "weekly", dayOfWeek: 1, time: "7:30" })).toThrow();
  });

  it("acepta recurrencias correctas", () => {
    expect(() => validateRecurrence({ type: "monthly", dayOfMonth: 31, time: "23:59" })).not.toThrow();
  });
});

describe("planInitial", () => {
  const netflix: Recurrence = { type: "monthly", dayOfMonth: 5, time: "10:00" };

  it("sin anticipo empieza en due", () => {
    const s = planInitial(netflix, mx("2026-12-01 08:00"), rules())!;
    expect(s.stage).toBe("due");
    expect(fmt(s.notifyAt)).toBe("2026-12-05 10:00");
  });

  it("con anticipo empieza en advance N dias antes a la misma hora", () => {
    const s = planInitial(netflix, mx("2026-12-01 08:00"), rules({ advanceDays: 2 }))!;
    expect(s.stage).toBe("advance");
    expect(fmt(s.notifyAt)).toBe("2026-12-03 10:00");
    expect(fmt(s.dueAt)).toBe("2026-12-05 10:00");
  });

  it("si el anticipo ya paso empieza en due", () => {
    const s = planInitial(netflix, mx("2026-12-04 08:00"), rules({ advanceDays: 2 }))!;
    expect(s.stage).toBe("due");
    expect(fmt(s.notifyAt)).toBe("2026-12-05 10:00");
  });

  it("once en el pasado devuelve null", () => {
    const once: Recurrence = { type: "once", date: "2026-01-01", time: "10:00" };
    expect(planInitial(once, mx("2026-12-12 10:00"), rules())).toBeNull();
  });
});

describe("effectiveStage", () => {
  it("convierte advance en due si la fecha de pago ya paso", () => {
    const state = { dueAt: mx("2026-12-05 10:00"), stage: "advance" as const, notifyAt: mx("2026-12-03 10:00") };
    expect(effectiveStage(state, mx("2026-12-03 10:01"))).toBe("advance");
    expect(effectiveStage(state, mx("2026-12-06 10:00"))).toBe("due");
  });
});

describe("advanceAfterSend", () => {
  const netflix: Recurrence = { type: "monthly", dayOfMonth: 5, time: "10:00" };
  const dueState = { dueAt: mx("2026-12-05 10:00"), stage: "due" as const, notifyAt: mx("2026-12-05 10:00") };

  it("advance pasa a due de la misma ocurrencia", () => {
    const advState = { ...dueState, stage: "advance" as const, notifyAt: mx("2026-12-03 10:00") };
    const next = advanceAfterSend(netflix, advState, "advance", mx("2026-12-03 10:00"), rules({ advanceDays: 2 }))!;
    expect(next.stage).toBe("due");
    expect(fmt(next.notifyAt)).toBe("2026-12-05 10:00");
  });

  it("due con monto programa un re-aviso a las followupHours", () => {
    const next = advanceAfterSend(netflix, dueState, "due", mx("2026-12-05 10:00"), rules({ hasAmount: true }))!;
    expect(next.stage).toBe("followup");
    expect(fmt(next.notifyAt)).toBe("2026-12-06 10:00");
    expect(fmt(next.dueAt)).toBe("2026-12-05 10:00");
  });

  it("due sin monto pasa a la siguiente ocurrencia", () => {
    const next = advanceAfterSend(netflix, dueState, "due", mx("2026-12-05 10:00"), rules())!;
    expect(next.stage).toBe("due");
    expect(fmt(next.dueAt)).toBe("2027-01-05 10:00");
  });

  it("followup pasa a la siguiente ocurrencia respetando el anticipo", () => {
    const fState = { ...dueState, stage: "followup" as const, notifyAt: mx("2026-12-06 10:00") };
    const next = advanceAfterSend(netflix, fState, "followup", mx("2026-12-06 10:00"), rules({ hasAmount: true, advanceDays: 2 }))!;
    expect(next.stage).toBe("advance");
    expect(fmt(next.notifyAt)).toBe("2027-01-03 10:00");
  });

  it("omite el re-aviso si chocaria con la siguiente ocurrencia", () => {
    const weekly: Recurrence = { type: "weekly", dayOfWeek: 1, time: "07:30" };
    const state = { dueAt: mx("2026-12-14 07:30"), stage: "due" as const, notifyAt: mx("2026-12-14 07:30") };
    const next = advanceAfterSend(weekly, state, "due", mx("2026-12-14 07:30"), rules({ hasAmount: true, followupHours: 24 * 8 }))!;
    expect(next.stage).toBe("due");
    expect(fmt(next.dueAt)).toBe("2026-12-21 07:30");
  });

  it("once sin monto termina en null", () => {
    const once: Recurrence = { type: "once", date: "2027-01-15", time: "16:00" };
    const state = { dueAt: mx("2027-01-15 16:00"), stage: "due" as const, notifyAt: mx("2027-01-15 16:00") };
    expect(advanceAfterSend(once, state, "due", mx("2027-01-15 16:00"), rules())).toBeNull();
  });

  it("once con monto aun programa su re-aviso", () => {
    const once: Recurrence = { type: "once", date: "2027-01-15", time: "16:00" };
    const state = { dueAt: mx("2027-01-15 16:00"), stage: "due" as const, notifyAt: mx("2027-01-15 16:00") };
    const next = advanceAfterSend(once, state, "due", mx("2027-01-15 16:00"), rules({ hasAmount: true }))!;
    expect(next.stage).toBe("followup");
  });

  it("despues de una caida larga no manda avisos atrasados en rafaga", () => {
    // El aviso de septiembre se manda tarde en diciembre; lo siguiente debe ser enero, no octubre
    const old = { dueAt: mx("2026-09-05 10:00"), stage: "due" as const, notifyAt: mx("2026-09-05 10:00") };
    const next = advanceAfterSend(netflix, old, "due", mx("2026-12-10 09:00"), rules())!;
    expect(fmt(next.dueAt)).toBe("2027-01-05 10:00");
  });
});

describe("completeOccurrence", () => {
  it("al marcar listo durante el anticipo se salta el aviso del dia", () => {
    const netflix: Recurrence = { type: "monthly", dayOfMonth: 5, time: "10:00" };
    const state = { dueAt: mx("2026-12-05 10:00"), stage: "due" as const, notifyAt: mx("2026-12-05 10:00") };
    const next = completeOccurrence(netflix, state, mx("2026-12-03 11:00"), rules({ advanceDays: 2 }))!;
    expect(fmt(next.dueAt)).toBe("2027-01-05 10:00");
    expect(next.stage).toBe("advance");
  });
});
