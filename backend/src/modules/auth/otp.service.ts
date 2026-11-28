import {
  Injectable,
  Inject,
  BadRequestException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '@shared/redis/redis.constants';
import { SMS_SERVICE, SmsService } from '@shared/sms/sms.interface';
import { TooManyRequestsException } from '@shared/exceptions/too-many-requests.exception';

const CONSUME_OTP_SCRIPT = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    redis.call("DEL", KEYS[1], KEYS[2])
    return 1
  end
  return 0
`;

@Injectable()
export class OtpService {
  private static readonly OTP_TTL = 300; // 5 minutes
  private static readonly ATTEMPTS_TTL = 3600; // 1 hour
  private static readonly MAX_ATTEMPTS = 5;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(SMS_SERVICE) private readonly smsService: SmsService,
  ) {}

  async generateAndSend(phone: string): Promise<void> {
    const attemptsKey = `otp:attempts:${phone}`;
    const attempts = await this.redis.get(attemptsKey);

    if (attempts && parseInt(attempts, 10) >= OtpService.MAX_ATTEMPTS) {
      throw new TooManyRequestsException(
        'Too many OTP requests. Try again later.',
      );
    }

    const codeKey = `otp:code:${phone}`;
    const previousCode = await this.redis.get(codeKey);

    if (previousCode) {
      await this.redis.del(`otp:verify:attempts:${phone}:${previousCode}`);
    }

    const code = randomInt(100000, 999999).toString();

    await this.redis.set(codeKey, code, 'EX', OtpService.OTP_TTL);
    await this.redis.incr(attemptsKey);
    await this.redis.expire(attemptsKey, OtpService.ATTEMPTS_TTL);

    await this.smsService.sendOtp(phone, code);
  }

  async verify(phone: string, code: string): Promise<boolean> {
    return this.validate(phone, code, true);
  }

  private async validate(phone: string, code: string, consume: boolean): Promise<boolean> {
    const codeKey = `otp:code:${phone}`;
    const storedCode = await this.redis.get(codeKey);

    if (!storedCode) {
      throw new BadRequestException('OTP expired or not found.');
    }

    if (storedCode !== code) {
      const verifyAttemptsKey = `otp:verify:attempts:${phone}:${storedCode}`;
      const attempts = await this.redis.incr(verifyAttemptsKey);
      const otpTtl = await this.redis.ttl(codeKey);

      if (otpTtl > 0) {
        await this.redis.expire(verifyAttemptsKey, otpTtl);
      } else {
        await this.redis.del(verifyAttemptsKey);
        throw new BadRequestException('OTP expired or not found.');
      }

      if (attempts >= OtpService.MAX_ATTEMPTS) {
        const currentCode = await this.redis.get(codeKey);

        if (currentCode === storedCode) {
          await this.redis.del(codeKey, verifyAttemptsKey);
        } else {
          await this.redis.del(verifyAttemptsKey);
        }

        throw new BadRequestException('OTP expired or not found.');
      }

      throw new BadRequestException('Invalid OTP.');
    }

    if (consume) {
      const verifyAttemptsKey = `otp:verify:attempts:${phone}:${storedCode}`;
      const consumed = await this.redis.eval(
        CONSUME_OTP_SCRIPT, 2, codeKey, verifyAttemptsKey, storedCode,
      );
      if (consumed !== 1) {
        throw new BadRequestException('OTP expired or not found.');
      }
    }

    return true;
  }

  /**
   * Like {@link verify} but does not consume the code on success. Used by
   * `/auth/otp/verify` so the client can branch on `userExists` before
   * spending the OTP on the actual `/auth/login` or `/auth/register` call.
   */
  async peek(phone: string, code: string): Promise<boolean> {
    return this.validate(phone, code, false);
  }
}
