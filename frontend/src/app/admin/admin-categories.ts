import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { Category } from '../core/models';

@Component({
  selector: 'app-admin-categories',
  imports: [FormsModule],
  template: `
    <h1>Categories</h1>

    @if (error()) {
      <div class="alert alert-error">{{ error() }}</div>
    }

    <div class="card panel">
      <div class="add-row">
        <input type="text" placeholder="New category name" [(ngModel)]="newName" (keydown.enter)="add()" />
        <button class="btn" (click)="add()" [disabled]="!newName.trim()">Add</button>
      </div>

      @if (categories().length === 0) {
        <p class="muted">No categories yet.</p>
      } @else {
        <table class="data">
          <thead>
            <tr><th>Name</th><th>Slug</th><th class="pos">Position</th><th></th></tr>
          </thead>
          <tbody>
            @for (c of categories(); track c.id) {
              <tr>
                <td>
                  @if (editingId() === c.id) {
                    <input type="text" [(ngModel)]="editName" (keydown.enter)="saveEdit(c)" />
                  } @else {
                    {{ c.name }}
                  }
                </td>
                <td class="muted">{{ c.slug }}</td>
                <td class="pos">
                  @if (editingId() === c.id) {
                    <input type="number" [(ngModel)]="editPosition" />
                  } @else {
                    {{ c.position }}
                  }
                </td>
                <td class="actions">
                  @if (editingId() === c.id) {
                    <button class="btn btn-sm" (click)="saveEdit(c)">Save</button>
                    <button class="btn btn-outline btn-sm" (click)="editingId.set(null)">Cancel</button>
                  } @else {
                    <button class="btn btn-outline btn-sm" (click)="startEdit(c)">Edit</button>
                    <button class="btn btn-danger btn-sm" (click)="remove(c)">Delete</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </div>
  `,
  styles: `
    .panel { padding: 1.25rem; max-width: 720px; }
    .add-row { display: flex; gap: 0.5rem; margin-bottom: 1.25rem; }
    .add-row input { max-width: 320px; }
    .pos { width: 90px; }
    .actions { text-align: right; white-space: nowrap; }
    .actions .btn { margin-left: 0.4rem; }
  `,
})
export class AdminCategories {
  private api = inject(ApiService);

  categories = signal<Category[]>([]);
  editingId = signal<number | null>(null);
  error = signal('');
  newName = '';
  editName = '';
  editPosition = 0;

  constructor() {
    this.load();
  }

  add(): void {
    const name = this.newName.trim();
    if (!name) return;
    this.api.adminCreateCategory(name, this.categories().length).subscribe({
      next: () => {
        this.newName = '';
        this.error.set('');
        this.load();
      },
      error: (err) => this.error.set(err.error?.error ?? 'Could not create category.'),
    });
  }

  startEdit(category: Category): void {
    this.editingId.set(category.id);
    this.editName = category.name;
    this.editPosition = category.position;
  }

  saveEdit(category: Category): void {
    const name = this.editName.trim();
    if (!name) return;
    this.api.adminUpdateCategory(category.id, name, this.editPosition).subscribe({
      next: () => {
        this.editingId.set(null);
        this.error.set('');
        this.load();
      },
      error: (err) => this.error.set(err.error?.error ?? 'Could not update category.'),
    });
  }

  remove(category: Category): void {
    if (!confirm(`Delete "${category.name}"? Products in it will become uncategorized.`)) return;
    this.api.adminDeleteCategory(category.id).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(err.error?.error ?? 'Could not delete category.'),
    });
  }

  private load(): void {
    this.api.listCategories().subscribe((categories) => this.categories.set(categories));
  }
}
