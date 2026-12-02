import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpRequest, HttpHandlerFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { Router } from '@angular/router';
import { BehaviorSubject, catchError, filter, Observable, switchMap, take, throwError } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { NotificationService } from '../service/notification.service';
import { loginSuccess, logout } from '../../store/auth/auth.actions';
import { getHttpErrorMessage } from './http-error-message';
import { selectAccessToken } from '../../store/auth/auth.selectors';
import { IAuthState } from '../../store/auth/auth.state';

let isRefreshing = false;
const refreshSubject = new BehaviorSubject<boolean | null>(null);

function refreshTokens(
  store: Store<{ auth: IAuthState }>,
  authService: AuthService,
  router: Router,
  notification: NotificationService,
): Observable<boolean> {
  isRefreshing = true;
  refreshSubject.next(null);

  return authService.refreshToken().pipe(
    switchMap((res) => {
      store.dispatch(loginSuccess({ user: res.data.user, accessToken: res.data.accessToken }));
      isRefreshing = false;
      refreshSubject.next(true);
      return [true];
    }),
    catchError((refreshError: unknown) => {
      isRefreshing = false;
      refreshSubject.next(false);

      if (refreshError instanceof HttpErrorResponse && refreshError.status === 401) {
        authService.logout().subscribe({ error: () => { } });
        store.dispatch(logout());
        router.navigate(['/login']);
      }

      notification.error(getHttpErrorMessage(refreshError));
      return throwError(() => refreshError);
    }),
  );
}

function retryWithNewToken(
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
  store: Store<{ auth: IAuthState }>,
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
  const store = inject(Store<{ auth: IAuthState }>);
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
            return throwError(() => new Error('Authentication failed'));
          }),
        );
      }

      if (!req.url.endsWith('/health') && !req.url.includes('/auth/refresh-token')) {
        notification.error(getHttpErrorMessage(err));
      }
      return throwError(() => err);
    }),
  );
};
