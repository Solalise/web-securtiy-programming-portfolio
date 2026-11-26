import "server-only";

// Validate on use: build-time module discovery must not need runtime credentials.
export function getAuthSecret(): string {
  const value = process.env.AUTH_SECRET;
  if (!value || value.trim().length < 32 || /^(replace-with|change-me|your-secret)/i.test(value)) {
    throw new Error("AUTH_SECRET must be configured with a strong random secret.");
  }
  return value;
}

export function getMongoUri(): string {
  const value = process.env.MONGODB_URI;
  if (!value || value !== value.trim() || !/^mongodb(?:\+srv)?:\/\//.test(value) || /USERNAME:PASSWORD/.test(value)) {
    throw new Error("MONGODB_URI must be configured with a valid MongoDB connection URI.");
  }
  return value;
}

export function getServerSecret(name: "CONTACT_ACCESS_SECRET" | "CONTACT_RATE_LIMIT_SECRET"): string {
  const value = process.env[name];
  if (value === undefined) return getAuthSecret();
  if (value.trim().length < 32 || /^(replace-with|change-me|your-secret)/i.test(value)) {
    throw new Error("A configured server secret is invalid.");
  }
  return value;
}
