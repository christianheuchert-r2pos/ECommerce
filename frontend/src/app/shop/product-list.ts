import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from '../core/api.service';
import { Category, Product } from '../core/models';
import { ProductCard } from './product-card';

@Component({
  selector: 'app-product-list',
  imports: [FormsModule, ProductCard],
  template: `
    <h1>Shop</h1>

    <div class="toolbar">
      <input
        type="search"
        placeholder="Search products…"
        [ngModel]="search()"
        (ngModelChange)="onSearch($event)"
        aria-label="Search products"
      />
      <select [ngModel]="category()" (ngModelChange)="onFilterChange('category', $event)" aria-label="Category">
        <option value="">All categories</option>
        @for (c of categories(); track c.id) {
          <option [value]="c.slug">{{ c.name }}</option>
        }
      </select>
      <select [ngModel]="sort()" (ngModelChange)="onFilterChange('sort', $event)" aria-label="Sort">
        <option value="newest">Newest</option>
        <option value="price_asc">Price: low to high</option>
        <option value="price_desc">Price: high to low</option>
        <option value="name">Name</option>
      </select>
    </div>

    @if (loading()) {
      <p class="muted">Loading…</p>
    } @else if (products().length === 0) {
      <div class="empty">
        <p>No products match your search.</p>
        <button class="btn btn-outline" (click)="reset()">Clear filters</button>
      </div>
    } @else {
      <div class="product-grid">
        @for (product of products(); track product.id) {
          <app-product-card [product]="product" />
        }
      </div>
      @if (totalPages() > 1) {
        <div class="pager">
          <button class="btn btn-outline btn-sm" [disabled]="page() <= 1" (click)="goToPage(page() - 1)">
            ← Previous
          </button>
          <span class="muted">Page {{ page() }} of {{ totalPages() }}</span>
          <button class="btn btn-outline btn-sm" [disabled]="page() >= totalPages()" (click)="goToPage(page() + 1)">
            Next →
          </button>
        </div>
      }
    }
  `,
  styles: `
    .toolbar {
      display: flex;
      gap: 0.75rem;
      margin-bottom: 1.5rem;
      flex-wrap: wrap;
    }
    .toolbar input[type='search'] { flex: 2; min-width: 200px; }
    .toolbar select { flex: 1; min-width: 150px; width: auto; }
    .pager {
      display: flex; align-items: center; justify-content: center; gap: 1rem;
      margin-top: 2rem;
    }
  `,
})
export class ProductList {
  private api = inject(ApiService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private searchInput$ = new Subject<string>();

  products = signal<Product[]>([]);
  categories = signal<Category[]>([]);
  loading = signal(true);
  total = signal(0);
  page = signal(1);
  limit = 12;
  search = signal('');
  category = signal('');
  sort = signal('newest');

  totalPages = () => Math.max(1, Math.ceil(this.total() / this.limit));

  constructor() {
    this.api.listCategories().subscribe((categories) => this.categories.set(categories));

    // URL query params are the source of truth so filters are shareable.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.search.set(params.get('search') ?? '');
      this.category.set(params.get('category') ?? '');
      this.sort.set(params.get('sort') ?? 'newest');
      this.page.set(Math.max(1, Number(params.get('page')) || 1));
      this.load();
    });

    this.searchInput$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((term) => this.updateQuery({ search: term || null, page: null }));
  }

  onSearch(term: string): void {
    this.searchInput$.next(term);
  }

  onFilterChange(key: 'category' | 'sort', value: string): void {
    this.updateQuery({ [key]: value || null, page: null });
  }

  goToPage(page: number): void {
    this.updateQuery({ page: page > 1 ? page : null });
  }

  reset(): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  private updateQuery(patch: Record<string, string | number | null>): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: patch,
      queryParamsHandling: 'merge',
    });
  }

  private load(): void {
    this.loading.set(true);
    this.api
      .listProducts({
        search: this.search(),
        category: this.category(),
        sort: this.sort(),
        page: this.page(),
        limit: this.limit,
      })
      .subscribe({
        next: (result) => {
          this.products.set(result.items);
          this.total.set(result.total);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }
}
