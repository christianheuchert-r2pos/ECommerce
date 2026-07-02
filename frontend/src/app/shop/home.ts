import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { Category, Product } from '../core/models';
import { ProductCard } from './product-card';

@Component({
  selector: 'app-home',
  imports: [RouterLink, ProductCard],
  template: `
    <section class="hero">
      <h1>Fewer things, better things.</h1>
      <p class="muted">A small catalog of goods we actually stand behind.</p>
      <a routerLink="/products" class="btn">Browse the shop</a>
    </section>

    @if (categories().length > 0) {
      <section class="categories">
        @for (category of categories(); track category.id) {
          <a class="badge badge-accent" [routerLink]="['/products']" [queryParams]="{ category: category.slug }">
            {{ category.name }}
          </a>
        }
      </section>
    }

    <section>
      <div class="section-head">
        <h2>Featured</h2>
        <a routerLink="/products" class="muted">View all →</a>
      </div>
      @if (loading()) {
        <p class="muted">Loading…</p>
      } @else if (featured().length === 0) {
        <div class="empty">Nothing here yet — check back soon.</div>
      } @else {
        <div class="product-grid">
          @for (product of featured(); track product.id) {
            <app-product-card [product]="product" />
          }
        </div>
      }
    </section>
  `,
  styles: `
    .hero { text-align: center; padding: 3rem 0 2.5rem; }
    .hero h1 { font-size: 2.3rem; }
    .hero p { font-size: 1.05rem; margin-bottom: 1.5rem; }
    .categories {
      display: flex; gap: 0.6rem; justify-content: center; flex-wrap: wrap;
      margin-bottom: 2.5rem;
    }
    .categories .badge { padding: 0.35rem 0.9rem; font-size: 0.88rem; }
    .section-head {
      display: flex; align-items: baseline; justify-content: space-between;
      margin-bottom: 1rem;
    }
    .section-head a:hover { color: var(--text); }
  `,
})
export class Home {
  private api = inject(ApiService);

  featured = signal<Product[]>([]);
  categories = signal<Category[]>([]);
  loading = signal(true);

  constructor() {
    this.api.listProducts({ featured: true, limit: 8 }).subscribe({
      next: (page) => {
        this.featured.set(page.items);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    this.api.listCategories().subscribe((categories) => this.categories.set(categories));
  }
}
