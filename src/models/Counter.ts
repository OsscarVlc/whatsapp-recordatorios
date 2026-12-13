import { Schema, model } from "mongoose";

const counterSchema = new Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

export const Counter = model("Counter", counterSchema);

// Devuelve el siguiente numero de la secuencia de forma atomica
// upsert crea el contador la primera vez y $inc garantiza que dos llamadas no reciban el mismo numero
export async function nextSequence(name: string): Promise<number> {
  const counter = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" },
  );
  return counter!.seq;
}
