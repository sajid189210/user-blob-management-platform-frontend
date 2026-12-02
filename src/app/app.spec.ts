import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withDisabledInitialNavigation } from '@angular/router';
import { Store } from '@ngrx/store';
import { of, Subject, throwError } from 'rxjs';
import { App } from './app';
import { AuthService } from './core/service/auth.service';
import { HealthService } from './core/service/health.service';

describe('App', () => {
  let healthCheck: jasmine.Spy;
  let refreshToken: jasmine.Spy;
  let dispatch: jasmine.Spy;

  beforeEach(async () => {
    healthCheck = jasmine.createSpy('check').and.returnValue(new Subject<void>());
    refreshToken = jasmine.createSpy('refreshToken').and.returnValue(of({
      data: {
        user: { id: 'user-id', name: 'User', email: 'user@example.com' },
        accessToken: 'access-token',
      },
      message: 'ok',
    }));
    dispatch = jasmine.createSpy('dispatch');

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([], withDisabledInitialNavigation()),
        { provide: HealthService, useValue: { check: healthCheck } },
        { provide: AuthService, useValue: { refreshToken } },
        { provide: Store, useValue: { dispatch } },
      ]
    }).compileComponents();
  });

  it('keeps the app behind the loading screen until the server responds', () => {
    const router = TestBed.inject(Router);
    spyOn(router, 'initialNavigation').and.callFake(() => {
      expect(dispatch).toHaveBeenCalled();
    });

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Connecting to server');
    expect(compiled.querySelector('router-outlet')).not.toBeNull();
    expect(router.initialNavigation).not.toHaveBeenCalled();

    healthCheck.calls.mostRecent().returnValue.next();
    fixture.detectChanges();

    expect(compiled.querySelector('router-outlet')).not.toBeNull();
    expect(refreshToken).toHaveBeenCalled();
    expect(router.initialNavigation).toHaveBeenCalledTimes(1);
  });

  it('shows a retry option when the server cannot be reached', () => {
    healthCheck.and.returnValues(
      throwError(() => new Error('offline')),
      new Subject<void>(),
    );
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Unable to connect');
    expect(compiled.querySelector('button')?.textContent).toContain('Try again');

    compiled.querySelector('button')?.click();
    fixture.detectChanges();

    expect(compiled.querySelector('h1')?.textContent).toContain('Connecting to server');
  });
});
