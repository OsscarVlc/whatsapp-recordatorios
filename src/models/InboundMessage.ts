import { Schema, model } from "mongoose";

const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;

// Guarda el id de cada mensaje entrante ya procesado, porque Meta puede reintentar el webhook
const inboundMessageSchema = new Schema({
  _id: { type: String, required: true },
  receivedAt: { type: Date, default: Date.now, expires: SEVEN_DAYS_SECONDS },
});

// "expires" crea un indice TTL: Mongo borra el documento solo despues de ese tiempo
export const InboundMessage = model("InboundMessage", inboundMessageSchema);
