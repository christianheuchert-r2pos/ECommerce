import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { Category, Media, Product } from '../core/models';

@Component({
  selector: 'app-admin-product-edit',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <a routerLink="/admin/products" class="muted">← Products</a>
    <h1>{{ isNew() ? 'New product' : 'Edit product' }}</h1>

    @if (error()) {
      <div class="alert alert-error">{{ error() }}</div>
    }
    @if (saved()) {
      <div class="alert alert-info">Saved.</div>
    }

    <div class="edit-grid">
      <form [formGroup]="form" (ngSubmit)="save()" class="card panel">
        <div class="field">
          <label for="name">Name</label>
          <input id="name" type="text" formControlName="name" />
        </div>
        <div class="field">
          <label for="description">Description</label>
          <textarea id="description" formControlName="description" rows="6"></textarea>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="price">Price</label>
            <input id="price" type="number" step="0.01" min="0" formControlName="price" />
          </div>
          <div class="field">
            <label for="stock">Stock</label>
            <input id="stock" type="number" min="0" formControlName="stock" />
          </div>
        </div>
        <div class="field">
          <label for="category">Category</label>
          <select id="category" formControlName="categoryId">
            <option [value]="''">— None —</option>
            @for (c of categories(); track c.id) {
              <option [value]="c.id">{{ c.name }}</option>
            }
          </select>
        </div>
        <div class="field checks">
          <label class="checkbox"><input type="checkbox" formControlName="active" /> Visible in shop</label>
          <label class="checkbox"><input type="checkbox" formControlName="featured" /> Featured on home page</label>
        </div>
        <button class="btn" type="submit" [disabled]="saving()">
          {{ saving() ? 'Saving…' : isNew() ? 'Create product' : 'Save changes' }}
        </button>
      </form>

      <div class="card panel media-panel">
        <h3>Media</h3>
        @if (isNew()) {
          <p class="muted">Save the product first, then add images and videos.</p>
        } @else {
          @if (media().length === 0) {
            <p class="muted">No media yet. Upload a file or add a URL below.</p>
          }
          <div class="media-list">
            @for (m of media(); track m.id; let first = $first, last = $last, index = $index) {
              <div class="media-item">
                <div class="media-preview">
                  @if (m.kind === 'video') {
                    <video [src]="m.url" muted></video>
                    <span class="kind">video</span>
                  } @else {
                    <img [src]="m.url" alt="" />
                  }
                </div>
                <div class="media-actions">
                  <button class="btn btn-outline btn-sm" [disabled]="first" (click)="move(index, -1)" aria-label="Move earlier">↑</button>
                  <button class="btn btn-outline btn-sm" [disabled]="last" (click)="move(index, 1)" aria-label="Move later">↓</button>
                  <button class="btn btn-danger btn-sm" (click)="removeMedia(m)">✕</button>
                </div>
              </div>
            }
          </div>

          <div class="add-media">
            <label class="btn btn-outline upload-btn">
              {{ uploading() ? 'Uploading…' : 'Upload file' }}
              <input type="file" accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.mov" (change)="upload($event)" hidden [disabled]="uploading()" />
            </label>
            <div class="url-row">
              <input type="url" placeholder="https://… image or video URL" #urlInput />
              <select #kindSelect>
                <option value="image">image</option>
                <option value="video">video</option>
              </select>
              <button class="btn btn-outline" type="button" (click)="addUrl(urlInput, kindSelect)">Add URL</button>
            </div>
            <p class="muted small">First image is the product thumbnail. jpg, png, webp, gif, mp4, webm, mov — max 50 MB.</p>
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    .edit-grid {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(280px, 2fr);
      gap: 1.5rem;
      align-items: start;
    }
    @media (max-width: 860px) { .edit-grid { grid-template-columns: 1fr; } }
    .panel { padding: 1.5rem; }
    .checks { display: flex; gap: 1.5rem; flex-wrap: wrap; }
    .media-list { display: flex; flex-direction: column; gap: 0.6rem; margin-bottom: 1rem; }
    .media-item {
      display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
      border: 1px solid var(--border); border-radius: 8px; padding: 0.5rem;
    }
    .media-preview { position: relative; width: 84px; height: 63px; border-radius: 6px; overflow: hidden; background: var(--bg-soft); flex-shrink: 0; }
    .media-preview img, .media-preview video { width: 100%; height: 100%; object-fit: cover; }
    .kind {
      position: absolute; bottom: 2px; left: 2px;
      background: rgba(0,0,0,0.65); color: #fff;
      font-size: 0.65rem; padding: 0 0.3rem; border-radius: 4px;
    }
    .media-actions { display: flex; gap: 0.35rem; }
    .add-media { border-top: 1px solid var(--border); padding-top: 1rem; }
    .upload-btn { margin-bottom: 0.75rem; }
    .url-row { display: flex; gap: 0.5rem; }
    .url-row input { flex: 1; min-width: 0; }
    .url-row select { width: auto; }
    .small { font-size: 0.82rem; margin: 0.75rem 0 0; }
  `,
})
export class AdminProductEdit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  isNew = signal(true);
  productId = signal<number | null>(null);
  categories = signal<Category[]>([]);
  media = signal<Media[]>([]);
  saving = signal(false);
  uploading = signal(false);
  saved = signal(false);
  error = signal('');

  form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    description: [''],
    price: [0, [Validators.required, Validators.min(0)]],
    stock: [0, [Validators.required, Validators.min(0)]],
    categoryId: [''],
    active: [true],
    featured: [false],
  });

  constructor() {
    this.api.listCategories().subscribe((categories) => this.categories.set(categories));
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      this.isNew.set(false);
      this.productId.set(Number(idParam));
      this.api.adminGetProduct(Number(idParam)).subscribe({
        next: (product) => this.applyProduct(product),
        error: () => this.error.set('Product not found.'),
      });
    }
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Name is required and price/stock must not be negative.');
      return;
    }
    this.error.set('');
    this.saved.set(false);
    this.saving.set(true);
    const value = this.form.getRawValue();
    const input = {
      name: value.name,
      description: value.description,
      priceCents: Math.round(value.price * 100),
      stock: value.stock,
      categoryId: value.categoryId === '' ? null : Number(value.categoryId),
      active: value.active,
      featured: value.featured,
    };

    const request = this.isNew()
      ? this.api.adminCreateProduct(input)
      : this.api.adminUpdateProduct(this.productId()!, input);

    request.subscribe({
      next: (product) => {
        this.saving.set(false);
        this.saved.set(true);
        if (this.isNew()) {
          // Move to edit mode so media can be added.
          this.router.navigate(['/admin/products', product.id], { replaceUrl: true });
          this.isNew.set(false);
          this.productId.set(product.id);
        }
        this.applyProduct(product);
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err.error?.error ?? 'Save failed.');
      },
    });
  }

  upload(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || this.productId() === null) return;
    this.uploading.set(true);
    this.error.set('');
    this.api.adminUploadMedia(this.productId()!, file).subscribe({
      next: (media) => {
        this.uploading.set(false);
        this.media.update((list) => [...list, media]);
        input.value = '';
      },
      error: (err) => {
        this.uploading.set(false);
        this.error.set(err.error?.error ?? 'Upload failed.');
        input.value = '';
      },
    });
  }

  addUrl(urlInput: HTMLInputElement, kindSelect: HTMLSelectElement): void {
    const url = urlInput.value.trim();
    if (!url || this.productId() === null) return;
    this.error.set('');
    this.api
      .adminAddMediaUrl(this.productId()!, url, kindSelect.value as 'image' | 'video')
      .subscribe({
        next: (media) => {
          this.media.update((list) => [...list, media]);
          urlInput.value = '';
        },
        error: (err) => this.error.set(err.error?.error ?? 'Could not add URL.'),
      });
  }

  move(index: number, delta: number): void {
    const list = [...this.media()];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    this.media.set(list);
    this.api
      .adminReorderMedia(this.productId()!, list.map((m) => m.id))
      .subscribe((media) => this.media.set(media));
  }

  removeMedia(media: Media): void {
    this.api.adminDeleteMedia(media.id).subscribe(() => {
      this.media.update((list) => list.filter((m) => m.id !== media.id));
    });
  }

  private applyProduct(product: Product): void {
    this.form.patchValue({
      name: product.name,
      description: product.description,
      price: product.priceCents / 100,
      stock: product.stock,
      categoryId: product.categoryId === null ? '' : String(product.categoryId),
      active: product.active,
      featured: product.featured,
    });
    this.media.set(product.media ?? []);
  }
}
