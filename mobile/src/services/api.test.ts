import { AxiosError } from 'axios';
import axios from 'axios';
import * as Keychain from 'react-native-keychain';
import { api, loadTokens, setTokens } from './api';

jest.mock('react-native-keychain', () => ({ getGenericPassword: jest.fn().mockResolvedValue(false), setGenericPassword: jest.fn().mockResolvedValue(true), resetGenericPassword: jest.fn().mockResolvedValue(true) }));
const refreshSpy = jest.spyOn(axios, 'post');
const success = (config: any, data: unknown = {}) => ({ config, data, status: 200, statusText: 'OK', headers: {} });
const unauthorized = (config: any) => Promise.reject(new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, { ...success(config), status: 401 }));

beforeEach(async () => { jest.clearAllMocks(); await setTokens({ accessToken: 'old-access', refreshToken: 'refresh' }); });
afterAll(() => refreshSpy.mockRestore());
it('coordinates concurrent protected 401s, persists rotated tokens and retries once', async () => {
  refreshSpy.mockImplementation(async () => ({ data: { statusCode: 200, data: { accessToken: 'new-access', refreshToken: 'new-refresh' } } }));
  api.defaults.adapter = async (config) => config.headers.Authorization === 'Bearer new-access' ? success(config, 'protected-data') : unauthorized(config);
  const responses = await Promise.all([api.get('/users/me'), api.get('/orders')]);
  expect(responses.map(r => r.data)).toEqual(['protected-data', 'protected-data']);
  expect(refreshSpy).toHaveBeenCalledTimes(1);
  expect(await loadTokens()).toEqual({ accessToken: 'new-access', refreshToken: 'new-refresh' });
  expect(Keychain.setGenericPassword).toHaveBeenCalledWith('jwt', JSON.stringify({ accessToken: 'new-access', refreshToken: 'new-refresh' }), expect.any(Object));
});
it('clears terminally rejected refresh credentials without looping', async () => {
  refreshSpy.mockRejectedValue(new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', undefined, undefined, { status: 401 } as any));
  api.defaults.adapter = unauthorized;
  await expect(api.get('/users/me')).rejects.toBeTruthy();
  expect(refreshSpy).toHaveBeenCalledTimes(1);
  expect(await loadTokens()).toBeNull();
  expect(Keychain.resetGenericPassword).toHaveBeenCalled();
});
it('does not refresh for an invalid login OTP', async () => {
  api.defaults.adapter = unauthorized;
  await expect(api.post('/auth/login', { code: '000000' })).rejects.toBeTruthy();
  expect(refreshSpy).not.toHaveBeenCalled();
});
it('never loops if the retried access token is rejected', async () => {
  refreshSpy.mockResolvedValue({ data: { data: { accessToken: 'new-access', refreshToken: 'new-refresh' } } });
  api.defaults.adapter = unauthorized;
  await expect(api.get('/users/me')).rejects.toBeTruthy();
  expect(refreshSpy).toHaveBeenCalledTimes(1);
  expect(await loadTokens()).toBeNull();
});

it('retains refresh credentials if renewal fails because of a transient network error', async () => {
  refreshSpy.mockRejectedValueOnce(new AxiosError('Network Error', 'ERR_NETWORK'));
  api.defaults.adapter = unauthorized;
  await expect(api.get('/users/me')).rejects.toBeTruthy();
  expect(await loadTokens()).toEqual({ accessToken: 'old-access', refreshToken: 'refresh' });
  expect(Keychain.resetGenericPassword).not.toHaveBeenCalled();
});

it('does not restore tokens if sign-out occurs while renewal is in flight', async () => {
  let finish!: (response: unknown) => void;
  refreshSpy.mockImplementationOnce(() => new Promise(r => { finish = r; }));
  api.defaults.adapter = unauthorized;
  const pending = api.get('/users/me');
  const rejected = expect(pending).rejects.toBeTruthy();
  while (!finish) await new Promise(r => setTimeout(r, 0));
  await setTokens(null);
  finish({ data: { data: { accessToken: 'new-access', refreshToken: 'new-refresh' } } });
  await rejected;
  expect(await loadTokens()).toBeNull();
});
