import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class HealthService {
  private readonly _http = inject(HttpClient);

  check(): Observable<void> {
    return this._http.get<void>(`${environment.apiUrl}/health`);
  }
}
