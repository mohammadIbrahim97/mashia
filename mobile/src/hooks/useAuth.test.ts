import { useAuth } from './useAuth';
import { loadTokens } from '../services/api';
import { authService } from '../services/auth.service';
jest.mock('../services/api', () => ({ loadTokens: jest.fn(), onSessionExpired: jest.fn(), isApiError: (e: any) => !!e?.response, errorMessage: (_: unknown, fallback: string) => fallback }));
jest.mock('../services/auth.service', () => ({ authService: { fetchMe: jest.fn(), signOut: jest.fn() } }));
beforeEach(() => {
  jest.clearAllMocks();
  (loadTokens as jest.Mock).mockResolvedValue({ accessToken: 'expired', refreshToken: 'still-valid' });
  useAuth.setState({ status: 'unauthenticated', user: null });
});
it('retains valid stored tokens and offers retry after a transient hydration failure', async () => {
  (authService.fetchMe as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  await useAuth.getState().hydrate();
  expect(authService.signOut).not.toHaveBeenCalled();
  expect(useAuth.getState().status).toBe('error');
  (authService.fetchMe as jest.Mock).mockResolvedValueOnce({ id: 'buyer' });
  await useAuth.getState().hydrate();
  expect(useAuth.getState().status).toBe('authenticated');
});
it('does not resurrect an auth session if hydration completes after sign out', async () => {
  let resolve!: (u: unknown) => void;
  (authService.fetchMe as jest.Mock).mockImplementation(() => new Promise(r => { resolve = r; }));
  const hydration = useAuth.getState().hydrate();
  await Promise.resolve();
  await useAuth.getState().signOut();
  resolve({ id: 'buyer' });
  await hydration;
  expect(useAuth.getState().status).toBe('unauthenticated');
});
