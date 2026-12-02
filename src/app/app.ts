import { Component, OnInit, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterOutlet } from '@angular/router';
import { Store } from '@ngrx/store';
import { catchError, map, of, switchMap, tap, timeout, throwError } from 'rxjs';
import { AuthService } from './core/service/auth.service';
import { HealthService } from './core/service/health.service';
import { loginSuccess } from './store/auth/auth.actions';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit {
  protected readonly connectionState = signal<'checking' | 'connected' | 'error'>('checking');

  private readonly healthService = inject(HealthService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private hasStartedRouter = false;

  ngOnInit(): void {
    this.connectToServer();
  }

  protected retryConnection(): void {
    this.connectToServer();
  }

  private connectToServer(): void {
    this.connectionState.set('checking');

    this.healthService.check().pipe(
      timeout({ first: 8000 }),
      switchMap(() => this.authService.refreshToken().pipe(
        timeout({ first: 8000 }),
        tap((res) => {
          this.store.dispatch(loginSuccess({
            user: res.data.user,
            accessToken: res.data.accessToken,
          }));
        }),
        catchError((error: unknown) => {
          if (error instanceof HttpErrorResponse && error.status === 401) {
            return of(null);
          }
          return throwError(() => error);
        }),
        map(() => 'connected' as const),
      )),
    ).subscribe({
      next: (state) => {
        this.connectionState.set(state);
        if (!this.hasStartedRouter) {
          this.hasStartedRouter = true;
          this.router.initialNavigation();
        }
      },
      error: () => this.connectionState.set('error'),
    });
  }
}
