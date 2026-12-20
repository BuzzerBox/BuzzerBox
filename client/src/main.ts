import { enableProdMode, provideZoneChangeDetection } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';

import {installThemeDefaults} from './app/themes/design';
import { AppModule } from './app/app.module';
import { environment } from './environments/environment';

if (environment.production) {
  enableProdMode();
}

installThemeDefaults();

async function start(): Promise<void> {
  if (window.parent !== window && new URLSearchParams(location.search).has('themePreview')) {
    // the theme editor's preview: the screens' components with sample data, in a frame of the master
    const {startPreview} = await import('./app/themes/preview');
    await startPreview();
  } else {
    await platformBrowserDynamic().bootstrapModule(AppModule, {applicationProviders: [provideZoneChangeDetection()]});
  }
}

start().catch(err => console.error(err));
