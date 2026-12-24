import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { launchMode } from './app/repository';
import { SelectorApp } from './app/selector';
import { SettingsApp } from './app/settings';
import { TransferApp } from './app/transfer-app';

function keepSmall(): boolean {
  try {
    return JSON.parse(new URLSearchParams(window.location.search).get('data') ?? '{}')?.simple === true;
  } catch {
    return false;
  }
}

function openFullScreen(): void {
  if (window.parent === window || keepSmall()) return;
  let tries = 0;
  const timer = window.setInterval(() => {
    try {
      const expand = [...window.parent.document.querySelectorAll<HTMLElement>('button[data-id^="dialogResizeIconButton"]')].filter((b) => b.querySelector('.MiniExpand-symbol'));
      const last = expand[expand.length - 1];
      if (last) {
        last.click();
        window.clearInterval(timer);
      } else if (++tries > 25) {
        window.clearInterval(timer);
      }
    } catch {
      window.clearInterval(timer);
    }
  }, 150);
}
openFullScreen();

const mode = launchMode(window.location.search);
bootstrapApplication(mode === 'settings' ? SettingsApp : mode === 'selector' ? SelectorApp : mode === 'transfer' ? TransferApp : App, appConfig)
  .catch((err) => console.error(err));
