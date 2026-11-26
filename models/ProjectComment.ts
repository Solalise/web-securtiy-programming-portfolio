import { Schema, model, models, type InferSchemaType } from "mongoose";

const projectCommentSchema = new Schema(
  {
    projectSlug: { type: String, required: true, trim: true, maxlength: 160 },
    contentType: { type: String, enum: ["project", "post"] },
    projectId: { type: String, match: /^[a-f0-9]{24}$/i },
    postId: { type: String, maxlength: 120 },
    status: { type: String, enum: ["visible", "hidden"], default: "visible" },
    bodyEditedAt: { type: Date },
    // 비로그인 방문자도 이름만으로 간단히 의견을 남길 수 있습니다.
    authorId: { type: String, trim: true, maxlength: 200 },
    authorName: { type: String, required: true, trim: true, maxlength: 80 },
    content: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { timestamps: true },
);

projectCommentSchema.index({ projectSlug: 1, createdAt: -1, _id: -1 });
projectCommentSchema.index({ authorId: 1, createdAt: -1 });
projectCommentSchema.index({ contentType: 1, projectId: 1, status: 1, createdAt: -1 });
projectCommentSchema.index({ contentType: 1, postId: 1, status: 1, createdAt: -1 });
projectCommentSchema.index({ status: 1, createdAt: -1, _id: -1 });

export type ProjectCommentDocument = InferSchemaType<typeof projectCommentSchema>;

const ProjectCommentModel =
  models.ProjectComment ?? model("ProjectComment", projectCommentSchema);

export default ProjectCommentModel;
