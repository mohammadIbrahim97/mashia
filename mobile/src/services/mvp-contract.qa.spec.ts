import { api } from './api';
import { listingsService } from './listings.service';
import { useListings } from '../store/listings.store';
import { useOrders } from '../store/orders.store';

jest.mock('./api', () => ({
  api: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
  unwrap: (res: { data: { data: unknown } }) => res.data.data,
  errorMessage: (_err: unknown, fallback: string) => fallback,
}));

describe('MVP real API contract regressions (independent QA)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useListings.setState({ feed: [], feedPage: 1, feedTotal: 0, feedLoading: false });
    useOrders.setState({ orders: [], ordersPage: 1, ordersTotal: 0, loading: false });
  });

  it('unwraps the nested listing page before returning records', async () => {
    const listing = { id: 'listing-id', title: 'Awassi sheep' };
    const page = { data: [listing], total: 1, page: 1, limit: 20 };
    (api.get as jest.Mock).mockResolvedValue({ data: { statusCode: 200, data: page } });
    expect(await listingsService.search()).toEqual(page);
  });

  it('loads listing arrays into feed state using the server response envelope', async () => {
    const listing = { id: 'listing-id', title: 'Awassi sheep' };
    (api.get as jest.Mock).mockResolvedValue({
      data: { statusCode: 200, data: { data: [listing], total: 1, page: 1, limit: 20 } },
    });
    await useListings.getState().loadFeed(true);
    expect(useListings.getState().feed).toEqual([listing]);
    expect(useListings.getState().feedTotal).toBe(1);
  });

  it('loads the order items page using pageSize rather than rejected limit', async () => {
    const order = { id: 'order-id', status: 'pending', myRole: 'buyer' };
    (api.get as jest.Mock).mockImplementation(async (path, options) => {
      if (path === '/orders' && options?.params?.limit !== undefined) {
        throw new Error('Validation failed: property limit should not exist');
      }
      return { data: { statusCode: 200, data: {
        items: [order], total: 1, page: 1, pageSize: 20, totalPages: 1,
      } } };
    });
    await useOrders.getState().loadOrders(true);
    expect(useOrders.getState().orders).toEqual([order]);
    expect(useOrders.getState().ordersTotal).toBe(1);
  });
});
