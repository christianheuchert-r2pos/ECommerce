import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="admin-shell">
      <aside class="sidebar">
        <div class="brand">Storefront <span class="badge badge-accent">admin</span></div>
        <nav>
          <a routerLink="/admin/products" routerLinkActive="active">Products</a>
          <a routerLink="/admin/categories" routerLinkActive="active">Categories</a>
          <a routerLink="/admin/orders" routerLinkActive="active">Orders</a>
        </nav>
        <div class="sidebar-footer">
          <a routerLink="/" class="muted">View shop</a>
          <button class="btn btn-outline btn-sm" (click)="auth.logout()">Sign out</button>
        </div>
      </aside>
      <main class="content">
        <router-outlet />
      </main>
    </div>
  `,
  styles: `
    .admin-shell {
      display: grid;
      grid-template-columns: 220px 1fr;
      min-height: 100vh;
    }
    @media (max-width: 700px) {
      .admin-shell { grid-template-columns: 1fr; }
      .sidebar { position: static !important; height: auto !important; }
    }
    .sidebar {
      border-right: 1px solid var(--border);
      background: var(--bg-soft);
      padding: 1.25rem 1rem;
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      position: sticky;
      top: 0;
      height: 100vh;
    }
    .brand { font-weight: 700; }
    nav { display: flex; flex-direction: column; gap: 0.25rem; }
    nav a {
      padding: 0.5rem 0.75rem;
      border-radius: 8px;
      font-weight: 550;
      color: var(--text-soft);
    }
    nav a:hover { background: var(--bg); color: var(--text); }
    nav a.active { background: var(--accent-soft); color: var(--accent); }
    .sidebar-footer {
      margin-top: auto;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      font-size: 0.9rem;
    }
    .sidebar-footer a:hover { color: var(--text); }
    .content { padding: 2rem; min-width: 0; }
  `,
})
export class AdminLayout {
  auth = inject(AuthService);
}
