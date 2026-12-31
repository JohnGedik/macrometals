import { optimizeImage } from "@/lib/image-processing";

export async function optimizeAvatar(input: Buffer): Promise<Buffer> {
  return optimizeImage(input, 512, "avatar");
}
