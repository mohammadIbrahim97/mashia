import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import * as request from 'supertest';
import Redis from 'ioredis';
import { JwtService } from '@nestjs/jwt';
import { AppModule } from '../src/app.module';
import { makeAuthenticatedUser, createListing } from './helpers/fixtures';
import { truncateAll } from './helpers/truncate';
import { TransformInterceptor } from '../src/shared/interceptors/transform.interceptor';
import { REDIS_CLIENT } from '../src/shared/redis/redis.constants';
import { KycStatus, UserRole } from '../src/shared/enums';

describe('MVP journeys with production response envelope (independent QA)', () => {
  let app: INestApplication;
  let redis: Redis;
  beforeAll(async () => {
    process.env.JWT_EXPIRATION = process.env.JWT_EXPIRATION ?? '15m';
    process.env.JWT_REFRESH_EXPIRATION = process.env.JWT_REFRESH_EXPIRATION ?? '7d';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalInterceptors(new TransformInterceptor());
    await app.init();
    redis = app.get(REDIS_CLIENT);
  });
  beforeEach(async () => truncateAll(app.get(DataSource)));
  afterAll(async () => app.close());

  it('rejects admin OTP login over HTTP even with a valid code', async () => {
    const { user } = await makeAuthenticatedUser(app, { role: UserRole.ADMIN, totpEnabled: true });
    await redis.set(`otp:code:${user.phone}`, '123456', 'EX', 300);
    const res = await request(app.getHttpServer()).post('/api/v1/auth/login')
      .send({ phone: user.phone, code: '123456' });
    expect([400, 401, 403]).toContain(res.status);
    expect(res.body.data?.accessToken).toBeUndefined();
  });

  it('exhausts OTP peek guesses over HTTP and preserves nonconsuming valid peeks', async () => {
    const phone = '+966511112222';
    await redis.set(`otp:code:${phone}`, '123456', 'EX', 300);
    await redis.del(`otp:verify:attempts:${phone}:123456`);
    const valid = await request(app.getHttpServer()).post('/api/v1/auth/otp/verify')
      .send({ phone, code: '123456' });
    expect(valid.status).toBe(201);
    expect(await redis.get(`otp:code:${phone}`)).toBe('123456');
    for (let i = 0; i < 5; i++) {
      const wrong = await request(app.getHttpServer()).post('/api/v1/auth/otp/verify')
        .send({ phone, code: '000000' });
      expect(wrong.status).toBe(400);
    }
    const exhausted = await request(app.getHttpServer()).post('/api/v1/auth/otp/verify')
      .send({ phone, code: '123456' });
    expect(exhausted.status).toBe(400);
  });

  it('allows only one concurrent redemption of a refresh token', async () => {
    const { user } = await makeAuthenticatedUser(app);
    const jwt = app.get(JwtService);
    const refreshToken = jwt.sign({ sub: user.id, phone: user.phone, role: user.role, jti: `qa-${user.id}` }, {
      secret: process.env.JWT_REFRESH_SECRET, expiresIn: '7d',
    });
    const results = await Promise.all([0, 1].map(() => request(app.getHttpServer())
      .post('/api/v1/auth/refresh').send({ refreshToken })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 401]);
  });

  it('consumes a phone OTP only once when logins race', async () => {
    const { user } = await makeAuthenticatedUser(app);
    await redis.set(`otp:code:${user.phone}`, '123456', 'EX', 300);
    const results = await Promise.all([0, 1].map(() => request(app.getHttpServer())
      .post('/api/v1/auth/login').send({ phone: user.phone, code: '123456' })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
  });

  it('serves nested listing pages and validates the actual order contract', async () => {
    const seller = await makeAuthenticatedUser(app, { role: UserRole.SELLER });
    const buyer = await makeAuthenticatedUser(app);
    const listing = await createListing(app, seller.user);
    const feed = await request(app.getHttpServer()).get('/api/v1/listings');
    expect(feed.status).toBe(200);
    expect(feed.body.statusCode).toBe(200);
    expect(feed.body.data.data[0].id).toBe(listing.id);
    const invalid = await request(app.getHttpServer()).post('/api/v1/orders')
      .set('Authorization', `Bearer ${buyer.token}`).send({
        listingId: listing.id, quantity: 1, unitPrice: 1200, currency: 'SAR',
        deliveryAddress: 'Market Street', notes: 'Legacy mobile payload',
      });
    expect(invalid.status).toBe(400);
    const created = await request(app.getHttpServer()).post('/api/v1/orders')
      .set('Authorization', `Bearer ${buyer.token}`).send({
        listingId: listing.id, quantity: 1, unitPrice: 1200,
        deliveryCountry: 'SA', deliveryCity: 'Riyadh', deliveryAddress: 'Market Street',
      });
    expect(created.status).toBe(201);
    const orders = await request(app.getHttpServer()).get('/api/v1/orders?page=1&pageSize=20')
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(orders.status).toBe(200);
    expect(orders.body.data.items[0].id).toBe(created.body.data.id);
    const detail = await request(app.getHttpServer()).get(`/api/v1/orders/${created.body.data.id}`)
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(detail.body.data.myRole).toBe('buyer');
    expect(detail.body.data.commissionRate).toBe(5);
  });

  it('enforces admin boundaries and suspension with existing access tokens', async () => {
    const buyer = await makeAuthenticatedUser(app, { kycStatus: KycStatus.PENDING });
    const admin = await makeAuthenticatedUser(app, { role: UserRole.ADMIN });
    const forbidden = await request(app.getHttpServer()).get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(forbidden.status).toBe(403);
    const status = await request(app.getHttpServer()).get('/api/v1/kyc/status')
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(status.body.data).toMatchObject({ kycStatus: 'pending', submitted: false });
    const suspend = await request(app.getHttpServer()).patch(`/api/v1/admin/users/${buyer.user.id}/suspend`)
      .set('Authorization', `Bearer ${admin.token}`).send({});
    expect(suspend.status).toBe(200);
    const me = await request(app.getHttpServer()).get('/api/v1/users/me')
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(me.status).toBe(401);
  });
});
