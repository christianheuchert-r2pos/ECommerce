import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { MoneyPipe } from '../core/money.pipe';
import { Order, OrderStatus } from '../core/models';

const STATUSES: OrderStatus[] = ['pending', 'paid', 'shipped', 'cancelled', 'failed'];

@Component({
  selector: 'app-admin-orders',
  imports: [FormsModule, DatePipe, MoneyPipe],
  template: `
    <h1>Orders</h1>

    <div class="filter-row">
      <select [ngModel]="filter()" (ngModelChange)="setFilter($event)" aria-label="Filter by status">
        <option value="">All statuses</option>
        @for (s of statuses; track s) {
          <option [value]="s">{{ s }}</option>
        }
      </select>
    </div>

    @if (loading()) {
      <p class="muted">Loading…</p>
    } @else if (orders().length === 0) {
      <div class="empty">No orders{{ filter() ? ' with this status' : ' yet' }}.</div>
    } @else {
      <div class="card table-wrap">
        <table class="data">
          <thead>
            <tr>
              <th>#</th>
              <th>Date</th>
              <th>Customer</th>
              <th>Total</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (o of orders(); track o.id) {
              <tr>
                <td>{{ o.id }}</td>
                <td class="muted">{{ o.createdAt | date: 'MMM d, y, h:mm a' }}</td>
                <td>
                  <div>{{ o.name }}</div>
                  <div class="muted small">{{ o.email }}</div>
                </td>
                <td>{{ o.totalCents | money: o.currency }}</td>
                <td>
                  <select
                    class="status-select"
                    [ngModel]="o.status"
                    (ngModelChange)="updateStatus(o, $event)"
                    [attr.aria-label]="'Status for order ' + o.id"
                  >
                    @for (s of statuses; track s) {
                      <option [value]="s">{{ s }}</option>
                    }
                  </select>
                </td>
                <td class="actions">
                  <button class="btn btn-outline btn-sm" (click)="toggleDetail(o)">
                    {{ expandedId() === o.id ? 'Hide' : 'Details' }}
                  </button>
                </td>
              </tr>
              @if (expandedId() === o.id && detail(); as d) {
                <tr class="detail-row">
                  <td colspan="6">
                    <div class="detail">
                      <div>
                        <h3>Items</h3>
                        @for (item of d.items ?? []; track item.id) {
                          <div class="item-row">
                            <span>{{ item.name }} × {{ item.quantity }}</span>
                            <span>{{ item.priceCents * item.quantity | money: d.currency }}</span>
                          </div>
                        }
                        <div class="item-row total">
                          <strong>Total</strong>
                          <strong>{{ d.totalCents | money: d.currency }}</strong>
                        </div>
                      </div>
                      <div>
                        <h3>Shipping</h3>
                        <p class="muted address">
                          {{ d.name }}<br />
                          {{ d.addressLine1 }}<br />
                          @if (d.addressLine2) { {{ d.addressLine2 }}<br /> }
                          {{ d.city }} {{ d.postalCode }}<br />
                          {{ d.country }}
                        </p>
                      </div>
                    </div>
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: `
    .filter-row { margin-bottom: 1rem; }
    .filter-row select { width: auto; min-width: 180px; }
    .small { font-size: 0.85rem; }
    .status-select { width: auto; padding: 0.3rem 0.5rem; font-size: 0.88rem; }
    .actions { text-align: right; }
    .detail-row td { background: var(--bg-soft); }
    .detail {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 2rem;
      padding: 0.75rem 0.5rem;
    }
    @media (max-width: 700px) { .detail { grid-template-columns: 1fr; } }
    .item-row { display: flex; justify-content: space-between; gap: 1rem; margin-bottom: 0.3rem; }
    .item-row.total { border-top: 1px solid var(--border); padding-top: 0.5rem; margin-top: 0.5rem; }
    .address { line-height: 1.6; }
  `,
})
export class AdminOrders {
  private api = inject(ApiService);

  statuses = STATUSES;
  orders = signal<Order[]>([]);
  loading = signal(true);
  filter = signal('');
  expandedId = signal<number | null>(null);
  detail = signal<Order | null>(null);

  constructor() {
    this.load();
  }

  setFilter(status: string): void {
    this.filter.set(status);
    this.load();
  }

  updateStatus(order: Order, status: OrderStatus): void {
    this.api.adminUpdateOrderStatus(order.id, status).subscribe({
      next: () => {
        this.orders.update((list) =>
          list.map((o) => (o.id === order.id ? { ...o, status } : o)),
        );
      },
      error: () => this.load(),
    });
  }

  toggleDetail(order: Order): void {
    if (this.expandedId() === order.id) {
      this.expandedId.set(null);
      this.detail.set(null);
      return;
    }
    this.expandedId.set(order.id);
    this.detail.set(null);
    this.api.adminGetOrder(order.id).subscribe((detail) => this.detail.set(detail));
  }

  private load(): void {
    this.loading.set(true);
    this.api.adminListOrders(this.filter()).subscribe({
      next: (orders) => {
        this.orders.set(orders);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
