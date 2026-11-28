import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { ListingsService } from './listings.service';
import { Listing } from './listing.entity';
import {
  Breed,
  Currency,
  ListingStatus,
  HealthStatus,
} from '@shared/enums';
import { CreateListingDto } from './dto/create-listing.dto';
import { S3Service } from '@shared/s3/s3.service';

describe('ListingsService', () => {
  let service: ListingsService;
  let repository: jest.Mocked<Repository<Listing>>;

  const sellerId = '550e8400-e29b-41d4-a716-446655440000';

  const createDto: CreateListingDto = {
    title: 'Awassi Sheep Lot',
    breed: Breed.AWASSI,
    quantity: 50,
    ageMonths: 12,
    weightKg: 45.5,
    pricePerHead: 1200,
    currency: Currency.SAR,
    originCountry: 'SY',
    originCity: 'Aleppo',
    description: 'Healthy flock, vaccinated',
    images: ['listings/user1/img1.jpg', 'listings/user1/img2.jpg'],
    videoUrl: 'https://youtube.com/watch?v=abc123',
  };

  const mockListing: Partial<Listing> = {
    id: 'listing-uuid-1',
    sellerId,
    ...createDto,
    status: ListingStatus.ACTIVE,
    healthStatus: HealthStatus.UNCHECKED,
    certificateId: null,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const mockRepository = {
      create: jest.fn(),
      save: jest.fn(),
      findOne: jest.fn(),
      softDelete: jest.fn(),
      createQueryBuilder: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ListingsService,
        { provide: getRepositoryToken(Listing), useValue: mockRepository },
        { provide: S3Service, useValue: { refreshListingMedia: jest.fn(async (listing) => ({
          ...listing,
          images: await Promise.all((listing.images ?? []).map(async (value: string) => value.includes('Signature=expired') ? 'https://fresh.example/photo.jpg' : value)),
        })) } },
      ],
    }).compile();

    service = module.get<ListingsService>(ListingsService);
    repository = module.get(getRepositoryToken(Listing));
  });

  describe('create', () => {
    it('saves listing with sellerId, status=active, healthStatus=unchecked', async () => {
      repository.create.mockReturnValue(mockListing as Listing);
      repository.save.mockResolvedValue(mockListing as Listing);

      const result = await service.create(sellerId, createDto);

      expect(repository.create).toHaveBeenCalledWith({
        ...createDto,
        sellerId,
        status: ListingStatus.ACTIVE,
        healthStatus: HealthStatus.UNCHECKED,
      });
      expect(repository.save).toHaveBeenCalledWith(mockListing);
      expect(result.status).toBe(ListingStatus.ACTIVE);
      expect(result.healthStatus).toBe(HealthStatus.UNCHECKED);
    });

    it('preserves images array in the saved listing', async () => {
      repository.create.mockReturnValue(mockListing as Listing);
      repository.save.mockResolvedValue(mockListing as Listing);

      const result = await service.create(sellerId, createDto);

      expect(result.images).toEqual([
        'listings/user1/img1.jpg',
        'listings/user1/img2.jpg',
      ]);
    });
  });

  describe('findAll', () => {
    const mockQueryBuilder = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[mockListing], 1]),
    };

    beforeEach(() => {
      repository.createQueryBuilder.mockReturnValue(mockQueryBuilder as any);
      Object.values(mockQueryBuilder).forEach((fn) => (fn as jest.Mock).mockClear());
      mockQueryBuilder.where.mockReturnThis();
      mockQueryBuilder.andWhere.mockReturnThis();
      mockQueryBuilder.orderBy.mockReturnThis();
      mockQueryBuilder.skip.mockReturnThis();
      mockQueryBuilder.take.mockReturnThis();
      mockQueryBuilder.getManyAndCount.mockResolvedValue([[mockListing], 1]);
    });

    it('returns paginated results with defaults (page=1, limit=20)', async () => {
      const result = await service.findAll({});

      expect(mockQueryBuilder.where).toHaveBeenCalledWith(
        'listing.status = :status',
        { status: ListingStatus.ACTIVE },
      );
      expect(mockQueryBuilder.skip).toHaveBeenCalledWith(0);
      expect(mockQueryBuilder.take).toHaveBeenCalledWith(20);
      expect(result).toEqual({ data: [mockListing], total: 1, page: 1, limit: 20 });
    });

    it('filters by breed', async () => {
      await service.findAll({ breed: Breed.AWASSI });

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'listing.breed = :breed',
        { breed: Breed.AWASSI },
      );
    });

    it('filters by price range', async () => {
      await service.findAll({ minPrice: 500, maxPrice: 2000 });

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'listing.pricePerHead >= :minPrice',
        { minPrice: 500 },
      );
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'listing.pricePerHead <= :maxPrice',
        { maxPrice: 2000 },
      );
    });

    it('filters by minQuantity', async () => {
      await service.findAll({ minQuantity: 10 });

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'listing.quantity >= :minQuantity',
        { minQuantity: 10 },
      );
    });

    it('filters by originCountry', async () => {
      await service.findAll({ originCountry: 'SY' });

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'listing.originCountry = :originCountry',
        { originCountry: 'SY' },
      );
    });

    it('filters by healthStatus', async () => {
      await service.findAll({ healthStatus: HealthStatus.CERTIFIED });

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'listing.healthStatus = :healthStatus',
        { healthStatus: HealthStatus.CERTIFIED },
      );
    });

    it('sorts by newest (default), price_asc, price_desc', async () => {
      await service.findAll({});
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('listing.createdAt', 'DESC');

      mockQueryBuilder.orderBy.mockClear();
      await service.findAll({ sort: 'price_asc' });
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('listing.pricePerHead', 'ASC');

      mockQueryBuilder.orderBy.mockClear();
      await service.findAll({ sort: 'price_desc' });
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('listing.pricePerHead', 'DESC');
    });

    it('only returns active listings', async () => {
      await service.findAll({});

      expect(mockQueryBuilder.where).toHaveBeenCalledWith(
        'listing.status = :status',
        { status: ListingStatus.ACTIVE },
      );
    });
  });

  describe('findById', () => {
    it('renews persisted expired media when an active listing is read', async () => {
      repository.findOne.mockResolvedValue({
        ...mockListing,
        images: ['https://mashia-files.s3.me-south-1.amazonaws.com/listings/user/photo.jpg?X-Amz-Signature=expired'],
        seller: { id: sellerId, fullName: 'Seller' },
      } as Listing);

      const result = await service.findById('listing-uuid-1');

      expect(result.images).toEqual(['https://fresh.example/photo.jpg']);
    });

    it('returns active listing with sanitized seller relation', async () => {
      repository.findOne.mockResolvedValue({
        ...mockListing,
        seller: {
          id: sellerId,
          fullName: 'Seller Name',
          phone: '+966500000000',
        },
      } as unknown as Listing);

      const result = await service.findById('listing-uuid-1');

      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'listing-uuid-1', status: ListingStatus.ACTIVE },
        relations: ['seller'],
      });
      expect(result.seller).toEqual({
        id: sellerId,
        fullName: 'Seller Name',
      });
      expect((result.seller as any).phone).toBeUndefined();
    });

    it('throws NotFoundException when listing not found', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.findById('nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('updates fields when caller is the owner', async () => {
      repository.findOne.mockResolvedValue({ ...mockListing, sellerId } as Listing);
      repository.save.mockResolvedValue({
        ...mockListing,
        title: 'Updated Title',
      } as Listing);

      const result = await service.update(
        'listing-uuid-1',
        sellerId,
        { title: 'Updated Title' },
      );

      expect(repository.save).toHaveBeenCalled();
      expect(result.title).toBe('Updated Title');
    });

    it('throws ForbiddenException when caller is not the owner', async () => {
      repository.findOne.mockResolvedValue({
        ...mockListing,
        sellerId: 'different-seller',
      } as Listing);

      await expect(
        service.update('listing-uuid-1', sellerId, { title: 'Hacked' }),
      ).rejects.toThrow(ForbiddenException);

      expect(repository.save).not.toHaveBeenCalled();
    });

    it('allows seller to set status to sold', async () => {
      repository.findOne.mockResolvedValue({ ...mockListing, sellerId } as Listing);
      repository.save.mockImplementation(async (entity) => entity as Listing);

      const result = await service.update(
        'listing-uuid-1',
        sellerId,
        { status: ListingStatus.SOLD },
      );

      expect(result.status).toBe(ListingStatus.SOLD);
    });

    it('throws NotFoundException when listing does not exist', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(
        service.update('nonexistent', sellerId, { title: 'X' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('soft-deletes when caller is the owner', async () => {
      repository.findOne.mockResolvedValue({ ...mockListing, sellerId } as Listing);
      repository.softDelete.mockResolvedValue({ affected: 1 } as any);

      const result = await service.remove('listing-uuid-1', sellerId);

      expect(repository.softDelete).toHaveBeenCalledWith('listing-uuid-1');
      expect(result).toEqual({ message: 'Listing deleted' });
    });

    it('throws ForbiddenException when caller is not the owner', async () => {
      repository.findOne.mockResolvedValue({
        ...mockListing,
        sellerId: 'different-seller',
      } as Listing);

      await expect(
        service.remove('listing-uuid-1', sellerId),
      ).rejects.toThrow(ForbiddenException);

      expect(repository.softDelete).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when listing does not exist', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(
        service.remove('nonexistent', sellerId),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('findForAdmin', () => {
    function makeQb(rows: Partial<Listing>[], total: number) {
      const qb = {
        leftJoin: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        withDeleted: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([rows, total]),
      };
      repository.createQueryBuilder.mockReturnValue(qb as never);
      return qb;
    }

    it('returns paginated items with seller name flattened', async () => {
      const row = {
        ...mockListing,
        seller: { fullName: 'Yusuf Haddad' },
        deletedAt: null,
      } as unknown as Listing;
      makeQb([row], 1);

      const result = await service.findForAdmin({});

      expect(result.items[0]).toMatchObject({
        id: mockListing.id,
        sellerName: 'Yusuf Haddad',
      });
      expect(result.total).toBe(1);
    });

    it('filters by status (skips when "all")', async () => {
      const qb = makeQb([], 0);

      await service.findForAdmin({ status: ListingStatus.FLAGGED });
      expect(qb.andWhere).toHaveBeenCalledWith('listing.status = :status', {
        status: ListingStatus.FLAGGED,
      });

      qb.andWhere.mockClear();
      await service.findForAdmin({ status: 'all' });
      expect(qb.andWhere).not.toHaveBeenCalledWith(
        'listing.status = :status',
        expect.anything(),
      );
    });

    it('applies free-text search across title and seller name', async () => {
      const qb = makeQb([], 0);
      await service.findForAdmin({ q: 'Awassi' });
      expect(qb.andWhere).toHaveBeenCalledWith(
        '(listing.title ILIKE :q OR seller.fullName ILIKE :q)',
        { q: '%Awassi%' },
      );
    });

    it('opts into soft-deleted rows when includeDeleted=true', async () => {
      const qb = makeQb([], 0);
      await service.findForAdmin({ includeDeleted: true });
      expect(qb.withDeleted).toHaveBeenCalled();
    });

    it('caps pageSize at 100', async () => {
      const qb = makeQb([], 0);
      await service.findForAdmin({ pageSize: 500 });
      expect(qb.take).toHaveBeenCalledWith(100);
    });
  });

  describe('findByIdForAdmin', () => {
    it('returns listing including soft-deleted rows', async () => {
      const listing = { ...mockListing } as Listing;
      repository.findOne.mockResolvedValue(listing);

      const result = await service.findByIdForAdmin('listing-uuid-1');

      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'listing-uuid-1' },
        relations: ['seller'],
        withDeleted: true,
      });
      expect(result).toEqual(listing);
    });

    it('throws NotFoundException when missing', async () => {
      repository.findOne.mockResolvedValue(null);
      await expect(service.findByIdForAdmin('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('setFlag', () => {
    it('flags an active listing', async () => {
      repository.findOne.mockResolvedValue({
        ...mockListing,
        status: ListingStatus.ACTIVE,
      } as Listing);
      repository.save.mockImplementation(async (l) => l as Listing);

      const result = await service.setFlag('listing-uuid-1', true);

      expect(result.status).toBe(ListingStatus.FLAGGED);
    });

    it('refuses to flag a sold listing', async () => {
      repository.findOne.mockResolvedValue({
        ...mockListing,
        status: ListingStatus.SOLD,
      } as Listing);

      await expect(
        service.setFlag('listing-uuid-1', true),
      ).rejects.toThrow(/Cannot flag a sold/);
    });

    it('unflags a flagged listing back to active', async () => {
      repository.findOne.mockResolvedValue({
        ...mockListing,
        status: ListingStatus.FLAGGED,
      } as Listing);
      repository.save.mockImplementation(async (l) => l as Listing);

      const result = await service.setFlag('listing-uuid-1', false);

      expect(result.status).toBe(ListingStatus.ACTIVE);
    });

    it('refuses to unflag a non-flagged listing', async () => {
      repository.findOne.mockResolvedValue({
        ...mockListing,
        status: ListingStatus.ACTIVE,
      } as Listing);

      await expect(
        service.setFlag('listing-uuid-1', false),
      ).rejects.toThrow(/not flagged/);
    });

    it('throws NotFoundException when listing missing', async () => {
      repository.findOne.mockResolvedValue(null);
      await expect(service.setFlag('missing', true)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('removeByAdmin', () => {
    it('soft-deletes regardless of seller', async () => {
      repository.findOne.mockResolvedValue({
        ...mockListing,
        sellerId: 'someone-else',
      } as Listing);
      repository.softDelete.mockResolvedValue({ affected: 1 } as never);

      const result = await service.removeByAdmin('listing-uuid-1');

      expect(repository.softDelete).toHaveBeenCalledWith('listing-uuid-1');
      expect(result).toEqual({ message: 'Listing removed' });
    });

    it('throws NotFoundException when listing missing', async () => {
      repository.findOne.mockResolvedValue(null);
      await expect(service.removeByAdmin('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
