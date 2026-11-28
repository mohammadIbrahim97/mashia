import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { OrderDetailScreen } from './OrderDetailScreen';
import { useOrders } from '../../store/orders.store';
import { paymentsService } from '../../services/payments.service';

jest.mock('@react-navigation/native', () => ({ useFocusEffect: (cb: () => void) => jest.requireActual('react').useEffect(cb, [cb]) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../hooks/useAuth', () => ({ useAuth: (selector: (s: unknown) => unknown) => selector({ user: { id: 'buyer', role: 'buyer' } }) }));
jest.mock('../../components', () => {
  const { Text, Pressable } = jest.requireActual('react-native');
  return {
    AppBar: ({ title }: { title: string }) => <Text>{title}</Text>,
    Icon: () => null,
    Overline: Text,
    Button: ({ children, onPress, disabled, loading }: any) => <Pressable accessibilityRole="button" disabled={disabled || loading} onPress={onPress}><Text>{children}</Text></Pressable>,
  };
});
jest.mock('../../services/payments.service', () => ({ paymentsService: { getByOrder: jest.fn(), release: jest.fn() } }));
jest.mock('../../services/api', () => ({ api: {}, errorMessage: (_: unknown, fallback: string) => fallback }));

const detail = {
  id: 'order', status: 'in_transit', quantity: 2, unitPrice: 100, currency: 'SAR', totalPrice: 200,
  commissionRate: 5, commissionAmount: 10, deliveryCountry: 'SA', deliveryCity: 'Riyadh', deliveryAddress: 'Street',
  createdAt: '2026-01-01', updatedAt: '2026-01-01', myRole: 'buyer', listing: null,
  buyer: { id: 'buyer', fullName: 'Buyer', phone: '+9661' }, seller: { id: 'seller', fullName: 'Seller', phone: '+9662' },
} as const;
const navigation = { goBack: jest.fn(), navigate: jest.fn() };
const updateStatus = jest.fn();
const loadDetail = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  useOrders.setState({ selected: { ...detail }, detailLoading: false, detailError: null, updateStatus, loadDetail });
  (paymentsService.getByOrder as jest.Mock).mockResolvedValue({ id: 'payment', orderId: 'order', method: 'bank_transfer', escrowStatus: 'held', amount: 200, currency: 'SAR' });
});

it('confirms in-transit delivery using the legal status and displays actual 5% commission', async () => {
  const screen = render(<OrderDetailScreen navigation={navigation as any} route={{ params: { orderId: 'order' } } as any} />);
  expect(screen.getByText('SAR 10 (5.0%)')).toBeTruthy();
  fireEvent.press(screen.getByText('Confirm Delivery'));
  await waitFor(() => expect(updateStatus).toHaveBeenCalledWith('order', 'delivered'));
});

it('releases escrow for a delivered order instead of PATCH completed', async () => {
  useOrders.setState({ selected: { ...detail, status: 'delivered' } });
  const screen = render(<OrderDetailScreen navigation={navigation as any} route={{ params: { orderId: 'order' } } as any} />);
  await waitFor(() => expect(screen.getByText('Release Payment')).toBeTruthy());
  fireEvent.press(screen.getByText('Release Payment'));
  await waitFor(() => expect(paymentsService.release).toHaveBeenCalledWith('payment'));
  expect(updateStatus).not.toHaveBeenCalledWith('order', 'completed');
});

it('shows API action failures instead of rejecting without feedback', async () => {
  updateStatus.mockRejectedValueOnce(new Error('offline'));
  const screen = render(<OrderDetailScreen navigation={navigation as any} route={{ params: { orderId: 'order' } } as any} />);
  fireEvent.press(screen.getByText('Confirm Delivery'));
  await waitFor(() => expect(screen.getByText('Could not update order. Please try again.')).toBeTruthy());
});

it('lets the seller ship a paid order and blocks buyer-only actions', async () => {
  useOrders.setState({ selected: { ...detail, status: 'paid', myRole: 'seller' } });
  const screen = render(<OrderDetailScreen navigation={navigation as any} route={{ params: { orderId: 'order' } } as any} />);
  fireEvent.press(screen.getByText('Mark as Shipped'));
  await waitFor(() => expect(updateStatus).toHaveBeenCalledWith('order', 'in_transit'));
  expect(screen.queryByText('Confirm Delivery')).toBeNull();
});

it('does not expose buyer or seller actions to a broker', async () => {
  useOrders.setState({ selected: { ...detail, status: 'paid', myRole: 'broker' } });
  const screen = render(<OrderDetailScreen navigation={navigation as any} route={{ params: { orderId: 'order' } } as any} />);
  await act(async () => {});
  expect(screen.queryByText('Mark as Shipped')).toBeNull();
  expect(screen.queryByText('Open Dispute')).toBeNull();
});


it('ignores a delayed payment response from the previous order before releasing funds', async () => {
  let finishPrevious!: (payment: unknown) => void;
  (paymentsService.getByOrder as jest.Mock)
    .mockImplementationOnce(() => new Promise(resolve => { finishPrevious = resolve; }))
    .mockResolvedValueOnce({ id: 'second-payment', orderId: 'second-order', method: 'bank_transfer', escrowStatus: 'held', amount: 200, currency: 'SAR' });
  useOrders.setState({ selected: { ...detail, status: 'delivered' } });
  const screen = render(<OrderDetailScreen navigation={navigation as any} route={{ params: { orderId: 'order' } } as any} />);
  await act(async () => {
    useOrders.setState({ selected: { ...detail, id: 'second-order', status: 'delivered' } });
    screen.rerender(<OrderDetailScreen navigation={navigation as any} route={{ params: { orderId: 'second-order' } } as any} />);
  });
  await waitFor(() => expect(screen.getByText('Release Payment')).toBeTruthy());
  await act(async () => { finishPrevious({ id: 'previous-payment', orderId: 'order', method: 'bank_transfer', escrowStatus: 'held', amount: 200, currency: 'SAR' }); });
  fireEvent.press(screen.getByText('Release Payment'));
  await waitFor(() => expect(paymentsService.release).toHaveBeenCalledWith('second-payment'));
  expect(paymentsService.release).not.toHaveBeenCalledWith('previous-payment');
});
