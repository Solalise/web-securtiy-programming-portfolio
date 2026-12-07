import { Schema, model, models, type InferSchemaType } from "mongoose";

const noticeSchema = new Schema(
  {
    isDefault: { type: Boolean, default: false, immutable: true },
    title: {
      maxlength: 160,
      type: String,
      required: true,
      trim: true,
    },
    content: {
      maxlength: 10000,
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
  },
);

export type NoticeDocument = InferSchemaType<typeof noticeSchema>;

const Notice = models.Notice ?? model("Notice", noticeSchema);

export default Notice;
