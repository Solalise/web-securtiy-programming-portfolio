import { Schema, model, models, type InferSchemaType } from "mongoose";

const contactSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 50 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    category: {
      type: String,
      required: true,
      enum: ["collaboration", "development", "other"],
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    content: { type: String, required: true, trim: true, maxlength: 5000 },
    status: {
      type: String,
      required: true,
      enum: ["pending", "answered", "unread", "read", "completed"],
      default: "pending",
    },
    isPrivate: { type: Boolean, required: true, default: false },
    ownerId: {
      type: String, immutable: true, maxlength: 40, match: /^(?:member:)?[a-f0-9]{24}$/i,
      required: function(this: { authorType?: string }) { return this.authorType === "member"; },
    },
    // No default: legacy documents remain guest records without a migration.
    authorType: { type: String, enum: ["member", "guest"], immutable: true },
    customProjectName: { type: String, trim: true, maxlength: 120, immutable: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", immutable: true },
    projectSnapshot: {
      type: new Schema({
        title: { type: String, required: true, maxlength: 200 },
        slug: { type: String, required: true, maxlength: 200 },
        category: { type: String, required: true, maxlength: 200 },
      }, { _id: false }),
      immutable: true,
    },
    passwordHash: { type: String, select: false },
    answer: { type: String, trim: true, maxlength: 5000 },
    answeredAt: { type: Date },
    answerUpdatedAt: { type: Date },
  },
  { timestamps: true },
);

contactSchema.index({ createdAt: -1, _id: -1 });
contactSchema.index({ status: 1, createdAt: -1, _id: -1 });
contactSchema.index({ ownerId: 1, authorType: 1, createdAt: -1, _id: -1 });

export type ContactDocument = InferSchemaType<typeof contactSchema>;

const ContactModel = models.Contact ?? model("Contact", contactSchema);

export default ContactModel;
