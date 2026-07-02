import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { ApiService } from './api.service';
import { Admin } from './models';

const TOKEN_KEY = 'shop.admin.token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(ApiService);
  private router = inject(Router);

  readonly admin = signal<Admin | null>(null);
  readonly isLoggedIn = computed(() => this.token !== null);

  get token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  login(email: string, password: string) {
    return this.api.login(email, password).pipe(
      tap(({ token, admin }) => {
        localStorage.setItem(TOKEN_KEY, token);
        this.admin.set(admin);
      }),
    );
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    this.admin.set(null);
    this.router.navigate(['/admin/login']);
  }
}
