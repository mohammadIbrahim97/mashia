import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { KycUploadScreen } from './KycUploadScreen';
import { kycService } from '../../services/kyc.service';

let mockRole = 'buyer';
jest.mock('../../hooks/useAuth', () => ({ useAuth: (selector: (s: unknown) => unknown) => selector({ user: { role: mockRole } }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../components', () => {
  const { Text, Pressable } = jest.requireActual('react-native');
  return {
    AppBar: ({ title }: { title: string }) => <Text>{title}</Text>, Icon: () => null, Overline: Text, Chip: Text,
    Button: ({ children, onPress, disabled, loading }: any) => <Pressable disabled={disabled || loading} onPress={onPress}><Text>{children}</Text></Pressable>,
  };
});
jest.mock('react-native-image-picker', () => ({ launchImageLibrary: (_: unknown, cb: (response: unknown) => void) => cb({ assets: [{ uri: 'file://id.jpg', type: 'image/jpeg', fileName: 'id.jpg' }] }), launchCamera: jest.fn() }));
jest.mock('../../services/kyc.service', () => ({ kycService: { getStatus: jest.fn(), submit: jest.fn() } }));
jest.mock('../../services/api', () => ({ errorMessage: (_: unknown, fallback: string) => fallback }));
const navigation = { goBack: jest.fn() };
beforeEach(() => {
  jest.clearAllMocks(); mockRole = 'buyer';
  (kycService.getStatus as jest.Mock).mockResolvedValue({ kycStatus: 'pending', submitted: false, documents: {}, submittedAt: null });
  (kycService.submit as jest.Mock).mockResolvedValue({ kycStatus: 'pending', submitted: true });
});
it('lets an unsubmitted buyer send only ID then shows pending review', async () => {
  const screen = render(<KycUploadScreen navigation={navigation as any} route={{} as any} />);
  await waitFor(() => expect(screen.getByText(/National ID Photo/)).toBeTruthy());
  expect(screen.queryByText(/Selfie/)).toBeNull();
  await act(async () => { fireEvent.press(screen.getByText('Gallery')); });
  fireEvent.press(screen.getByText('Submit documents'));
  await waitFor(() => expect(kycService.submit).toHaveBeenCalledWith({ nationalId: { uri: 'file://id.jpg', type: 'image/jpeg', name: 'id.jpg' } }));
  await waitFor(() => expect(screen.getByText('Pending review')).toBeTruthy());
});
it.each(['seller', 'broker'])('requires selfie for %s', async (role) => {
  mockRole = role;
  const screen = render(<KycUploadScreen navigation={navigation as any} route={{} as any} />);
  await waitFor(() => expect(screen.getByText(/Selfie/)).toBeTruthy());
  await act(async () => { fireEvent.press(screen.getAllByText('Gallery')[0]); });
  fireEvent.press(screen.getByText('Submit documents'));
  expect(kycService.submit).not.toHaveBeenCalled();
  await act(async () => { fireEvent.press(screen.getAllByText('Gallery')[1]); });
  fireEvent.press(screen.getByText('Submit documents'));
  await waitFor(() => expect(kycService.submit).toHaveBeenCalledWith(expect.objectContaining({ nationalId: expect.any(Object), selfie: expect.any(Object) })));
});
it.each([['pending', 'Pending review'], ['verified', 'Verified']])('renders submitted %s server state', async (status, label) => {
  (kycService.getStatus as jest.Mock).mockResolvedValue({ kycStatus: status, submitted: true });
  const screen = render(<KycUploadScreen navigation={navigation as any} route={{} as any} />);
  await waitFor(() => expect(screen.getByText(label)).toBeTruthy());
  expect(screen.queryByText('Submit documents')).toBeNull();
});
