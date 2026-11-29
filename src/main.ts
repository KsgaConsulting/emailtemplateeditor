import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { launchMode } from './app/repository';
import { SelectorApp } from './app/selector';
import { SettingsApp } from './app/settings';

const mode = launchMode(window.location.search);
bootstrapApplication(mode === 'settings' ? SettingsApp : mode === 'selector' ? SelectorApp : App, appConfig)
  .catch((err) => console.error(err));
