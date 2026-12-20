import { enableProdMode, provideZoneChangeDetection } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';

import {installThemeDefaults} from './app/themes/design';
import { AppModule } from './app/app.module';
import { environment } from './environments/environment';
import { KioskHelper } from './app/helper/kiosk.helper';
import { registerClientExtensions } from './app/extensions/extensions';

if (environment.production) {
  enableProdMode();
}

// their box settings and texts, which Angular's parts read
registerClientExtensions();

installThemeDefaults();

async function start(): Promise<void> {
  if (window.parent !== window && new URLSearchParams(location.search).has('themePreview')) {
    const {startPreview} = await import('./app/themes/preview');
    await startPreview();
  } else {
    KioskHelper.apply();
    await platformBrowserDynamic().bootstrapModule(AppModule, {applicationProviders: [provideZoneChangeDetection()]});
  }
}

start().catch(err => console.error(err));
