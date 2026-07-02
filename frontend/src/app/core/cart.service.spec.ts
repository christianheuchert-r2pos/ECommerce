import { TestBed } from '@angular/core/testing';
import { CartService } from './cart.service';
import { Product } from './models';

function product(id: number, priceCents = 1000): Product {
  return {
    id,
    name: `Product ${id}`,
    slug: `product-${id}`,
    description: '',
    priceCents,
    currency: 'usd',
    stock: 10,
    categoryId: null,
    active: true,
    featured: false,
    createdAt: '',
    updatedAt: '',
  };
}

describe('CartService', () => {
  let service: CartService;

  beforeEach(() => {
    localStorage.removeItem('shop.cart.v1');
    TestBed.configureTestingModule({});
    service = TestBed.inject(CartService);
  });

  it('starts empty', () => {
    expect(service.lines()).toEqual([]);
    expect(service.count()).toBe(0);
    expect(service.subtotalCents()).toBe(0);
  });

  it('adds products and increments existing lines', () => {
    service.add(product(1, 500));
    service.add(product(1, 500), 2);
    service.add(product(2, 250));
    expect(service.lines().length).toBe(2);
    expect(service.count()).toBe(4);
    expect(service.subtotalCents()).toBe(3 * 500 + 250);
  });

  it('updates and clamps quantity, removing at zero', () => {
    service.add(product(1));
    service.setQuantity(1, 5);
    expect(service.lines()[0].quantity).toBe(5);
    service.setQuantity(1, 1000);
    expect(service.lines()[0].quantity).toBe(99);
    service.setQuantity(1, 0);
    expect(service.lines()).toEqual([]);
  });

  it('removes lines and clears', () => {
    service.add(product(1));
    service.add(product(2));
    service.remove(1);
    expect(service.lines().map((l) => l.productId)).toEqual([2]);
    service.clear();
    expect(service.lines()).toEqual([]);
  });

  it('persists to localStorage', () => {
    service.add(product(7, 1234), 3);
    TestBed.tick(); // flush persistence effect
    const stored = JSON.parse(localStorage.getItem('shop.cart.v1')!);
    expect(stored[0].productId).toBe(7);
    expect(stored[0].quantity).toBe(3);
  });
});
