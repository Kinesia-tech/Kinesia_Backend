import {
  GetBucketCorsCommand,
  PutBucketCorsCommand,
  type S3Client,
} from '@aws-sdk/client-s3';

/** Replaces the S3 CORS rules of the bucket and returns the origins it ended up with. */
export async function configureStorageCors(
  client: S3Client,
  bucket: string,
  origins: string[],
): Promise<string[]> {
  await client.send(
    new PutBucketCorsCommand({
      Bucket: bucket,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: origins,
            AllowedMethods: ['PUT', 'GET', 'HEAD'],
            // Backblaze rejects the preflight if a requested header is not listed. Range is for video.
            AllowedHeaders: ['content-type', 'range'],
            ExposeHeaders: ['etag'],
            MaxAgeSeconds: 3600,
          },
        ],
      },
    }),
  );
  const { CORSRules = [] } = await client.send(
    new GetBucketCorsCommand({ Bucket: bucket }),
  );
  return CORSRules.flatMap((rule) => rule.AllowedOrigins ?? []);
}
