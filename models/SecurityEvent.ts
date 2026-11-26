import { model, models, Schema } from "mongoose";
import { securityEventCatalog, securityOperations, securityResults, securitySeverities } from "@/lib/security-event-policy";
const schema = new Schema({
  _id: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
  code: { type: String, required: true, enum: Object.keys(securityEventCatalog), immutable: true },
  category: { type: String, required: true, enum: ["authentication", "access_control", "rate_limit", "administration"], immutable: true },
  severity: { type: String, required: true, enum: securitySeverities, immutable: true },
  result: { type: String, required: true, enum: securityResults, immutable: true },
  operation: { type: String, required: true, enum: securityOperations, immutable: true },
  actorId: { type: String, maxlength: 31, immutable: true },
  fingerprint: { type: String, match: /^[a-f0-9]{64}$/, immutable: true },
  resourceType: { type: String, maxlength: 20, immutable: true },
  resourceId: { type: String, maxlength: 120, immutable: true },
  description: { type: String, required: true, maxlength: 200, immutable: true },
  occurredAt: { type: Date, required: true, immutable: true }, lastOccurredAt: { type: Date, required: true },
  count: { type: Number, required: true, min: 1 }, expiresAt: { type: Date, required: true, immutable: true },
}, { versionKey: false });
schema.index({ occurredAt: -1, _id: -1 });
schema.index({ code: 1, occurredAt: -1 });
schema.index({ severity: 1, occurredAt: -1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const budgetSchema = new Schema({ _id: { type: String, required: true }, count: { type: Number, required: true }, expiresAt: { type: Date, required: true } }, { versionKey: false });
budgetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const SecurityEventBudget = models.SecurityEventBudget ?? model("SecurityEventBudget", budgetSchema);
export default models.SecurityEvent ?? model("SecurityEvent", schema);
