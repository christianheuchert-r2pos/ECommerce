import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from '../core/api.service';
import { CartService } from '../core/cart.service';
import { MoneyPipe } from '../core/money.pipe';

@Component({
  selector: 'app-checkout',
  imports: [ReactiveFormsModule, RouterLink, MoneyPipe],
  template: `
    <h1>Checkout</h1>

    @if (cart.lines().length === 0) {
      <div class="empty">
        <p>Your cart is empty.</p>
        <a routerLink="/products" class="btn">Browse the shop</a>
      </div>
    } @else {
      <div class="checkout-grid">
        <form [formGroup]="form" (ngSubmit)="submit()" class="card form-card">
          <h3>Contact</h3>
          <div class="field">
            <label for="email">Email</label>
            <input id="email" type="email" formControlName="email" autocomplete="email" />
          </div>
          <div class="field">
            <label for="name">Full name</label>
            <input id="name" type="text" formControlName="name" autocomplete="name" />
          </div>

          <h3>Shipping address</h3>
          <div class="field">
            <label for="address1">Address</label>
            <input id="address1" type="text" formControlName="addressLine1" autocomplete="address-line1" />
          </div>
          <div class="field">
            <label for="address2">Apartment, suite, etc. <span class="muted">(optional)</span></label>
            <input id="address2" type="text" formControlName="addressLine2" autocomplete="address-line2" />
          </div>
          <div class="field-row">
            <div class="field">
              <label for="city">City</label>
              <input id="city" type="text" formControlName="city" autocomplete="address-level2" />
            </div>
            <div class="field">
              <label for="postal">Postal code</label>
              <input id="postal" type="text" formControlName="postalCode" autocomplete="postal-code" />
            </div>
          </div>
          <div class="field">
            <label for="country">Country</label>
            <input id="country" type="text" formControlName="country" autocomplete="country-name" />
          </div>

          @if (error()) {
            <div class="alert alert-error">{{ error() }}</div>
          }

          <button class="btn submit" type="submit" [disabled]="submitting()">
            {{ submitting() ? 'Redirecting…' : 'Continue to payment' }}
          </button>
          <p class="muted small">You'll be redirected to our secure payment page.</p>
        </form>

        <aside class="summary card">
          <h3>Order summary</h3>
          @for (line of cart.lines(); track line.productId) {
            <div class="row">
              <span>{{ line.name }} × {{ line.quantity }}</span>
              <span>{{ line.priceCents * line.quantity | money: line.currency }}</span>
            </div>
          }
          <hr />
          <div class="row total">
            <span>Total</span>
            <strong>{{ cart.subtotalCents() | money }}</strong>
          </div>
        </aside>
      </div>
    }
  `,
  styles: `
    .checkout-grid {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(260px, 2fr);
      gap: 1.5rem;
      align-items: start;
    }
    @media (max-width: 760px) { .checkout-grid { grid-template-columns: 1fr; } }
    .form-card { padding: 1.5rem; }
    .form-card h3 { margin-top: 1rem; }
    .form-card h3:first-child { margin-top: 0; }
    .summary { padding: 1.25rem; position: sticky; top: 80px; }
    .row { display: flex; justify-content: space-between; gap: 1rem; margin-bottom: 0.4rem; }
    .total { font-size: 1.05rem; margin-top: 0.5rem; }
    hr { border: none; border-top: 1px solid var(--border); margin: 0.75rem 0; }
    .submit { width: 100%; margin-top: 0.5rem; }
    .small { font-size: 0.85rem; text-align: center; margin: 0.75rem 0 0; }
  `,
})
export class Checkout {
  cart = inject(CartService);
  private api = inject(ApiService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  submitting = signal(false);
  error = signal('');

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    name: ['', Validators.required],
    addressLine1: ['', Validators.required],
    addressLine2: [''],
    city: ['', Validators.required],
    postalCode: ['', Validators.required],
    country: ['', Validators.required],
  });

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Please fill in all required fields.');
      return;
    }
    this.error.set('');
    this.submitting.set(true);

    const payload = {
      ...this.form.getRawValue(),
      items: this.cart.lines().map((l) => ({ productId: l.productId, quantity: l.quantity })),
    };

    this.api.checkout(payload).subscribe({
      next: ({ checkoutUrl, orderToken }) => {
        // The cart is cleared on the confirmation page, not here, so a
        // shopper who cancels on Stripe's page keeps their cart.
        // Mock mode returns our own confirmation URL — navigate in-app so it
        // also works on the dev server. Stripe URLs are external redirects.
        if (checkoutUrl.includes(`/order/${orderToken}`)) {
          this.router.navigate(['/order', orderToken]);
        } else {
          window.location.href = checkoutUrl;
        }
      },
      error: (err: HttpErrorResponse) => {
        this.submitting.set(false);
        if (err.status === 409 && Array.isArray(err.error?.items)) {
          const names = err.error.items
            .map((i: { name?: string; productId: number; available: number }) =>
              i.name ? `${i.name} (${i.available} available)` : 'an item that is no longer available',
            )
            .join(', ');
          this.error.set(`Please adjust your cart: ${names}.`);
        } else {
          this.error.set(err.error?.error ?? 'Checkout failed. Please try again.');
        }
      },
    });
  }
}
