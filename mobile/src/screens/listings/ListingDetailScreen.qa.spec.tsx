import React from 'react';
import { render } from '@testing-library/react-native';
import { ListingDetailScreen } from './ListingDetailScreen';

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../hooks/useAuth', () => ({ useAuth: (selector: (s: unknown) => unknown) => selector({ user: { id: 'buyer' } }) }));
jest.mock('../../services/api', () => ({ errorMessage: (_err: unknown, fallback: string) => fallback }));
jest.mock('../../services/messaging.service', () => ({ messagingService: {} }));
jest.mock('../../components', () => {
  const { Text } = jest.requireActual('react-native');
  return { AppBar: ({ title }: { title: string }) => <Text>{title}</Text>, Button: Text, Chip: Text, Icon: () => null };
});
jest.mock('../../store/listings.store', () => ({
  useListings: (selector: (s: unknown) => unknown) => selector({
    detailLoading: false,
    loadDetail: jest.fn(),
    selected: {
      id: 'listing', sellerId: 'seller', title: 'Awassi sheep', breed: 'awassi',
      quantity: 2, pricePerHead: 1200, currency: 'SAR', ageMonths: 12, weightKg: 45,
      healthStatus: 'unchecked', originCountry: 'SY', originCity: 'Damascus',
      images: [], certificateId: null, description: null,
      // PublicListingDetail deliberately exposes only these two seller fields.
      seller: { id: 'seller', fullName: 'Seller Name' },
    },
  }),
}));

it('renders the actual public seller projection without requiring private profile fields', () => {
  const screen = render(<ListingDetailScreen
    navigation={{ navigate: jest.fn(), goBack: jest.fn() } as any}
    route={{ params: { listingId: 'listing' } } as any}
  />);
  expect(screen.getByText('Seller Name')).toBeTruthy();
  expect(screen.getByText('Place Order')).toBeTruthy();
});
