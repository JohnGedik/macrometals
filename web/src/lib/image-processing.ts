import sharp from "sharp";

export async function optimizeImage(input: Buffer, maxSize: number, description: string): Promise<Buffer> {
  const image = sharp(input, { limitInputPixels: 40_000_000, failOn: "warning" });
  const metadata = await image.metadata();
  if (!metadata.format || !["jpeg", "png", "webp"].includes(metadata.format)) {
    throw new Error(`Unsupported ${description} image format`);
  }
  return image.rotate().resize(maxSize, maxSize, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 }).toBuffer();
}
