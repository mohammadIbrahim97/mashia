import { api } from '../services/api';
import { useListings } from './listings.store';
jest.mock('../services/api', () => ({ api: { get: jest.fn() }, unwrap: (r: { data: { data: unknown } }) => r.data.data, errorMessage: (_: unknown, fallback: string) => fallback }));
beforeEach(() => {
  jest.clearAllMocks();
  useListings.setState({ feed: [], feedTotal: 0, feedPage: 1, feedLoading: false, feedError: null, myListings: [], myListingsPage: 1, myListingsLoading: false });
});
it('appends feed pages and retries a failed page without losing prior records', async () => {
  (api.get as jest.Mock).mockResolvedValueOnce({ data: { data: { data: [{ id: 'first' }], total: 2 } } });
  await useListings.getState().loadFeed(true);
  (api.get as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  await useListings.getState().loadFeed();
  expect(useListings.getState()).toEqual(expect.objectContaining({ feed: [{ id: 'first' }], feedPage: 2, feedLoading: false, feedError: expect.any(String) }));
  (api.get as jest.Mock).mockResolvedValueOnce({ data: { data: { data: [{ id: 'second' }], total: 2 } } });
  await useListings.getState().loadFeed();
  expect(useListings.getState().feed).toEqual([{ id: 'first' }, { id: 'second' }]);
  expect(useListings.getState().feedError).toBeNull();
});
it('unwraps and appends own listings', async () => {
  (api.get as jest.Mock).mockResolvedValueOnce({ data: { data: { data: [{ id: 'first' }], total: 2 } } });
  await useListings.getState().loadMyListings(true);
  (api.get as jest.Mock).mockResolvedValueOnce({ data: { data: { data: [{ id: 'second' }], total: 2 } } });
  await useListings.getState().loadMyListings();
  expect(useListings.getState().myListings).toEqual([{ id: 'first' }, { id: 'second' }]);
  expect(api.get).toHaveBeenLastCalledWith('/listings/mine', { params: { page: 2, limit: 20 } });
});
