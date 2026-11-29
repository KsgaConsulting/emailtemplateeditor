import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';
import { hasXrm, LocalRepository, Repository, XrmRepository } from './repository';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    { provide: Repository, useClass: hasXrm() ? XrmRepository : LocalRepository },
  ],
};
