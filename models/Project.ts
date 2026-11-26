import { Schema, model, models, type InferSchemaType } from "mongoose";

const text = { type: String, trim: true, default: "", maxlength: 6000 };
const stepSchema = new Schema({ title: { ...text, required: true, maxlength: 160 }, description: text, image: text, link: text }, { _id: false });
const problemSchema = new Schema({ title: { ...text, required: true, maxlength: 160 }, situation: text, cause: text, solution: text, result: text, learned: text, before: text, after: text, image: text, link: text }, { _id: false });
const securitySchema = new Schema({ title: { ...text, required: true, maxlength: 160 }, purpose: text, defense: text, method: text, result: text, evidence: text, link: text, status: { type: String, enum: ["pending", "verified", "not-applicable", "issue"], default: "pending" } }, { _id: false });

const projectSchema = new Schema(
  {
    slug: { type: String, required: true, trim: true, unique: true },
    interactionSlugSince: { type: Date },
    interactionHistory: { type: [{ slug: String, from: Date, until: Date }], default: undefined },
    title: { type: String, required: true, trim: true },
    summary: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    techStack: { type: [String], default: [] },
    thumbnail: { type: String, trim: true },
    overview: { type: String, trim: true, default: "" },
    problem: { type: String, trim: true, default: "" },
    features: { type: [String], default: [] },
    role: { type: String, trim: true, default: "" },
    troubleshooting: { type: String, trim: true, default: "" },
    learned: { type: [String], default: [] },
    githubUrl: { type: String, trim: true },
    demoUrl: { type: String, trim: true },
    period: { type: String, trim: true },
    teamSize: { type: String, trim: true },
    status: { type: String, required: true, trim: true },
    published: { type: Boolean, default: true },
    featured: { type: Boolean, required: true, default: false },
    developmentSteps: { type: [stepSchema], default: [] },
    problemRecords: { type: [problemSchema], default: [] },
    securityChecks: { type: [securitySchema], default: [] },
  },
  {
    timestamps: true,
  },
);

export type ProjectDocument = InferSchemaType<typeof projectSchema>;

const ProjectModel = models.Project ?? model("Project", projectSchema);

export default ProjectModel;
