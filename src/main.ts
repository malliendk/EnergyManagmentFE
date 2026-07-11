import {bootstrapApplication} from '@angular/platform-browser';
import {AppComponent} from './app/app.component';
import {provideHttpClient, withInterceptors} from '@angular/common/http';
import {importProvidersFrom} from '@angular/core';
import {provideRouter} from '@angular/router';
import {BrowserAnimationsModule} from '@angular/platform-browser/animations';
import {provideToastr} from 'ngx-toastr';
import {routes} from './app/app.routes';
import {httpErrorInterceptor} from './app/core/errors/http-error.interceptor';

bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptors([httpErrorInterceptor])),
    importProvidersFrom(BrowserAnimationsModule),
    provideToastr({positionClass: 'toast-top-right', timeOut: 4000}),
  ]
}).catch(err => console.error('Error bootstrapping application:', err));
