import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartService } from '../core/cart.service';
import { MoneyPipe } from '../core/money.pipe';

@Component({
  selector: 'app-cart',
  imports: [RouterLink, MoneyPipe],
  template: `
    <h1>Your cart</h1>

    @if (cart.lines().length === 0) {
      <div class="empty">
        <p>Your cart is empty.</p>
        <a routerLink="/products" class="btn">Browse the shop</a>
      </div>
    } @else {
      <div class="cart-grid">
        <div class="lines">
          @for (line of cart.lines(); track line.productId) {
            <div class="line card">
              <a [routerLink]="['/product', line.slug]" class="line-thumb">
                @if (line.thumbnail) {
                  <img [src]="line.thumbnail" [alt]="line.name" />
                } @else {
                  <div class="ph"></div>
                }
              </a>
              <div class="line-info">
                <a [routerLink]="['/product', line.slug]" class="line-name">{{ line.name }}</a>
                <div class="muted">{{ line.priceCents | money: line.currency }} each</div>
              </div>
              <div class="line-controls">
                <div class="qty">
                  <button class="btn btn-outline btn-sm" (click)="cart.setQuantity(line.productId, line.quantity - 1)" aria-label="Decrease quantity">−</button>
                  <span>{{ line.quantity }}</span>
                  <button class="btn btn-outline btn-sm" (click)="cart.setQuantity(line.productId, line.quantity + 1)" aria-label="Increase quantity">+</button>
                </div>
                <div class="line-total">{{ line.priceCents * line.quantity | money: line.currency }}</div>
                <button class="btn btn-danger btn-sm" (click)="cart.remove(line.productId)">Remove</button>
              </div>
            </div>
          }
        </div>

        <aside class="summary card">
          <h3>Summary</h3>
          <div class="row">
            <span>Subtotal ({{ cart.count() }} items)</span>
            <strong>{{ cart.subtotalCents() | money }}</strong>
          </div>
          <p class="muted small">Shipping and taxes calculated at checkout.</p>
          <a routerLink="/checkout" class="btn checkout-btn">Checkout</a>
          <button class="btn btn-outline" (click)="cart.clear()">Clear cart</button>
        </aside>
      </div>
    }
  `,
  styles: `
    .cart-grid {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr);
      gap: 1.5rem;
      align-items: start;
    }
    @media (max-width: 760px) { .cart-grid { grid-template-columns: 1fr; } }
    .lines { display: flex; flex-direction: column; gap: 0.75rem; }
    .line {
      display: flex; gap: 1rem; align-items: center;
      padding: 0.75rem;
    }
    .line-thumb { width: 72px; height: 72px; flex-shrink: 0; border-radius: 8px; overflow: hidden; background: var(--bg-soft); }
    .line-thumb img { width: 100%; height: 100%; object-fit: cover; }
    .ph { width: 100%; height: 100%; }
    .line-info { flex: 1; min-width: 0; }
    .line-name { font-weight: 550; }
    .line-name:hover { color: var(--accent); }
    .line-controls { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; justify-content: flex-end; }
    .qty { display: flex; align-items: center; gap: 0.6rem; }
    .line-total { font-weight: 600; min-width: 4.5rem; text-align: right; }
    .summary { padding: 1.25rem; display: flex; flex-direction: column; gap: 0.75rem; position: sticky; top: 80px; }
    .summary h3 { margin: 0; }
    .row { display: flex; justify-content: space-between; }
    .small { font-size: 0.85rem; margin: 0; }
    .checkout-btn { width: 100%; }
  `,
})
export class Cart {
  cart = inject(CartService);
}
