import type { ContactCategory } from "@/data/contact";

export type ContactFields = {
  name: string; email: string; category: ContactCategory; title: string; content: string; isPrivate: boolean;
};

export function validateContactFields(input: ContactFields): boolean {
  return typeof input.name === "string" && Boolean(input.name.trim()) && input.name.length <= 50
    && typeof input.email === "string" && input.email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)
    && ["collaboration", "development", "other"].includes(input.category)
    && typeof input.title === "string" && Boolean(input.title.trim()) && input.title.length <= 120
    && typeof input.content === "string" && Boolean(input.content.trim()) && input.content.length <= 5000
    && typeof input.isPrivate === "boolean";
}

// Protected ownership, answer and snapshot fields are never copied from input.
export function contactFields(input: ContactFields): ContactFields {
  return { name: input.name.trim(), email: input.email.trim().toLowerCase(), category: input.category,
    title: input.title.trim(), content: input.content.trim(), isPrivate: input.isPrivate };
}
