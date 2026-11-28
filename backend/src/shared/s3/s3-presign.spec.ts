import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { S3Module } from './s3.module';
import { S3Service } from './s3.service';

describe('S3 upload presigning with the application SDK configuration', () => {
  it('does not sign an empty-body CRC32 when the mobile upload body is not known', async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [() => ({
          s3: { bucket: 'test-media', region: 'me-south-1', accessKeyId: 'test', secretAccessKey: 'test' },
        })] }),
        S3Module,
      ],
    }).compile();
    try {
      const url = new URL(await module.get(S3Service).getSignedUploadUrl('listings/user/photo.png', 'image/png', 300));
      expect(url.searchParams.has('x-amz-checksum-crc32')).toBe(false);
      expect(url.searchParams.get('x-amz-server-side-encryption')).toBe('AES256');
      expect(url.searchParams.get('X-Amz-Signature')).toBeTruthy();
    } finally {
      await module.close();
    }
  });
});
