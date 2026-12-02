import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Store } from '@ngrx/store';
import { catchError, map, of, switchMap, tap, timeout } from 'rxjs';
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
  private readonly store = inject(Store);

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
        catchError(() => of(null)),
        map(() => 'connected' as const),
      )),
    ).subscribe({
      next: (state) => this.connectionState.set(state),
      error: () => this.connectionState.set('error'),
    });
  }
}
