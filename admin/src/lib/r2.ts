import { DeleteObjectsCommand, S3Client } from "@aws-sdk/client-s3";
import { getServerEnv } from "@/lib/env";

let client: S3Client | null = null;

function getR2Client(): S3Client {
  if (client) return client;
  const env = getServerEnv();
  client = new S3Client({
    region: "auto",
    endpoint: env.r2Endpoint,
    credentials: {
      accessKeyId: env.r2AccessKeyId,
      secretAccessKey: env.r2SecretAccessKey,
    },
  });
  return client;
}

export async function deleteR2Objects(keys: (string | null | undefined)[]): Promise<void> {
  const valid = keys.filter((k): k is string => Boolean(k));
  if (valid.length === 0) return;
  const env = getServerEnv();
  await getR2Client().send(
    new DeleteObjectsCommand({
      Bucket: env.r2Bucket,
      Delete: {
        Objects: valid.map((Key) => ({ Key })),
        Quiet: true,
      },
    }),
  );
}
