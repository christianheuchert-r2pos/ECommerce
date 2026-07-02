export interface Category {
  id: number;
  name: string;
  slug: string;
  position: number;
}

export interface Media {
  id: number;
  productId: number;
  kind: 'image' | 'video';
  url: string;
  position: number;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  description: string;
  priceCents: number;
  currency: string;
  stock: number;
  categoryId: number | null;
  active: boolean;
  featured: boolean;
  thumbnail?: string;
  media?: Media[];
  createdAt: string;
  updatedAt: string;
}

export interface ProductPage {
  items: Product[];
  total: number;
  page: number;
  limit: number;
}

export interface OrderItem {
  id: number;
  productId: number | null;
  name: string;
  priceCents: number;
  quantity: number;
}

export type OrderStatus = 'pending' | 'paid' | 'failed' | 'shipped' | 'cancelled';

export interface Order {
  id: number;
  token: string;
  email: string;
  name: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  postalCode: string;
  country: string;
  totalCents: number;
  currency: string;
  status: OrderStatus;
  items?: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface Admin {
  id: number;
  email: string;
}

export interface CartLine {
  productId: number;
  name: string;
  slug: string;
  priceCents: number;
  currency: string;
  thumbnail?: string;
  quantity: number;
}

export interface CheckoutPayload {
  items: { productId: number; quantity: number }[];
  email: string;
  name: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  postalCode: string;
  country: string;
}

export interface CheckoutResponse {
  checkoutUrl: string;
  orderToken: string;
}

export interface ProductInput {
  name: string;
  description: string;
  priceCents: number;
  stock: number;
  categoryId: number | null;
  active: boolean;
  featured: boolean;
}
