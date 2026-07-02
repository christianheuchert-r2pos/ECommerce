import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from '../core/api.service';
import { MoneyPipe } from '../core/money.pipe';
import { Product } from '../core/models';

@Component({
  selector: 'app-admin-products',
  imports: [RouterLink, FormsModule, MoneyPipe],
  template: `
    <div class="page-head">
      <h1>Products</h1>
      <a routerLink="/admin/products/new" class="btn">+ New product</a>
    </div>

    <input
      type="search"
      class="search"
      placeholder="Search products…"
      [ngModel]="search()"
      (ngModelChange)="onSearch($event)"
    />

    @if (loading()) {
      <p class="muted">Loading…</p>
    } @else if (products().length === 0) {
      <div class="empty">No products yet. Create your first one.</div>
    } @else {
      <div class="card table-wrap">
        <table class="data">
          <thead>
            <tr>
              <th></th>
              <th>Name</th>
              <th>Price</th>
              <th>Stock</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (p of products(); track p.id) {
              <tr>
                <td class="thumb-cell">
                  @if (p.thumbnail) {
                    <img [src]="p.thumbnail" [alt]="p.name" />
                  } @else {
                    <div class="no-thumb"></div>
                  }
                </td>
                <td>
                  <a [routerLink]="['/admin/products', p.id]" class="name">{{ p.name }}</a>
                  @if (p.featured) {
                    <span class="badge badge-accent">featured</span>
                  }
                </td>
                <td>{{ p.priceCents | money: p.currency }}</td>
                <td>
                  @if (p.stock === 0) {
                    <span class="badge badge-danger">0</span>
                  } @else if (p.stock <= 5) {
                    <span class="badge badge-warn">{{ p.stock }}</span>
                  } @else {
                    {{ p.stock }}
                  }
                </td>
                <td>
                  <span class="badge" [class.badge-ok]="p.active">{{ p.active ? 'active' : 'hidden' }}</span>
                </td>
                <td class="actions">
                  <a [routerLink]="['/admin/products', p.id]" class="btn btn-outline btn-sm">Edit</a>
                  <button class="btn btn-danger btn-sm" (click)="remove(p)">Delete</button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: `
    .page-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
    .page-head h1 { margin: 0; }
    .search { max-width: 340px; margin-bottom: 1rem; }
    .thumb-cell { width: 56px; }
    .thumb-cell img, .no-thumb {
      width: 44px; height: 44px; object-fit: cover;
      border-radius: 6px; background: var(--bg-soft);
    }
    .name { font-weight: 550; margin-right: 0.5rem; }
    .name:hover { color: var(--accent); }
    .actions { text-align: right; white-space: nowrap; }
    .actions .btn { margin-left: 0.4rem; }
  `,
})
export class AdminProducts {
  private api = inject(ApiService);
  private searchInput$ = new Subject<string>();

  products = signal<Product[]>([]);
  loading = signal(true);
  search = signal('');

  constructor() {
    this.load();
    this.searchInput$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((term) => {
        this.search.set(term);
        this.load();
      });
  }

  onSearch(term: string): void {
    this.searchInput$.next(term);
  }

  remove(product: Product): void {
    if (!confirm(`Delete "${product.name}"? This cannot be undone.`)) return;
    this.api.adminDeleteProduct(product.id).subscribe(() => this.load());
  }

  private load(): void {
    this.api.adminListProducts(this.search()).subscribe({
      next: (products) => {
        this.products.set(products);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
