import {HttpErrorResponse, HttpInterceptorFn} from '@angular/common/http';
import {inject} from '@angular/core';
import {ToastrService} from 'ngx-toastr';
import {catchError, throwError} from 'rxjs';

/**
 * Spring's default problem-JSON error body: `{status, error, message, path, timestamp}`
 * for framework-level failures, or `{message}` for hand-thrown validation errors
 * (`ResponseStatusException`/`@ControllerAdvice`). Both shapes end up with a
 * usable `.message` (or `.error.message` when Spring wraps it once more).
 */
interface ProblemBody {
  message?: string;
  error?: string | {message?: string};
}

/**
 * One HTTP error interceptor for the whole app (FRONTEND_ARCHITECTURE.md §8):
 * parses the backend's problem-JSON and routes it to a toast. 4xx validation
 * failures (bad placement, insufficient funds, …) are warnings — the user did
 * something the game rejected, not a broken app. 5xx/network failures are
 * errors. Components no longer read `error.error.message` themselves.
 */
export const httpErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const toastr = inject(ToastrService);

  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse) {
        const message = extractMessage(err);
        if (err.status === 0) {
          toastr.error('Cannot reach the server. Check your connection and try again.', 'Network error');
        } else if (err.status >= 500) {
          toastr.error(message ?? 'Something went wrong on the server.', 'Server error');
        } else if (err.status >= 400) {
          toastr.warning(message ?? 'That action could not be completed.', 'Action failed');
        }
      }
      return throwError(() => err);
    }),
  );
};

function extractMessage(err: HttpErrorResponse): string | undefined {
  const body = err.error as ProblemBody | string | undefined;
  if (typeof body === 'string' && body.trim() !== '') {
    return body;
  }
  if (body && typeof body === 'object') {
    if (typeof body.message === 'string') {
      return body.message;
    }
    if (typeof body.error === 'object' && body.error?.message) {
      return body.error.message;
    }
    if (typeof body.error === 'string') {
      return body.error;
    }
  }
  return err.message;
}
