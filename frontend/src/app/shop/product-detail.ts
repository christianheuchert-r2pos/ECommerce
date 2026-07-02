import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from '../core/api.service';
import { CartService } from '../core/cart.service';
import { MoneyPipe } from '../core/money.pipe';
import { Media, Product } from '../core/models';

@Component({
  selector: 'app-product-detail',
  imports: [RouterLink, MoneyPipe],
  template: `
    @if (notFound()) {
      <div class="empty">
        <h2>Product not found</h2>
        <a routerLink="/products" class="btn btn-outline">Back to shop</a>
      </div>
    } @else if (product(); as p) {
      <div class="detail">
        <div class="gallery">
          <div class="main card">
            @if (selected(); as media) {
              @if (media.kind === 'video') {
                <video [src]="media.url" controls playsinline></video>
              } @else {
                <img [src]="media.url" [alt]="p.name" />
              }
            } @else {
              <div class="placeholder">No image</div>
            }
          </div>
          @if ((p.media ?? []).length > 1) {
            <div class="thumbs">
              @for (media of p.media; track media.id) {
                <button
                  class="thumb-btn"
                  [class.selected]="media.id === selected()?.id"
                  (click)="select(media)"
                  [attr.aria-label]="media.kind === 'video' ? 'Play video' : 'View image'"
                >
                  @if (media.kind === 'video') {
                    <span class="video-chip">▶</span>
                  } @else {
                    <img [src]="media.url" alt="" loading="lazy" />
                  }
                </button>
              }
            </div>
          }
        </div>

        <div class="info">
          <h1>{{ p.name }}</h1>
          <div class="price">{{ p.priceCents | money: p.currency }}</div>

          @if (p.stock === 0) {
            <span class="badge badge-danger">Out of stock</span>
          } @else if (p.stock <= 5) {
            <span class="badge badge-warn">Only {{ p.stock }} left</span>
          } @else {
            <span class="badge badge-ok">In stock</span>
          }

          <p class="description">{{ p.description }}</p>

          @if (p.stock > 0) {
            <div class="buy-row">
              <input
                type="number"
                min="1"
                [max]="p.stock"
                [value]="quantity()"
                (input)="setQuantity($event)"
                aria-label="Quantity"
              />
              <button class="btn" (click)="addToCart()">Add to cart</button>
            </div>
            @if (added()) {
              <div class="alert alert-info added">
                Added to cart. <a routerLink="/cart"><strong>View cart →</strong></a>
              </div>
            }
          }
        </div>
      </div>
    } @else {
      <p class="muted">Loading…</p>
    }
  `,
  styles: `
    .detail {
      display: grid;
      grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
      gap: 2.5rem;
    }
    @media (max-width: 760px) {
      .detail { grid-template-columns: 1fr; gap: 1.5rem; }
    }
    .main {
      aspect-ratio: 5 / 4;
      overflow: hidden;
      background: var(--bg-soft);
    }
    .main img, .main video { width: 100%; height: 100%; object-fit: cover; }
    .placeholder {
      display: flex; align-items: center; justify-content: center;
      height: 100%; color: var(--text-soft);
    }
    .thumbs { display: flex; gap: 0.5rem; margin-top: 0.75rem; flex-wrap: wrap; }
    .thumb-btn {
      width: 64px; height: 64px;
      border: 2px solid var(--border);
      border-radius: 8px;
      padding: 0;
      overflow: hidden;
      cursor: pointer;
      background: var(--bg-soft);
    }
    .thumb-btn.selected { border-color: var(--accent); }
    .thumb-btn img { width: 100%; height: 100%; object-fit: cover; }
    .video-chip { font-size: 1.2rem; color: var(--text-soft); }
    .price { font-size: 1.35rem; font-weight: 650; margin-bottom: 0.75rem; }
    .description { margin-top: 1rem; white-space: pre-line; }
    .buy-row { display: flex; gap: 0.75rem; margin-top: 1.25rem; }
    .buy-row input { width: 5.5rem; }
    .added { margin-top: 1rem; }
  `,
})
export class ProductDetail {
  private api = inject(ApiService);
  private cart = inject(CartService);
  private route = inject(ActivatedRoute);

  product = signal<Product | null>(null);
  notFound = signal(false);
  quantity = signal(1);
  added = signal(false);
  private selectedId = signal<number | null>(null);

  selected = computed<Media | null>(() => {
    const media = this.product()?.media ?? [];
    return media.find((m) => m.id === this.selectedId()) ?? media[0] ?? null;
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const slug = params.get('slug') ?? '';
      this.product.set(null);
      this.notFound.set(false);
      this.quantity.set(1);
      this.added.set(false);
      this.selectedId.set(null);
      this.api.getProduct(slug).subscribe({
        next: (product) => this.product.set(product),
        error: () => this.notFound.set(true),
      });
    });
  }

  select(media: Media): void {
    this.selectedId.set(media.id);
  }

  setQuantity(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    const max = this.product()?.stock ?? 99;
    this.quantity.set(Math.min(Math.max(1, value || 1), max));
  }

  addToCart(): void {
    const product = this.product();
    if (!product) return;
    this.cart.add(product, this.quantity());
    this.added.set(true);
  }
}
