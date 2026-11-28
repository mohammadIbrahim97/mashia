import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import Redis from 'ioredis';
import { AuthService } from './auth.service';
import { OtpService } from './otp.service';
import { UsersService } from '../users/users.service';
import { User } from '../users/user.entity';
import { UserRole } from '@shared/enums';

describe('MVP security regressions (independent QA)', () => {
  it('does not issue admin JWTs through trader OTP login', async () => {
    const otp = { verify: jest.fn().mockResolvedValue(true) };
    const users = {
      findByPhone: jest.fn().mockResolvedValue({
        id: 'admin-id', role: UserRole.ADMIN, phone: '+966500000001',
        suspended: false, totpEnabled: true,
      } as User),
    };
    const jwt = { sign: jest.fn().mockReturnValue('issued-token') };
    const config = { get: jest.fn().mockReturnValue('test-secret') };
    const service = new AuthService(
      otp as unknown as OtpService,
      users as unknown as UsersService,
      jwt as unknown as JwtService,
      config as unknown as ConfigService,
      {} as Redis,
    );

    await expect(service.login('+966500000001', '123456')).rejects.toThrow();
    expect(jwt.sign).not.toHaveBeenCalled();
  });

  it('invalidates the OTP after five wrong peek guesses', async () => {
    const values = new Map<string, string>([['otp:code:+966500000001', '123456']]);
    const redis = {
      get: jest.fn(async (key: string) => values.get(key) ?? null),
      incr: jest.fn(async (key: string) => {
        const next = Number(values.get(key) ?? 0) + 1;
        values.set(key, String(next));
        return next;
      }),
      ttl: jest.fn(async () => 300),
      expire: jest.fn(async () => 1),
      del: jest.fn(async (...keys: string[]) => {
        keys.forEach((key) => values.delete(key));
        return 1;
      }),
    };
    const service = new OtpService(redis as unknown as Redis, { sendOtp: jest.fn() });

    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(service.peek('+966500000001', '000000')).rejects.toThrow();
    }
    await expect(service.peek('+966500000001', '123456')).rejects.toThrow();
  });
});
