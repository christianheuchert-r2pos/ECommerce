import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AuthService } from './auth.service';

/** Attaches the admin JWT to /api/admin requests (except login) and logs
 *  out on 401 responses so an expired token lands back on the login page. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const isAdminCall = req.url.startsWith('/api/admin') && !req.url.endsWith('/login');

  if (isAdminCall && auth.token) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${auth.token}` } });
  }

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      if (isAdminCall && err.status === 401) {
        auth.logout();
      }
      return throwError(() => err);
    }),
  );
};
