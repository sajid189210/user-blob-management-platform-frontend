import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { of, throwError } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { NotificationService } from '../service/notification.service';
import { errorInterceptor } from './error.interceptor';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let httpTestingController: HttpTestingController;
  let refreshToken: jasmine.Spy;
  let logout: jasmine.Spy;
  let dispatch: jasmine.Spy;
  let navigate: jasmine.Spy;
  let notifyError: jasmine.Spy;

  beforeEach(() => {
    refreshToken = jasmine.createSpy('refreshToken');
    logout = jasmine.createSpy('logout').and.returnValue(of({ data: null, message: 'Logged out' }));
    dispatch = jasmine.createSpy('dispatch');
    navigate = jasmine.createSpy('navigate');
    notifyError = jasmine.createSpy('error');

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { refreshToken, logout } },
        { provide: Store, useValue: { select: () => of('new-access-token'), dispatch } },
        { provide: Router, useValue: { navigate } },
        { provide: NotificationService, useValue: { error: notifyError } },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('refreshes an expired access token and retries with the new token', () => {
    refreshToken.and.returnValue(of({
      data: {
        user: { id: 'user-id', name: 'User', email: 'user@example.com' },
        accessToken: 'new-access-token',
      },
      message: 'Token refreshed',
    }));

    let response: unknown;
    http.get('/posts').subscribe((value) => response = value);
    httpTestingController.expectOne('/posts').flush(
      { message: 'Access token expired' },
      { status: 401, statusText: 'Unauthorized' },
    );

    const retryRequest = httpTestingController.expectOne('/posts');
    expect(retryRequest.request.headers.get('Authorization')).toBe('Bearer new-access-token');
    retryRequest.flush({ data: [] });

    expect(response).toEqual({ data: [] });
    expect(dispatch).toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('keeps the user session on a transient refresh failure', () => {
    refreshToken.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 503,
      statusText: 'Service Unavailable',
    })));

    let receivedError: unknown;
    http.get('/posts').subscribe({ error: (error: unknown) => receivedError = error });
    httpTestingController.expectOne('/posts').flush(
      { message: 'Access token expired' },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(receivedError).toEqual(jasmine.any(HttpErrorResponse));
    expect((receivedError as HttpErrorResponse).status).toBe(503);
    expect(logout).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledWith(
      'The service is temporarily unavailable. Please try again.',
    );
  });

  it('logs out when the backend rejects the refresh token', () => {
    refreshToken.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 401,
      statusText: 'Unauthorized',
      error: { message: 'Your session has expired. Please sign in again.' },
    })));

    http.get('/posts').subscribe({ error: () => undefined });
    httpTestingController.expectOne('/posts').flush(
      { message: 'Access token expired' },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(logout).toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/login']);
    expect(notifyError).toHaveBeenCalledWith(
      'Your session has expired. Please sign in again.',
    );
  });
});
