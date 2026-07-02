import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../core/money.pipe';
import { Product } from '../core/models';

@Component({
  selector: 'app-product-card',
  imports: [RouterLink, MoneyPipe],
  template: `
    <a class="card product-card" [routerLink]="['/product', product().slug]">
      <div class="thumb">
        @if (product().thumbnail) {
          <img [src]="product().thumbnail" [alt]="product().name" loading="lazy" />
        } @else {
          <div class="placeholder">No image</div>
        }
        @if (product().stock === 0) {
          <span class="badge badge-danger oos">Out of stock</span>
        }
      </div>
      <div class="body">
        <div class="name">{{ product().name }}</div>
        <div class="price">{{ product().priceCents | money: product().currency }}</div>
      </div>
    </a>
  `,
  styles: `
    .product-card {
      display: block;
      overflow: hidden;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .product-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 18px rgba(20, 20, 20, 0.09);
    }
    .thumb {
      aspect-ratio: 5 / 4;
      background: var(--bg-soft);
      position: relative;
    }
    .thumb img { width: 100%; height: 100%; object-fit: cover; }
    .placeholder {
      display: flex; align-items: center; justify-content: center;
      height: 100%; color: var(--text-soft); font-size: 0.9rem;
    }
    .oos { position: absolute; top: 0.6rem; left: 0.6rem; }
    .body { padding: 0.8rem 0.95rem 1rem; }
    .name { font-weight: 550; margin-bottom: 0.15rem; }
    .price { color: var(--text-soft); }
  `,
})
export class ProductCard {
  product = input.required<Product>();
}
