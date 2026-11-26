import { model, models, Schema, type Model } from "mongoose";

export interface MemberDocument {
  email: string;
  name: string;
  passwordHash: string;
  role: "user";
  active: boolean;
  sessionVersion?: number;
  createdAt: Date;
  updatedAt: Date;
}

// Admin authority stays exclusively in the legacy AdminUser collection.
const userSchema = new Schema<MemberDocument>({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 30 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: ["user"], default: "user", immutable: true },
  active: { type: Boolean, required: true, default: true },
  sessionVersion: { type: Number, default: 0, min: 0, select: false },
}, { timestamps: true });

export default (models.User as Model<MemberDocument> | undefined) ?? model<MemberDocument>("User", userSchema);
