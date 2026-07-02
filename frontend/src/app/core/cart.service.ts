import { Injectable, computed, effect, signal } from '@angular/core';
import { CartLine, Product } from './models';

const STORAGE_KEY = 'shop.cart.v1';
const MAX_QTY = 99;

/** Anonymous cart, kept in signals and persisted to localStorage.
 *  Prices here are display hints only — the server re-validates at checkout. */
@Injectable({ providedIn: 'root' })
export class CartService {
  readonly lines = signal<CartLine[]>(restore());

  readonly count = computed(() => this.lines().reduce((sum, l) => sum + l.quantity, 0));
  readonly subtotalCents = computed(() =>
    this.lines().reduce((sum, l) => sum + l.priceCents * l.quantity, 0),
  );

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.lines()));
      } catch {
        // Storage full or unavailable — cart still works for the session.
      }
    });
  }

  add(product: Product, quantity = 1): void {
    this.lines.update((lines) => {
      const existing = lines.find((l) => l.productId === product.id);
      if (existing) {
        return lines.map((l) =>
          l.productId === product.id
            ? { ...l, quantity: Math.min(l.quantity + quantity, MAX_QTY) }
            : l,
        );
      }
      return [
        ...lines,
        {
          productId: product.id,
          name: product.name,
          slug: product.slug,
          priceCents: product.priceCents,
          currency: product.currency,
          thumbnail: product.thumbnail ?? product.media?.find((m) => m.kind === 'image')?.url,
          quantity: Math.min(quantity, MAX_QTY),
        },
      ];
    });
  }

  setQuantity(productId: number, quantity: number): void {
    if (quantity < 1) {
      this.remove(productId);
      return;
    }
    this.lines.update((lines) =>
      lines.map((l) =>
        l.productId === productId ? { ...l, quantity: Math.min(quantity, MAX_QTY) } : l,
      ),
    );
  }

  remove(productId: number): void {
    this.lines.update((lines) => lines.filter((l) => l.productId !== productId));
  }

  clear(): void {
    this.lines.set([]);
  }
}

function restore(): CartLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (l) => typeof l?.productId === 'number' && typeof l?.quantity === 'number' && l.quantity > 0,
    );
  } catch {
    return [];
  }
}
