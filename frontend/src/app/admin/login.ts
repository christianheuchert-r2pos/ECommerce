import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-admin-login',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="login-page">
      <form [formGroup]="form" (ngSubmit)="submit()" class="card login-card">
        <h1>Admin sign in</h1>
        <div class="field">
          <label for="email">Email</label>
          <input id="email" type="email" formControlName="email" autocomplete="username" />
        </div>
        <div class="field">
          <label for="password">Password</label>
          <input id="password" type="password" formControlName="password" autocomplete="current-password" />
        </div>
        @if (error()) {
          <div class="alert alert-error">{{ error() }}</div>
        }
        <button class="btn submit" type="submit" [disabled]="submitting()">
          {{ submitting() ? 'Signing in…' : 'Sign in' }}
        </button>
        <a routerLink="/" class="muted back">← Back to shop</a>
      </form>
    </div>
  `,
  styles: `
    .login-page {
      min-height: 100vh;
      display: flex; align-items: center; justify-content: center;
      background: var(--bg-soft);
      padding: 1rem;
    }
    .login-card { width: 100%; max-width: 380px; padding: 2rem; }
    h1 { font-size: 1.4rem; margin-bottom: 1.25rem; }
    .submit { width: 100%; }
    .back { display: block; text-align: center; margin-top: 1rem; font-size: 0.9rem; }
    .back:hover { color: var(--text); }
  `,
})
export class AdminLogin {
  private auth = inject(AuthService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  submitting = signal(false);
  error = signal('');

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  submit(): void {
    if (this.form.invalid) {
      this.error.set('Enter your email and password.');
      return;
    }
    this.error.set('');
    this.submitting.set(true);
    const { email, password } = this.form.getRawValue();
    this.auth.login(email, password).subscribe({
      next: () => this.router.navigate(['/admin']),
      error: (err) => {
        this.submitting.set(false);
        this.error.set(err.status === 401 ? 'Invalid email or password.' : 'Sign in failed. Is the server running?');
      },
    });
  }
}
