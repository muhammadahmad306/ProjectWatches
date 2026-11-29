import { v2 as cloudinary } from "cloudinary";
import { ensure } from "../utils/errors.js";
export function validateImage(bytes: Buffer, mime: string) {
  ensure(
    bytes.length > 0 && bytes.length <= 5 * 1024 * 1024,
    422,
    "INVALID_IMAGE",
    "Images must be at most 5 MB",
  );
  const actual = bytes
    .subarray(0, 8)
    .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    ? "image/png"
    : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      ? "image/jpeg"
      : bytes.toString("ascii", 0, 4) === "RIFF" &&
          bytes.toString("ascii", 8, 12) === "WEBP"
        ? "image/webp"
        : null;
  ensure(
    actual === mime,
    422,
    "INVALID_IMAGE",
    "Only matching JPEG, PNG or WebP image content is accepted",
  );
}
export async function uploadImage(bytes: Buffer, publicId: string) {
  ensure(
    process.env.CLOUDINARY_API_SECRET &&
      process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY,
    422,
    "MEDIA_DISABLED",
    "Configure Cloudinary before uploading",
  );
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  return new Promise<{ url: string; publicId: string }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        public_id: publicId,
        resource_type: "image",
        allowed_formats: ["jpg", "png", "webp"],
        overwrite: false,
        transformation: [{ width: 2000, height: 2000, crop: "limit" }],
      },
      (error, result) => {
        if (error || !result) reject(error ?? new Error("Upload failed"));
        else resolve({ url: result.secure_url, publicId: result.public_id });
      },
    );
    stream.end(bytes);
  });
}
