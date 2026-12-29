import sharp from "sharp";

export async function optimizeAvatar(input: Buffer): Promise<Buffer> {
  const image = sharp(input, { limitInputPixels: 40_000_000, failOn: "warning" });
  const metadata = await image.metadata();
  if (!metadata.format || !["jpeg", "png", "webp"].includes(metadata.format)) {
    throw new Error("Unsupported avatar image format");
  }
  return image.rotate().resize(512, 512, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 }).toBuffer();
}
