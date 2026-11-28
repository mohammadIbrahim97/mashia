import { randomUUID } from 'crypto';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { S3Module } from '../src/shared/s3/s3.module';
import { S3Service } from '../src/shared/s3/s3.service';

// Run explicitly with npm run test:storage against task-local S3/LocalStack.
// The endpoint should enforce signatures (S3_SKIP_SIGNATURE_VALIDATION=0).
describe('Presigned media against real object storage', () => {
  let module: TestingModule;
  let s3: S3Service;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [() => ({ s3: {
          endpoint: process.env.S3_TEST_ENDPOINT ?? 'http://127.0.0.1:4566',
          bucket: `mashia-test-${randomUUID()}`,
          region: 'me-south-1', forcePathStyle: true,
          accessKeyId: process.env.S3_TEST_ACCESS_KEY_ID ?? 'test',
          secretAccessKey: process.env.S3_TEST_SECRET_ACCESS_KEY ?? 'test',
        } })] }),
        S3Module,
      ],
    }).compile();
    s3 = module.get(S3Service);
    await s3.ensureBucketExists();
  });
  afterAll(async () => module?.close());

  it.each(['listings', 'certificates', 'chat_images'] as const)(
    'uploads nonempty %s media with mobile headers and renews stale URLs', async (prefix) => {
      const key = `${prefix}/test-user/${randomUUID()}.png`;
      const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jA1sAAAAASUVORK5CYII=', 'base64');
      const putUrl = await s3.getSignedUploadUrl(key, 'image/png', 300);
      expect(new URL(putUrl).searchParams.has('x-amz-checksum-crc32')).toBe(false);
      const put = await fetch(putUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: bytes });
      expect({ status: put.status, body: await put.text() }).toMatchObject({ status: 200 });
      const expired = new URL(await s3.getSignedReadUrl(key, 60));
      expired.searchParams.set('X-Amz-Date', '20000101T000000Z');
      const stale = await fetch(expired.toString());
      expect(stale.status).toBe(403);
      const renewed = await s3.refreshReadUrl(expired.toString(), prefix);
      const response = await fetch(renewed);
      expect(response.status).toBe(200);
      expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
    },
  );
});
