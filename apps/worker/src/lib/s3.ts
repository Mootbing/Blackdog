import { createReadStream, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";

import {
  S3Client,
  GetObjectCommand,
  type GetObjectCommandOutput,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";

const s3 = new S3Client({
  region: process.env.AWS_REGION ?? "us-east-1",
  ...(process.env.S3_ENDPOINT
    ? {
        endpoint: process.env.S3_ENDPOINT,
        forcePathStyle: true,
      }
    : {}),
});

const BUCKET = process.env.S3_BUCKET ?? "blackdog-assets";

/**
 * Download a file from S3 to a local path.
 */
export async function downloadFile(
  key: string,
  localPath: string,
): Promise<void> {
  console.log(`[s3] Downloading s3://${BUCKET}/${key} -> ${localPath}`);

  const response: GetObjectCommandOutput = await s3.send(
    new GetObjectCommand({ Bucket: BUCKET, Key: key }),
  );

  if (!response.Body) {
    throw new Error(`S3 object body is empty for key: ${key}`);
  }

  const body = response.Body as Readable;
  const writeStream = createWriteStream(localPath);

  await pipeline(body, writeStream);

  console.log(`[s3] Downloaded ${key} successfully`);
}

/**
 * Upload a local file to S3 using multipart upload for large files.
 */
export async function uploadFile(
  localPath: string,
  key: string,
  contentType: string,
): Promise<string> {
  console.log(`[s3] Uploading ${localPath} -> s3://${BUCKET}/${key}`);

  const fileStream = createReadStream(localPath);

  const upload = new Upload({
    client: s3,
    params: {
      Bucket: BUCKET,
      Key: key,
      Body: fileStream,
      ContentType: contentType,
    },
    queueSize: 4,
    partSize: 10 * 1024 * 1024, // 10 MB parts
    leavePartsOnError: false,
  });

  upload.on("httpUploadProgress", (progress) => {
    if (progress.loaded && progress.total) {
      const pct = Math.round((progress.loaded / progress.total) * 100);
      console.log(`[s3] Upload progress for ${key}: ${pct}%`);
    }
  });

  await upload.done();

  const url = process.env.S3_PUBLIC_URL
    ? `${process.env.S3_PUBLIC_URL}/${key}`
    : `https://${BUCKET}.s3.amazonaws.com/${key}`;

  console.log(`[s3] Uploaded ${key} successfully`);
  return url;
}
