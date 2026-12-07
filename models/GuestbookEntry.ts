import { model, models, Schema, type InferSchemaType } from "mongoose";

const guestbookSchema = new Schema({
  isExample: { type: Boolean, default: false, immutable: true },
  authorId: { type: String, required: true, immutable: true, match: /^(?:member:)?[a-f0-9]{24}$/i },
  authorName: { type: String, required: true, immutable: true, trim: true, maxlength: 80 },
  body: { type: String, required: true, trim: true, minlength: 1, maxlength: 500 },
  bodyEditedAt: { type: Date },
  status: { type: String, required: true, enum: ["visible", "hidden"], default: "visible" },
  reply: { type: String, trim: true, maxlength: 500, default: "" },
  hasReply: { type: Boolean, required: true, default: false },
  replyCreatedAt: { type: Date },
  replyUpdatedAt: { type: Date },
}, { timestamps: true });
guestbookSchema.index({ status: 1, createdAt: -1, _id: -1 });
guestbookSchema.index({ authorId: 1, createdAt: -1, _id: -1 });
guestbookSchema.index({ createdAt: -1, _id: -1 });
guestbookSchema.index({ status: 1, hasReply: 1, createdAt: -1 });
export type GuestbookDocument = InferSchemaType<typeof guestbookSchema>;
const GuestbookEntry = models.GuestbookEntry ?? model("GuestbookEntry", guestbookSchema);
export default GuestbookEntry;
