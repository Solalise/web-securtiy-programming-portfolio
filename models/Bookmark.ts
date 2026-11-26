import { Schema, model, models } from "mongoose";
const schema = new Schema({
  userId: { type: String, required: true, immutable: true, match: /^(?:member:)?[a-f0-9]{24}$/i },
  contentType: { type: String, enum: ["project", "post"], required: true, immutable: true },
  contentId: { type: String, required: true, maxlength: 120, immutable: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ userId: 1, contentType: 1, contentId: 1 }, { unique: true });
schema.index({ userId: 1, createdAt: -1, _id: -1 });
export default models.Bookmark ?? model("Bookmark", schema);
