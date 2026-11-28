import { create } from 'zustand';
import { errorMessage } from '../services/api';
import { OrderListItem, OrderDetail, ordersService } from '../services/orders.service';

type OrdersState = {
  orders: OrderListItem[];
  ordersTotal: number;
  ordersPage: number;
  loading: boolean;
  error: string | null;
  loadOrders: (reset?: boolean) => Promise<void>;

  selected: OrderDetail | null;
  detailLoading: boolean;
  detailError: string | null;
  loadDetail: (id: string) => Promise<void>;

  updateStatus: (id: string, status: string) => Promise<void>;
};

export const useOrders = create<OrdersState>((set, get) => ({
  orders: [],
  ordersTotal: 0,
  ordersPage: 1,
  loading: false,
  error: null,

  async loadOrders(reset = false) {
    const { ordersPage, loading } = get();
    if (loading) return;
    const page = reset ? 1 : ordersPage;
    set({ loading: true, error: null });
    try {
      const result = await ordersService.list(page);
      set((s) => ({
        orders: reset ? result.items : [...s.orders, ...result.items],
        ordersTotal: result.total,
        ordersPage: page + 1,
        loading: false,
      }));
    } catch (err) {
      set({ loading: false, error: errorMessage(err, 'Could not load orders. Please try again.') });
    }
  },

  selected: null,
  detailLoading: false,
  detailError: null,

  async loadDetail(id: string) {
    set({ detailLoading: true, detailError: null, selected: null });
    try {
      const detail = await ordersService.getById(id);
      set({ selected: detail, detailLoading: false });
    } catch (err) {
      set({ detailLoading: false, detailError: errorMessage(err, 'Could not load order. Please try again.') });
    }
  },

  async updateStatus(id: string, status: string) {
    const order = await ordersService.updateStatus(id, status);
    set((s) => ({
      orders: s.orders.map((o) => (o.id === id ? { ...o, status: order.status } : o)),
      selected:
        s.selected?.id === id ? { ...s.selected, status: order.status } : s.selected,
    }));
  },
}));
