import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  Admin,
  Category,
  CheckoutPayload,
  CheckoutResponse,
  Media,
  Order,
  OrderStatus,
  Product,
  ProductInput,
  ProductPage,
} from './models';

export interface ProductQuery {
  search?: string;
  category?: string;
  sort?: string;
  featured?: boolean;
  page?: number;
  limit?: number;
}

/** Typed client for every backend route. Uses relative URLs so it works
 *  behind the dev proxy and same-origin in production. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);

  // --- Public shop ---

  listProducts(query: ProductQuery = {}): Observable<ProductPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return this.http.get<ProductPage>('/api/products', { params });
  }

  getProduct(slug: string): Observable<Product> {
    return this.http.get<Product>(`/api/products/${encodeURIComponent(slug)}`);
  }

  listCategories(): Observable<Category[]> {
    return this.http.get<Category[]>('/api/categories');
  }

  checkout(payload: CheckoutPayload): Observable<CheckoutResponse> {
    return this.http.post<CheckoutResponse>('/api/checkout', payload);
  }

  getOrder(token: string): Observable<Order> {
    return this.http.get<Order>(`/api/orders/${encodeURIComponent(token)}`);
  }

  // --- Admin ---

  login(email: string, password: string): Observable<{ token: string; admin: Admin }> {
    return this.http.post<{ token: string; admin: Admin }>('/api/admin/login', { email, password });
  }

  me(): Observable<Admin> {
    return this.http.get<Admin>('/api/admin/me');
  }

  adminListProducts(search = ''): Observable<Product[]> {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    return this.http.get<Product[]>('/api/admin/products', { params });
  }

  adminGetProduct(id: number): Observable<Product> {
    return this.http.get<Product>(`/api/admin/products/${id}`);
  }

  adminCreateProduct(input: ProductInput): Observable<Product> {
    return this.http.post<Product>('/api/admin/products', input);
  }

  adminUpdateProduct(id: number, input: ProductInput): Observable<Product> {
    return this.http.put<Product>(`/api/admin/products/${id}`, input);
  }

  adminDeleteProduct(id: number): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`/api/admin/products/${id}`);
  }

  adminUploadMedia(productId: number, file: File): Observable<Media> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<Media>(`/api/admin/products/${productId}/media`, form);
  }

  adminAddMediaUrl(productId: number, url: string, kind: 'image' | 'video'): Observable<Media> {
    return this.http.post<Media>(`/api/admin/products/${productId}/media`, { url, kind });
  }

  adminReorderMedia(productId: number, mediaIds: number[]): Observable<Media[]> {
    return this.http.put<Media[]>(`/api/admin/products/${productId}/media/order`, { mediaIds });
  }

  adminDeleteMedia(mediaId: number): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`/api/admin/media/${mediaId}`);
  }

  adminCreateCategory(name: string, position: number): Observable<Category> {
    return this.http.post<Category>('/api/admin/categories', { name, position });
  }

  adminUpdateCategory(id: number, name: string, position: number): Observable<Category> {
    return this.http.put<Category>(`/api/admin/categories/${id}`, { name, position });
  }

  adminDeleteCategory(id: number): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`/api/admin/categories/${id}`);
  }

  adminListOrders(status = ''): Observable<Order[]> {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    return this.http.get<Order[]>('/api/admin/orders', { params });
  }

  adminGetOrder(id: number): Observable<Order> {
    return this.http.get<Order>(`/api/admin/orders/${id}`);
  }

  adminUpdateOrderStatus(id: number, status: OrderStatus): Observable<{ status: OrderStatus }> {
    return this.http.put<{ status: OrderStatus }>(`/api/admin/orders/${id}/status`, { status });
  }
}
