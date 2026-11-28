"use server";

import { getClientFingerprint, consumeContactOperation } from "@/lib/request-rate-limit";
import { rateLimitPolicy } from "@/lib/rate-limit-policy";
import { getFormText as getText, isObjectId } from "@/lib/input-validation";

import { compare } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { getVerifiedUser } from "@/lib/require-user";

import {
  contactCategories,
  contactPageContent,
  type ContactCategory,
} from "@/data/contact";
import { auth } from "@/auth";
import {
  clearContactAccess,
  grantContactAccess,
} from "@/lib/contact-access";
import {
  consumeContactRateLimit,
  createContact,
  ContactNotFoundError,
  InvalidContactProjectError,
  getEditableContact,
  deleteContactAnswer,
  deleteContact,
  getContactPasswordHash,
  saveContactAnswer,
  updateContactByAuthor,
} from "@/lib/contacts";
import { requireAdmin } from "@/lib/require-admin";
import { recordSecurityEvent } from "@/lib/security-events";

type ContactField =
  | "name"
  | "email"
  | "category"
  | "title"
  | "content"
  | "password"
  | "privacy"
  | "projectId";

export type ContactFormState = {
  status: "idle" | "success" | "error";
  message: string;
  fieldErrors?: Partial<Record<ContactField, string>>;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const categoryValues = new Set<string>(contactCategories.map((item) => item.value));

export async function submitContactAction(
  _previousState: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> {
  const session = await getVerifiedUser();
  const name = getText(formData, "name");
  const email = getText(formData, "email").toLowerCase();
  const category = getText(formData, "category");
  const title = getText(formData, "title");
  const content = getText(formData, "content");
  const password = typeof formData.get("password") === "string" ? formData.get("password") as string : "";
  const isPrivate = formData.get("isPrivate") === "on";
  const privacyAccepted = formData.get("privacy") === "on";
  const rawProject = formData.get("projectId");
  const projectId = typeof rawProject === "string" ? rawProject.trim() : "";
  const customProjectName = projectId === "other" ? getText(formData, "customProjectName") : "";
  const fieldErrors: ContactFormState["fieldErrors"] = {};

  if (!name || name.length > 50) fieldErrors.name = "이름을 50자 이내로 입력해 주세요.";
  if (!emailPattern.test(email) || email.length > 254) {
    fieldErrors.email = "올바른 이메일 주소를 입력해 주세요.";
  }
  if (!categoryValues.has(category)) fieldErrors.category = "문의 유형을 선택해 주세요.";
  if (!title || title.length > 120) fieldErrors.title = "제목을 120자 이내로 입력해 주세요.";
  if (!content || content.length > 5000) fieldErrors.content = "내용을 5,000자 이내로 입력해 주세요.";
  if (!session && (password.length < 8 || Buffer.byteLength(password, "utf8") > 72)) {
    fieldErrors.password = "비밀번호는 8자 이상 72바이트 이하로 입력해 주세요.";
  }
  if (!privacyAccepted) fieldErrors.privacy = "개인정보 수집 및 이용에 동의해 주세요.";
  if ((rawProject !== null && typeof rawProject !== "string") || (projectId && projectId !== "other" && !isObjectId(projectId))) fieldErrors.projectId = "프로젝트를 다시 선택해 주세요.";

  if (projectId === "other" && (!customProjectName || customProjectName.length > 120)) fieldErrors.projectId = "프로젝트 또는 문의 대상 이름을 120자 이내로 입력해 주세요.";

  if (Object.keys(fieldErrors).length > 0) {
    return { status: "error", message: "입력 내용을 확인해 주세요.", fieldErrors };
  }

  let contactId: string;

  try {
    const isAllowed = await consumeContactOperation("create", session?.user.id, await headers());

    if (!isAllowed) {
      return {
        status: "error",
        message: "짧은 시간에 너무 많은 문의가 접수되었습니다. 잠시 후 다시 시도해 주세요.",
      };
    }

    contactId = await createContact({
      name,
      email,
      category: category as ContactCategory,
      title,
      content,
      isPrivate,
      password,
      projectId: projectId && projectId !== "other" ? projectId : undefined,
      ...(projectId === "other" ? { customProjectName } : {}),
    });
  } catch (error: unknown) {
    if (error instanceof InvalidContactProjectError) return { status: "error", message: "선택한 프로젝트를 찾을 수 없습니다.", fieldErrors: { projectId: "프로젝트를 다시 선택해 주세요." } };
    return { status: "error", message: contactPageContent.errorMessage };
  }

  if (!session) await grantContactAccess(contactId);
  revalidateContactPaths(contactId);
  redirect(`/contact/${contactId}`);
}

export async function unlockContactAction(formData: FormData): Promise<void> {
  const id = getText(formData, "id");
  if (!isObjectId(id)) redirect("/contact?error=invalid-input");
  const password = typeof formData.get("password") === "string" ? formData.get("password") as string : "";
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    redirect(`/contact/${id}?error=invalid-password`);
  }

  let isAllowed = false;
  let limitUnavailable = false;
  let auditFingerprint: string | undefined;
  try {
    const fingerprint = getClientFingerprint(await headers());
    auditFingerprint = fingerprint;
    isAllowed = await consumeContactRateLimit(`${fingerprint}:unlock:${id}`, rateLimitPolicy.contactUnlock);
  } catch { limitUnavailable = true; }
  if (!isAllowed) { await recordSecurityEvent({ code: limitUnavailable ? "rate_check_failed" : "rate_limited", operation: "contact.unlock", fingerprint: auditFingerprint, resourceId: id }); redirect(`/contact/${id}?error=too-many-attempts`); }

  const passwordHash = await getContactPasswordHash(id);
  if (!passwordHash) notFound();

  if (!(await compare(password, passwordHash))) {
    redirect(`/contact/${id}?error=invalid-password`);
  }

  await grantContactAccess(id);
  redirect(`/contact/${id}`);
}

export async function saveContactAnswerAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const id = getText(formData, "id");
  if (!isObjectId(id)) redirect("/contact?error=invalid-input");
  const answer = getText(formData, "answer");
  if (!answer || answer.length > 5000) {
    redirect(`/contact/${id}?error=invalid-answer`);
  }

  await saveContactAnswer(id, answer);
  revalidateContactPaths(id);
  redirect(`/contact/${id}`);
}

export async function deleteContactAnswerAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = getText(formData, "id");
  if (!isObjectId(id)) redirect("/contact?error=invalid-input");
  await deleteContactAnswer(id);
  revalidateContactPaths(id);
  redirect(`/contact/${id}`);
}

export async function updateOwnContactAction(formData: FormData): Promise<void> {
  const id = getText(formData, "id");
  if (!isObjectId(id)) redirect("/contact?error=invalid-input");
  await requireContactManager(id, "update");

  const name = getText(formData, "name");
  const email = getText(formData, "email").toLowerCase();
  const category = getText(formData, "category");
  const title = getText(formData, "title");
  const content = getText(formData, "content");
  const isPrivate = formData.get("isPrivate") === "on";

  if (
    !name ||
    name.length > 50 ||
    !emailPattern.test(email) ||
    email.length > 254 ||
    !categoryValues.has(category) ||
    !title ||
    title.length > 120 ||
    !content ||
    content.length > 5000
  ) {
    redirect(`/contact/${id}/edit?error=invalid-input`);
  }

  try { await updateContactByAuthor(id, {
    name,
    email,
    category: category as ContactCategory,
    title,
    content,
    isPrivate,
  }); } catch (error: unknown) {
    if (error instanceof ContactNotFoundError) notFound();
    redirect(`/contact/${id}/edit?error=save-failed`);
  }
  revalidateContactPaths(id);
  redirect(`/contact/${id}`);
}

export async function deleteOwnContactAction(formData: FormData): Promise<void> {
  const id = getText(formData, "id");
  if (!isObjectId(id)) redirect("/contact?error=invalid-input");
  await requireContactManager(id, "delete");
  try { await deleteContact(id); } catch (error: unknown) {
    if (error instanceof ContactNotFoundError) notFound();
    redirect(`/contact/${id}?error=save-failed`);
  }
  await clearContactAccess(id);
  revalidateContactPaths(id);
  redirect("/contact");
}

export async function deleteContactAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const id = getText(formData, "id");
  if (!isObjectId(id)) redirect("/contact?error=invalid-input");
  if (id) await deleteContact(id);

  revalidateContactPaths(id);
  redirect("/admin/contacts");
}

async function requireContactManager(id: string, operation: "update" | "delete"): Promise<void> {
  const session = await auth();
  if (session?.user.role === "admin") await requireAdmin();
  const verified = await getVerifiedUser();
  if (!(await consumeContactOperation(operation, verified?.user.id, await headers()))) {
    redirect(`/contact/${id}${operation === "update" ? "/edit" : ""}?error=too-many-attempts`);
  }
  if (!(await getEditableContact(id))) notFound();
}

function revalidateContactPaths(id: string): void {
  revalidatePath("/admin");
  revalidatePath("/mypage");
  revalidatePath("/contact");
  revalidatePath(`/contact/${id}`);
  revalidatePath(`/contact/${id}/edit`);
  revalidatePath("/admin/contacts");
  revalidatePath(`/admin/contacts/${id}`);
  revalidatePath("/mypage/contacts");
}
