import "server-only";

import { hash } from "bcryptjs";
import type { HydratedDocument } from "mongoose";
import { isObjectId, escapeRegExp } from "@/lib/input-validation";
import { rateLimitPolicy } from "@/lib/rate-limit-policy";
import { normalizeContactStatus, type ContactCategory, type ContactStatus } from "@/data/contact";
import { contactFields, validateContactFields, type ContactFields } from "@/lib/contact-validation";
import { connectDB } from "@/lib/mongodb";
import ContactModel, { type ContactDocument } from "@/models/Contact";
import ContactRateLimitModel from "@/models/ContactRateLimit";
import ProjectModel from "@/models/Project";
import { recordSecurityEvent, recordAdminMutation } from "@/lib/security-events";

export type ContactInput = ContactFields & { password?: string; projectId?: string; customProjectName?: string };
export type ProjectSnapshot = { title: string; slug: string; category: string };
export type PublicContact = ContactFields & {
  id: string; authorType: "member" | "guest"; status: ContactStatus;
  customProjectName?: string; projectSnapshot?: ProjectSnapshot; answer?: string; answeredAt?: string; answerUpdatedAt?: string;
  createdAt: string; updatedAt: string;
};
// Email is explicitly omitted from all public DTOs, including readable public posts.
export type ReadableContact = Omit<PublicContact, "email">;
export type AdminContact = PublicContact;
export type PublicContactListItem = Pick<ReadableContact, "id" | "name" | "category" | "title" | "status" | "isPrivate" | "createdAt">;
export type AdminContactListItem = Omit<AdminContact, "email" | "content">;
export type ContactPageResult = { contacts: PublicContactListItem[]; page: number; totalPages: number; totalItems: number };
export type ContactView = { kind: "locked"; id: string } | { kind: "readable"; contact: ReadableContact; canManage: boolean; isAdmin: boolean };
export class ContactNotFoundError extends Error {}
export class InvalidContactProjectError extends Error {}

// Lazy imports avoid making the authentication rate-limit store depend on auth initialization.
async function permissions(id: string) {
  return (await import("@/lib/contact-permissions")).getContactPermissions(id);
}
async function checkAdmin() { return (await import("@/lib/require-admin")).requireAdmin(); }

function snapshot(value: unknown): ProjectSnapshot | undefined {
  if (!value || typeof value !== "object") return undefined;
  const item = value as ProjectSnapshot;
  return typeof item.title === "string" && typeof item.slug === "string" && typeof item.category === "string"
    ? { title: item.title, slug: item.slug, category: item.category } : undefined;
}
function serialize(document: HydratedDocument<ContactDocument>): AdminContact {
  return {
    id: document._id.toString(), name: document.name, email: document.email,
    category: document.category as ContactCategory, title: document.title, content: document.content,
    isPrivate: document.isPrivate ?? false, authorType: document.authorType === "member" ? "member" : "guest",
    customProjectName: document.customProjectName || undefined,
    projectSnapshot: snapshot(document.projectSnapshot), status: normalizeContactStatus(document.status),
    answer: document.answer || undefined, answeredAt: document.answeredAt?.toISOString(), answerUpdatedAt: document.answerUpdatedAt?.toISOString(),
    createdAt: document.createdAt.toISOString(), updatedAt: document.updatedAt.toISOString(),
  };
}

export async function getContactProjectOptions(): Promise<{ id: string; title: string }[]> {
  await connectDB();
  // Only currently public projects can be selected for a new inquiry.
  const projects = await ProjectModel.find({ published: { $ne: false } }).select({ _id: 1, title: 1 }).sort({ title: 1 }).lean().exec();
  return projects.map(project => ({ id: project._id.toString(), title: project.title }));
}

export async function createContact(input: ContactInput): Promise<string> {
  if (!validateContactFields(input)) throw new Error("Invalid contact input.");
  const session = await (await import("@/lib/require-user")).getVerifiedUser();
  const projectId = input.projectId;
  if (projectId !== undefined && (typeof projectId !== "string" || (projectId && !isObjectId(projectId)))) throw new InvalidContactProjectError();
  const customProjectName = input.customProjectName;
  if (customProjectName !== undefined && (typeof customProjectName !== "string" || !customProjectName.trim() || customProjectName.trim().length > 120 || Boolean(projectId))) throw new InvalidContactProjectError();
  const password = input.password;
  if (!session && (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password, "utf8") > 72)) throw new Error("Invalid guest password.");
  await connectDB();
  let projectSnapshot: ProjectSnapshot | undefined;
  if (projectId) {
    const project = await ProjectModel.findOne({ _id: projectId, published: { $ne: false } }).select({ title: 1, slug: 1, category: 1 }).lean().exec();
    if (!project) throw new InvalidContactProjectError();
    projectSnapshot = { title: project.title, slug: project.slug, category: project.category };
  }
  const author = session ? { ownerId: session.user.id, authorType: "member" }
    : { authorType: "guest", passwordHash: await hash(password!, 12) };
  const document = await ContactModel.create({ ...contactFields(input), ...author, status: "pending",
    ...(projectId ? { projectId, projectSnapshot } : {}),
    ...(customProjectName ? { customProjectName: customProjectName.trim() } : {}),
  });
  return document._id.toString();
}

export async function getPublicContacts({ page, query, pageSize = 10 }: { page: number; query: string; pageSize?: number }): Promise<ContactPageResult> {
  page = Number.isSafeInteger(page) && page > 0 ? page : 1;
  pageSize = Number.isSafeInteger(pageSize) ? Math.min(50, Math.max(1, pageSize)) : 10;
  const escaped = escapeRegExp(typeof query === "string" ? query.trim().slice(0, 80) : "");
  const { legacyContactFilter } = await import("@/lib/contact-permissions");
  // Private member records never enter public list/search results, even as placeholders.
  const filter = escaped ? { isPrivate: { $ne: true }, $or: [{ title: { $regex: escaped, $options: "i" } }, { content: { $regex: escaped, $options: "i" } }] }
    : { $or: [{ isPrivate: { $ne: true } }, legacyContactFilter] };
  await connectDB();
  const totalItems = await ContactModel.countDocuments(filter);
  const totalPages = Math.min(1000, Math.max(1, Math.ceil(totalItems / pageSize)));
  const safePage = Math.min(page, totalPages);
  const contacts = await ContactModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip((safePage - 1) * pageSize).limit(pageSize)
    .select({ name: 1, title: 1, category: 1, status: 1, isPrivate: 1, createdAt: 1 }).exec();
  return { page: safePage, totalPages, totalItems, contacts: contacts.map(contact => ({
    id: contact._id.toString(), name: contact.isPrivate ? "" : contact.name, category: contact.category as ContactCategory,
    title: contact.isPrivate ? "Private contact" : contact.title, status: normalizeContactStatus(contact.status),
    isPrivate: contact.isPrivate ?? false, createdAt: contact.createdAt.toISOString(),
  })) };
}

export async function getContactView(id: string): Promise<ContactView | null> {
  if (!isObjectId(id)) return null;
  const access = await permissions(id);
  await connectDB();
  const document = await ContactModel.findOne(access.readFilter).select({ passwordHash: 0, email: 0 }).exec();
  if (document) {
    const contact = serialize(document);
    // Never forward database documents or ownership/password fields to a client component.
    const { email: _email, ...publicContact } = contact;
    void _email;
    const { canManageContact } = await import("@/lib/contact-permissions");
    return { kind: "readable", contact: publicContact, canManage: canManageContact(document, access), isAdmin: Boolean(access.actor?.isAdmin) };
  }
  const { legacyContactFilter } = await import("@/lib/contact-permissions");
  const locked = await ContactModel.findOne({ _id: id, ...legacyContactFilter, isPrivate: true }).select({ _id: 1 }).exec();
  if (!locked) await recordSecurityEvent({ code: "resource_access_denied", operation: "contact.read", actorId: access.actor?.id, resourceId: id });
  return locked ? { kind: "locked", id } : null;
}

export async function getPublicContact(id: string): Promise<ReadableContact | null> {
  const view = await getContactView(id);
  return view?.kind === "readable" ? view.contact : null;
}

export async function getEditableContact(id: string): Promise<AdminContact | null> {
  if (!isObjectId(id)) return null;
  const access = await permissions(id);
  await connectDB();
  const document = await ContactModel.findOne(access.manageFilter).exec();
  if (!document) await recordSecurityEvent({ code: "resource_access_denied", operation: "contact.update", actorId: access.actor?.id, resourceId: id });
  return document ? serialize(document) : null;
}

export async function getContactPasswordHash(id: string): Promise<string | null> {
  if (!isObjectId(id)) return null;
  const { legacyContactFilter } = await import("@/lib/contact-permissions");
  await connectDB();
  const contact = await ContactModel.findOne({ _id: id, ...legacyContactFilter }).select("+passwordHash").exec();
  return contact?.passwordHash ?? null;
}

export async function updateContactByAuthor(id: string, input: ContactFields): Promise<void> {
  if (!isObjectId(id)) throw new ContactNotFoundError();
  if (!validateContactFields(input)) throw new Error("Invalid contact input.");
  await connectDB();
  const access = await permissions(id); // Reverify current account immediately before mutation.
  const contact = await ContactModel.findOneAndUpdate(access.manageFilter, { $set: contactFields(input) }, { runValidators: true, returnDocument: "after" }).exec();
  if (!contact) { await recordSecurityEvent({ code: "resource_access_denied", operation: "contact.update", actorId: access.actor?.id, resourceId: id }); throw new ContactNotFoundError(); }
}

export async function deleteContact(id: string): Promise<void> {
  if (!isObjectId(id)) throw new ContactNotFoundError();
  await connectDB();
  const access = await permissions(id);
  const contact = await ContactModel.findOneAndDelete(access.manageFilter).exec();
  if (!contact) { await recordSecurityEvent({ code: "resource_access_denied", operation: "contact.delete", actorId: access.actor?.id, resourceId: id }); throw new ContactNotFoundError(); }
  if (access.actor?.isAdmin) await recordAdminMutation("contact.delete", access.actor.id, id);
}

export async function getOwnContacts(page = 1) {
  const session = await (await import("@/lib/require-user")).requireUser();
  page = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const filter = { authorType: "member", ownerId: session.user.id };
  await connectDB();
  const total = await ContactModel.countDocuments(filter);
  const totalPages = Math.min(1000, Math.max(1, Math.ceil(total / 10)));
  page = Math.min(page, totalPages);
  const documents = await ContactModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 10).limit(10)
    .select({ title: 1, status: 1, isPrivate: 1, createdAt: 1 }).exec();
  return { page, totalPages, contacts: documents.map(document => ({ id: document._id.toString(), title: document.title,
    status: normalizeContactStatus(document.status), isPrivate: document.isPrivate ?? false, createdAt: document.createdAt.toISOString() })) };
}

export async function consumeContactRateLimit(
  fingerprint: string,
  maximumRequests: number = rateLimitPolicy.contactCreate,
): Promise<boolean> {
  if (typeof fingerprint !== "string" || !fingerprint || fingerprint.length > 300 || !Number.isSafeInteger(maximumRequests) || maximumRequests < 1) return false;
  await connectDB();
  await ContactRateLimitModel.init();

  const windowMilliseconds = rateLimitPolicy.windowMilliseconds;
  const now = Date.now();
  const windowStart = Math.floor(now / windowMilliseconds) * windowMilliseconds;
  const key = `${fingerprint}:${windowStart}`;
  const expiresAt = new Date(windowStart + windowMilliseconds * 2);

  let bucket;

  try {
    bucket = await ContactRateLimitModel.findOneAndUpdate(
      { key },
      {
        $inc: { count: 1 },
        $setOnInsert: { expiresAt },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    ).exec();
  } catch (error: unknown) {
    if (
      typeof error !== "object" ||
      error === null ||
      !("code" in error) ||
      error.code !== 11000
    ) {
      throw error;
    }

    bucket = await ContactRateLimitModel.findOneAndUpdate(
      { key },
      { $inc: { count: 1 } },
      { returnDocument: "after" },
    ).exec();
  }

  return Boolean(bucket && bucket.count <= maximumRequests);
}

export async function getAdminContacts(status?: ContactStatus): Promise<AdminContactListItem[]> {
  await checkAdmin();
  await connectDB();
  const statusFilter = status === "answered" ? { status: { $in: ["answered", "completed"] } }
    : status === "pending" ? { status: { $in: ["pending", "unread", "read"] } } : {};
  const documents = await ContactModel.find(statusFilter).sort({ createdAt: -1, _id: -1 }).select({ email: 0, content: 0 }).exec();
  return documents.map(document => {
    const { email: _email, content: _content, ...item } = serialize(document);
    void _email; void _content;
    return item;
  });
}

export async function getAdminContact(id: string): Promise<AdminContact | null> {
  await checkAdmin();
  if (!isObjectId(id)) return null;
  await connectDB();
  const document = await ContactModel.findById(id).exec();
  return document ? serialize(document) : null;
}

export async function saveContactAnswer(id: string, answer: string): Promise<void> {
  const securityActor = await checkAdmin();
  if (!isObjectId(id)) throw new ContactNotFoundError();
  if (typeof answer !== "string" || !answer.trim() || answer.length > 5000) throw new Error("Invalid answer.");
  await connectDB();
  const existing = await ContactModel.findById(id).select({ answeredAt: 1 }).exec();
  if (!existing) throw new ContactNotFoundError();
  await checkAdmin();
  const now = new Date();
  const contact = await ContactModel.findOneAndUpdate({ _id: id }, { $set: {
    answer: answer.trim(), status: "answered", answeredAt: existing.answeredAt ?? now, answerUpdatedAt: now,
  } }, { runValidators: true, returnDocument: "after" }).exec();
  if (!contact) throw new ContactNotFoundError();
  await recordAdminMutation("contact.answer", securityActor.user.id, id);
}

export async function deleteContactAnswer(id: string): Promise<void> {
  const securityActor = await checkAdmin();
  if (!isObjectId(id)) throw new ContactNotFoundError();
  await connectDB();
  await checkAdmin();
  const contact = await ContactModel.findOneAndUpdate({ _id: id }, { $set: { status: "pending" },
    $unset: { answer: 1, answeredAt: 1, answerUpdatedAt: 1 } }, { returnDocument: "after" }).exec();
  if (!contact) throw new ContactNotFoundError();
  await recordAdminMutation("contact.answer.delete", securityActor.user.id, id);
}
