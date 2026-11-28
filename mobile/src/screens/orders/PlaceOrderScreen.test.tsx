import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { PlaceOrderScreen } from './PlaceOrderScreen';
import { ordersService } from '../../services/orders.service';
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../components', () => {
  const { Text, Pressable } = jest.requireActual('react-native');
  return { AppBar: ({ title }: { title: string }) => <Text>{title}</Text>, Icon: () => null, Overline: Text,
    Button: ({ children, onPress, disabled, loading }: any) => <Pressable disabled={disabled || loading} onPress={onPress}><Text>{children}</Text></Pressable> };
});
jest.mock('../../services/orders.service', () => ({ ordersService: { create: jest.fn() } }));
jest.mock('../../services/api', () => ({ errorMessage: (_: unknown, fallback: string) => fallback }));
it('sends the backend DTO fields and navigates only after creation succeeds', async () => {
  const navigation = { navigate: jest.fn(), goBack: jest.fn() };
  (ordersService.create as jest.Mock).mockResolvedValue({ id: 'new-order' });
  const screen = render(<PlaceOrderScreen navigation={navigation as any} route={{ params: { listingId: 'listing', pricePerHead: 100, currency: 'SAR' } } as any} />);
  fireEvent.changeText(screen.getByLabelText('Delivery country'), 'SA');
  fireEvent.changeText(screen.getByLabelText('Delivery city'), 'Riyadh');
  fireEvent.changeText(screen.getByLabelText('Delivery address'), 'Road 1');
  fireEvent.press(screen.getAllByText('Place Order').slice(-1)[0]);
  await waitFor(() => expect(ordersService.create).toHaveBeenCalledWith({ listingId: 'listing', quantity: 1, unitPrice: 100, deliveryCountry: 'SA', deliveryCity: 'Riyadh', deliveryAddress: 'Road 1' }));
  expect(navigation.navigate).toHaveBeenCalledWith('OrderConfirmation', { orderId: 'new-order' });
});
