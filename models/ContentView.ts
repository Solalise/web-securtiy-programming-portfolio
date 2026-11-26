import { Schema, model, models } from "mongoose";
const counterSchema = new Schema({
  contentType: { type: String, enum: ["project", "post"], required: true },
  contentId: { type: String, required: true, maxlength: 120 },
  views: { type: Number, default: 0, min: 0 },
});
counterSchema.index({ contentType: 1, contentId: 1 }, { unique: true });
const receiptSchema = new Schema({
  contentType: { type: String, enum: ["project", "post"], required: true }, contentId: { type: String, required: true },
  actorHash: { type: String, required: true }, window: { type: Number, required: true }, expiresAt: { type: Date, required: true },
});
receiptSchema.index({ contentType: 1, contentId: 1, actorHash: 1, window: 1 }, { unique: true });
receiptSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const ContentView = models.ContentView ?? model("ContentView", counterSchema);
export const ViewReceipt = models.ViewReceipt ?? model("ViewReceipt", receiptSchema);
