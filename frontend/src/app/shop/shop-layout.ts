import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CartService } from '../core/cart.service';

@Component({
  selector: 'app-shop-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="site-header">
      <div class="container header-inner">
        <a routerLink="/" class="logo">Storefront</a>
        <nav>
          <a routerLink="/products" routerLinkActive="active">Shop</a>
          <a routerLink="/cart" routerLinkActive="active" class="cart-link">
            Cart
            @if (cart.count() > 0) {
              <span class="cart-badge">{{ cart.count() }}</span>
            }
          </a>
        </nav>
      </div>
    </header>

    <main class="container">
      <router-outlet />
    </main>

    <footer class="site-footer">
      <div class="container">
        <span class="muted">© {{ year }} Storefront</span>
        <a routerLink="/admin" class="muted">Admin</a>
      </div>
    </footer>
  `,
  styles: `
    .site-header {
      border-bottom: 1px solid var(--border);
      position: sticky;
      top: 0;
      background: color-mix(in srgb, var(--bg) 92%, transparent);
      backdrop-filter: blur(8px);
      z-index: 10;
    }
    .header-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 60px;
    }
    .logo { font-weight: 700; font-size: 1.15rem; letter-spacing: -0.02em; }
    nav { display: flex; gap: 1.5rem; align-items: center; }
    nav a { font-weight: 550; color: var(--text-soft); }
    nav a:hover, nav a.active { color: var(--text); }
    .cart-link { position: relative; display: inline-flex; align-items: center; gap: 0.35rem; }
    .cart-badge {
      background: var(--accent);
      color: #fff;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 700;
      min-width: 1.3em;
      padding: 0.05rem 0.35rem;
      text-align: center;
    }
    main { min-height: 70vh; padding-top: 2rem; padding-bottom: 3rem; }
    .site-footer {
      border-top: 1px solid var(--border);
      padding: 1.5rem 0;
      font-size: 0.9rem;
    }
    .site-footer .container { display: flex; justify-content: space-between; }
    .site-footer a:hover { color: var(--text); }
  `,
})
export class ShopLayout {
  cart = inject(CartService);
  year = new Date().getFullYear();
}
