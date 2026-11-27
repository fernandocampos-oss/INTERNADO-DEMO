import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';

// Constructed only inside the preparation client, never registered globally.
export class PreparacionHttpInterceptor implements HttpInterceptor {
    intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
        if (!request.url.includes('/api/preparacion/v1')) {
            return throwError(() => new Error('Preparation client requires its own relative API path'));
        }
        return next.handle(request.clone({ withCredentials: true, headers: request.headers.delete('Authorization') }));
    }
}
