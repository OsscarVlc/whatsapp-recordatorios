import { Schema, model, type HydratedDocument, type InferSchemaType } from "mongoose";
import { validateRecurrence, type Recurrence } from "../domain/recurrence.js";

export const STAGES = ["advance", "due", "followup"] as const;

// _id: false evita que Mongoose le ponga su propio _id al subdocumento
const recurrenceSchema = new Schema(
  {
    type: { type: String, enum: ["once", "monthly", "weekly"], required: true },
    date: { type: String },
    dayOfMonth: { type: Number },
    dayOfWeek: { type: Number },
    time: { type: String, required: true },
  },
  { _id: false },
);

const reminderSchema = new Schema(
  {
    code: { type: Number, required: true, unique: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    amount: { type: Number, min: 0 },
    currency: { type: String, default: "MXN" },
    recurrence: { type: recurrenceSchema, required: true },
    advanceDays: { type: Number, default: 0, min: 0, max: 30 },
    active: { type: Boolean, default: true },

    // Estado de la ocurrencia en curso, lo mueve el scheduler
    currentDueAt: { type: Date, required: true },
    stage: { type: String, enum: STAGES, required: true },
    nextNotifyAt: { type: Date, required: true },
    lockedUntil: { type: Date, default: null },
    lastSentAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// Indice para la consulta del scheduler: activos cuyo aviso ya toca
reminderSchema.index({ active: 1, nextNotifyAt: 1 });

// Mongoose no sabe validar una union de tipos, asi que reutilizamos la regla del dominio
reminderSchema.pre("validate", function () {
  validateRecurrence(this.recurrence as unknown as Recurrence);
});

export type ReminderData = InferSchemaType<typeof reminderSchema>;
export type ReminderDoc = HydratedDocument<ReminderData>;

export const Reminder = model("Reminder", reminderSchema);

// Lee la recurrencia del documento con el tipo del dominio
export function toRecurrence(doc: Pick<ReminderData, "recurrence">): Recurrence {
  return doc.recurrence as unknown as Recurrence;
}
