import React, { useCallback } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppBar, Chip, ChipKind } from '@components/index';
import { OrdersStackParamList } from '@navigation/types';
import { OrderListItem } from '@services/orders.service';
import { useOrders } from '@store/orders.store';
import { colors, fonts, spacing, type } from '@theme/index';

type Props = NativeStackScreenProps<OrdersStackParamList, 'MyOrders'>;

function statusChipKind(status: string): ChipKind {
  switch (status) {
    case 'accepted':
    case 'delivered':
    case 'completed':
      return 'verified';
    case 'paid':
    case 'in_transit':
      return 'info';
    case 'disputed':
      return 'flagged';
    case 'cancelled':
      return 'neutral';
    default:
      return 'pending';
  }
}

function statusLabel(status: string): string {
  return status.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export function MyOrdersScreen({ navigation }: Props) {
  const orders = useOrders((s) => s.orders);
  const error = useOrders((s) => s.error);
  const ordersTotal = useOrders((s) => s.ordersTotal);
  const loading = useOrders((s) => s.loading);
  const loadOrders = useOrders((s) => s.loadOrders);

  useFocusEffect(useCallback(() => {
    loadOrders(true);
  }, [loadOrders]));

  const onRefresh = useCallback(() => {
    loadOrders(true);
  }, [loadOrders]);

  const renderItem = useCallback(({ item }: { item: OrderListItem }) => (
    <Pressable
      style={styles.card}
      onPress={() => navigation.navigate('OrderDetail', { orderId: item.id })}
    >
      <View style={styles.cardTop}>
        <Text style={styles.orderId}>#{item.id.slice(0, 8).toUpperCase()}</Text>
        <Chip kind={statusChipKind(item.status)}>{statusLabel(item.status)}</Chip>
      </View>
      <View style={styles.cardBottom}>
        <Text style={styles.qty}>
          {item.quantity} head ·{' '}
          <Text style={styles.price}>
            {item.currency} {item.totalPrice.toLocaleString()}
          </Text>
        </Text>
        <Text style={styles.date}>{formatDate(item.createdAt)}</Text>
      </View>
    </Pressable>
  ), [navigation]);

  const ListEmpty = () => (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>No orders yet</Text>
      <Text style={styles.emptySub}>Orders you place or receive will appear here.</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <AppBar title="My Orders" />
      {error ? <Pressable accessibilityRole="button" onPress={onRefresh} style={styles.empty}>
        <Text style={styles.emptySub}>{error}</Text><Text style={styles.emptySub}>Tap to retry</Text>
      </Pressable> : null}
      {loading && orders.length === 0 ? (
        <View style={styles.loader}>
          <ActivityIndicator color={colors.mashia[600]} />
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(o) => o.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ListEmptyComponent={error ? null : ListEmpty}
          refreshing={loading}
          onEndReached={() => {
            if (!loading && !error && orders.length < ordersTotal) loadOrders();
          }}
          onEndReachedThreshold={0.3}
          onRefresh={onRefresh}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: spacing[5], flexGrow: 1 },
  separator: { height: spacing[3] },
  card: {
    backgroundColor: colors.parchment,
    borderRadius: 8,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing[2],
  },
  orderId: {
    ...type.mono,
    color: colors.ink,
  },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  qty: {
    ...type.caption,
    color: colors.muted,
  },
  price: {
    color: colors.ink,
    fontWeight: '600',
  },
  date: {
    ...type.caption,
    color: colors.muted,
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing[5],
  },
  emptyTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.ink,
    marginBottom: spacing[2],
  },
  emptySub: {
    ...type.body,
    color: colors.muted,
    textAlign: 'center',
  },
});
