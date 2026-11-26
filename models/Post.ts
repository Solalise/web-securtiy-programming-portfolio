import { Schema, model, models, type InferSchemaType } from "mongoose";
import { postCategories, postStatuses } from "@/lib/post-validation";

const postSchema = new Schema({
  publicId: { type: String, required: true, immutable: true, maxlength: 120, unique: true },
  slug: { type: String, required: true, immutable: true, maxlength: 120, unique: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  summary: { type: String, required: true, trim: true, maxlength: 600 },
  body: { type: String, required: true, maxlength: 60000 },
  category: { type: String, required: true, enum: postCategories, default: "미분류" },
  tags: { type: [String], default: [], validate: (tags: string[]) => tags.length <= 20 && tags.every(tag => tag.length > 0 && tag.length <= 40) },
  image: { type: String, maxlength: 2000, default: "" },
  authorId: { type: String, required: true, immutable: true, match: /^[a-f0-9]{24}$/i },
  status: { type: String, enum: postStatuses, required: true, default: "draft" },
  publishedAt: { type: Date, default: null },
  deletedAt: { type: Date, default: null },
}, { timestamps: true });
postSchema.index({ deletedAt: 1, status: 1, createdAt: -1, publicId: -1 });
postSchema.index({ deletedAt: 1, status: 1, category: 1, createdAt: -1 });
postSchema.index({ deletedAt: 1, status: 1, tags: 1, createdAt: -1 });
export type PostDocument = InferSchemaType<typeof postSchema>;
const Post = models.Post ?? model("Post", postSchema);
export default Post;
