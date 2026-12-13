import { Schema, model, type HydratedDocument, type InferSchemaType } from "mongoose";
import { STAGES } from "./Reminder.js";

const notificationSchema = new Schema(
  {
    reminderId: { type: Schema.Types.ObjectId, ref: "Reminder", required: true },
    dueAt: { type: Date, required: true },
    stage: { type: String, enum: STAGES, required: true },
    status: { type: String, enum: ["pending", "sent", "failed"], default: "pending" },
    waMessageId: { type: String, default: null },
    sentAt: { type: Date, default: null },
    error: { type: String, default: null },
    acknowledgedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// Una sola notificacion por recordatorio, ocurrencia y etapa: es lo que impide duplicados
notificationSchema.index({ reminderId: 1, dueAt: 1, stage: 1 }, { unique: true });

// Para encontrar rapido el ultimo aviso enviado al responder "listo"
notificationSchema.index({ status: 1, sentAt: -1 });

export type NotificationData = InferSchemaType<typeof notificationSchema>;
export type NotificationDoc = HydratedDocument<NotificationData>;

export const Notification = model("Notification", notificationSchema);
