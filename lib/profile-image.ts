import "server-only";
import sharp from "sharp";

export const maxProfileImageBytes = 1_500_000;
export const maxProfileDataUrlLength = 2_200_000;

export async function encodeProfileImage(file: File): Promise<string> {
  const formats: Record<string, "jpeg" | "png" | "webp"> = {
    "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp",
  };
  const format = formats[file.type];
  if (!format || file.size === 0 || file.size > maxProfileImageBytes) throw new Error("Invalid profile image.");
  const bytes = Buffer.from(await file.arrayBuffer());
  // Decode and re-encode, rather than trusting MIME or just a magic header.
  // Pixel limits reject decompression bombs; metadata/trailing payloads are stripped.
  const image = sharp(bytes, { limitInputPixels: 20_000_000, failOn: "warning", animated: true });
  const metadata = await image.metadata();
  if (metadata.format !== format || (metadata.pages ?? 1) !== 1) throw new Error("Invalid profile image.");
  const clean = await image.rotate().toFormat(format).toBuffer();
  const result = `data:${file.type};base64,${clean.toString("base64")}`;
  if (clean.length > maxProfileImageBytes || result.length > maxProfileDataUrlLength) throw new Error("Profile image too large.");
  return result;
}
