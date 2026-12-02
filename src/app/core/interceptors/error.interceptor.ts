import { HttpEvent, HttpInterceptorFn, HttpRequest, HttpHandlerFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { Router } from '@angular/router';
import { BehaviorSubject, catchError, filter, Observable, switchMap, take, throwError } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { NotificationService } from '../service/notification.service';
import { loginSuccess, logout } from '../../store/auth/auth.actions';
import { getHttpErrorMessage } from './http-error-message';
import { selectAccessToken } from '../../store/auth/auth.selectors';
import { AuthState } from '../../store/auth/auth.state';

let isRefreshing = false;
const refreshSubject = new BehaviorSubject<boolean | null>(null);

function refreshTokens(
  store: Store<{ auth: AuthState }>,
  authService: AuthService,
  router: Router,
  notification: NotificationService,
): Observable<boolean> {
  isRefreshing = true;
  refreshSubject.next(null);

  return authService.refreshToken().pipe(
    switchMap((res) => {
      isRefreshing = false;
      store.dispatch(loginSuccess({ user: res.data.user, accessToken: res.data.accessToken }));
      refreshSubject.next(true);
      return [true];
    }),
    catchError((refreshErr) => {
      isRefreshing = false;
      authService.logout().subscribe({ error: () => {} });
      store.dispatch(logout());
      router.navigate(['/login']);
      notification.error('Session expired. Please log in again.');
      refreshSubject.next(false);
      return throwError(() => refreshErr);
    }),
  );
}

function retryWithNewToken(
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
  store: Store<{ auth: AuthState }>,
): Observable<HttpEvent<unknown>> {
  return store.select(selectAccessToken).pipe(
    take(1),
    switchMap((token) => {
      const cloned = req.clone({ setHeaders: { Authorization: `Bearer ${token ?? ''}` } });
      return next(cloned);
    }),
  );
}

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const store = inject(Store<{ auth: AuthState }>);
  const router = inject(Router);
  const authService = inject(AuthService);
  const notification = inject(NotificationService);

  return next(req).pipe(
    catchError((err) => {
      if (err.status === 401
        && !req.url.includes('/auth/login')
        && !req.url.includes('/auth/signup')
        && !req.url.includes('/auth/refresh-token')
        && !req.url.includes('/auth/logout')
      ) {
        if (!isRefreshing) {
          return refreshTokens(store, authService, router, notification).pipe(
            switchMap(() => retryWithNewToken(req, next, store)),
          );
        }

        return refreshSubject.pipe(
          filter(result => result !== null),
          take(1),
          switchMap((result) => {
            if (result) {
              return retryWithNewToken(req, next, store);
            }
            return throwError(() => err);
          }),
        );
      }

      if (!req.url.endsWith('/health')) {
        notification.error(getHttpErrorMessage(err));
      }
      return throwError(() => err);
    }),
  );
};
