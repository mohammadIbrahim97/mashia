import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Certificate } from '../src/modules/certificates/certificate.entity';
import { CertificatesService } from '../src/modules/certificates/certificates.service';
import { Listing } from '../src/modules/listings/listing.entity';
import { CertificateStatus, CertificateType, HealthStatus, ListingStatus, UserRole } from '../src/shared/enums';
import { createTestApp } from './helpers/test-app';
import { createListing, makeAuthenticatedUser } from './helpers/fixtures';
import { truncateAll } from './helpers/truncate';

describe('Certificates integrity (real database)', () => {
  let app: INestApplication;
  let service: CertificatesService;
  let certificates: Repository<Certificate>;
  let listings: Repository<Listing>;

  beforeAll(async () => {
    app = await createTestApp();
    service = app.get(CertificatesService);
    certificates = app.get(getRepositoryToken(Certificate));
    listings = app.get(getRepositoryToken(Listing));
  });
  beforeEach(async () => truncateAll(app.get(DataSource)));
  afterEach(() => jest.useRealTimers());
  afterAll(async () => app?.close());

  async function fixture() {
    const { user: seller } = await makeAuthenticatedUser(app, { role: UserRole.SELLER });
    const listing = await createListing(app, seller);
    const cert = await certificates.save(certificates.create({
      sellerId: seller.id,
      listingId: listing.id,
      type: CertificateType.HEALTH,
      issuingAuthority: 'Test veterinary authority',
      issueDate: '2026-01-01',
      expiryDate: '2030-01-01',
      fileUrl: 'https://example.com/certificates/test.png',
      status: CertificateStatus.PENDING,
    }));
    await listings.update(listing.id, { certificateId: cert.id });
    return { seller, listing, cert };
  }

  it('publishes only the current certificate of an active listing', async () => {
    const { listing, cert } = await fixture();
    const requester = { id: 'buyer', role: UserRole.BUYER };
    await expect(service.findById(cert.id, requester)).resolves.toMatchObject({ id: cert.id });
    await listings.update(listing.id, { status: ListingStatus.FLAGGED });
    await expect(service.findById(cert.id, requester)).rejects.toThrow('Not authorized');
    await listings.update(listing.id, { status: ListingStatus.ACTIVE, certificateId: null });
    await expect(service.findById(cert.id, requester)).rejects.toThrow('Not authorized');
  });

  it('reviewing a replaced certificate cannot change current listing health', async () => {
    const { seller, listing, cert } = await fixture();
    const replacement = await certificates.save(certificates.create({
      ...cert, id: undefined, status: CertificateStatus.PENDING,
    }));
    await listings.update(listing.id, { certificateId: replacement.id, healthStatus: HealthStatus.PENDING });
    const { user: admin } = await makeAuthenticatedUser(app, { role: UserRole.ADMIN });

    await service.verify(admin.id, cert.id, { status: CertificateStatus.VERIFIED });

    await expect(listings.findOneByOrFail({ id: listing.id })).resolves.toMatchObject({
      certificateId: replacement.id, healthStatus: HealthStatus.PENDING,
    });
    await expect(service.findById(cert.id, { id: seller.id, role: UserRole.SELLER })).resolves.toMatchObject({ id: cert.id });
    await expect(service.findById(cert.id, { id: 'buyer', role: UserRole.BUYER })).rejects.toThrow('Not authorized');
  });

  it('expires the current certificate after its UTC expiry date, preserving historical reviews and replacements', async () => {
    const { listing, cert } = await fixture();
    await certificates.update(cert.id, { status: CertificateStatus.VERIFIED });
    await listings.update(listing.id, { healthStatus: HealthStatus.CERTIFIED });
    jest.useFakeTimers({ doNotFake: [
      'nextTick', 'queueMicrotask', 'setTimeout', 'clearTimeout', 'setInterval',
      'clearInterval', 'setImmediate', 'clearImmediate', 'hrtime', 'performance',
    ] });
    jest.setSystemTime(new Date('2030-01-01T23:59:59.000Z'));
    await service.expireCertificates();
    await expect(listings.findOneByOrFail({ id: listing.id })).resolves.toMatchObject({ healthStatus: HealthStatus.CERTIFIED });
    jest.setSystemTime(new Date('2030-01-02T00:00:00.000Z'));
    await service.expireCertificates();
    await expect(listings.findOneByOrFail({ id: listing.id })).resolves.toMatchObject({ healthStatus: HealthStatus.UNCHECKED });
    await expect(certificates.findOneByOrFail({ id: cert.id })).resolves.toMatchObject({ status: CertificateStatus.VERIFIED });

    const replacement = await certificates.save(certificates.create({ ...cert, id: undefined, expiryDate: '2031-01-01', status: CertificateStatus.VERIFIED }));
    await listings.update(listing.id, { certificateId: replacement.id, healthStatus: HealthStatus.CERTIFIED });
    await service.expireCertificates();
    await expect(listings.findOneByOrFail({ id: listing.id })).resolves.toMatchObject({ healthStatus: HealthStatus.CERTIFIED });
  });
});
