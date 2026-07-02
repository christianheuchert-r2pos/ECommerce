import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from '../core/api.service';
import { CartService } from '../core/cart.service';
import { MoneyPipe } from '../core/money.pipe';
import { Order } from '../core/models';

@Component({
  selector: 'app-order-confirmation',
  imports: [RouterLink, MoneyPipe],
  template: `
    @if (notFound()) {
      <div class="empty">
        <h2>Order not found</h2>
        <a routerLink="/" class="btn btn-outline">Back to shop</a>
      </div>
    } @else if (order(); as o) {
      <div class="confirmation">
        @if (o.status === 'paid' || o.status === 'shipped') {
          <div class="mark ok">✓</div>
          <h1>Thank you for your order!</h1>
          <p class="muted">
            A confirmation was sent to <strong>{{ o.email }}</strong
            >. Keep this page's link as your receipt.
          </p>
        } @else if (o.status === 'pending') {
          <div class="mark pending">…</div>
          <h1>Payment processing</h1>
          <p class="muted">
            We're waiting for your payment to be confirmed. Refresh this page in a moment.
          </p>
        } @else {
          <div class="mark bad">✕</div>
          <h1>Payment {{ o.status === 'cancelled' ? 'cancelled' : 'failed' }}</h1>
          <p class="muted">Your order wasn't completed. You can try again from your cart.</p>
        }

        <div class="card order-card">
          <div class="row head">
            <span class="muted">Order</span>
            <span class="badge" [class]="badgeClass(o)">{{ o.status }}</span>
          </div>
          @for (item of o.items ?? []; track item.id) {
            <div class="row">
              <span>{{ item.name }} × {{ item.quantity }}</span>
              <span>{{ item.priceCents * item.quantity | money: o.currency }}</span>
            </div>
          }
          <hr />
          <div class="row total">
            <span>Total</span>
            <strong>{{ o.totalCents | money: o.currency }}</strong>
          </div>
        </div>

        <a routerLink="/products" class="btn">Continue shopping</a>
      </div>
    } @else {
      <p class="muted">Loading…</p>
    }
  `,
  styles: `
    .confirmation { max-width: 560px; margin: 0 auto; text-align: center; padding-top: 1.5rem; }
    .mark {
      width: 64px; height: 64px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      font-size: 1.8rem; margin: 0 auto 1.25rem;
    }
    .mark.ok { background: var(--ok-bg); color: var(--success-text); }
    .mark.pending { background: var(--warn-bg); color: var(--warning-text); }
    .mark.bad { background: var(--error-bg); color: var(--error-text); }
    .order-card { text-align: left; padding: 1.25rem; margin: 1.5rem 0; }
    .row { display: flex; justify-content: space-between; gap: 1rem; margin-bottom: 0.4rem; }
    .head { margin-bottom: 0.75rem; }
    .total { font-size: 1.05rem; }
    hr { border: none; border-top: 1px solid var(--border); margin: 0.75rem 0; }
  `,
})
export class OrderConfirmation {
  private api = inject(ApiService);
  private cart = inject(CartService);
  private route = inject(ActivatedRoute);

  order = signal<Order | null>(null);
  notFound = signal(false);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const token = params.get('token') ?? '';
      this.api.getOrder(token).subscribe({
        next: (order) => {
          this.order.set(order);
          // Landing here means the order was placed (e.g. back from Stripe) —
          // the cart contents were converted into this order.
          if (order.status === 'paid' || order.status === 'pending') {
            this.cart.clear();
          }
        },
        error: () => this.notFound.set(true),
      });
    });
  }

  badgeClass(order: Order): string {
    switch (order.status) {
      case 'paid':
      case 'shipped':
        return 'badge badge-ok';
      case 'pending':
        return 'badge badge-warn';
      default:
        return 'badge badge-danger';
    }
  }
}
