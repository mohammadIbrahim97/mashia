import { api, unwrap } from './api';

export type Order = {
  id: string;
  listingId: string | null;
  buyerId: string;
  sellerId: string;
  quantity: number;
  unitPrice: number;
  currency: string;
  totalPrice: number;
  commissionRate: number;
  commissionAmount: number;
  status: string;
  deliveryAddress: string;
  deliveryCountry: string;
  deliveryCity: string;
  createdAt: string;
  updatedAt: string;
};

export type OrderParty = {
  id: string;
  fullName: string;
  phone: string;
};

export type OrderRole = 'buyer' | 'seller' | 'broker';

export type OrderListItem = Pick<Order, 'id' | 'status' | 'quantity' | 'unitPrice' | 'currency' | 'totalPrice' | 'createdAt'> & {
  myRole: OrderRole;
  listing: { id: string; title: string; primaryImage: string | null } | null;
  counterparty: { id: string; fullName: string };
};

export type OrderDetail = Omit<Order, 'listingId' | 'buyerId' | 'sellerId'> & {
  myRole: OrderRole;
  listing: { id: string; title: string; breed: string; images: string[] } | null;
  buyer: OrderParty;
  seller: OrderParty;
};

export type CreateOrderPayload = {
  listingId: string;
  quantity: number;
  unitPrice: number;
  deliveryCountry: string;
  deliveryCity: string;
  deliveryAddress: string;
};

export const ordersService = {
  async create(payload: CreateOrderPayload): Promise<Order> {
    const res = await api.post('/orders', payload);
    return unwrap<Order>(res);
  },

  async list(page = 1, pageSize = 20): Promise<{ items: OrderListItem[]; total: number; page: number; pageSize: number; totalPages: number }> {
    const res = await api.get('/orders', { params: { page, pageSize } });
    return unwrap(res);
  },

  async getById(id: string): Promise<OrderDetail> {
    const res = await api.get(`/orders/${id}`);
    return unwrap<OrderDetail>(res);
  },

  async updateStatus(id: string, status: string): Promise<Order> {
    const res = await api.patch(`/orders/${id}/status`, { status });
    return unwrap<Order>(res);
  },
};
