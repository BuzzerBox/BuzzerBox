import {NgModule} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MatButtonToggleModule} from '@angular/material/button-toggle';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatIconModule} from '@angular/material/icon';
import {MatInputModule} from '@angular/material/input';
import {MatListModule} from '@angular/material/list';
import {MatProgressBarModule} from '@angular/material/progress-bar';
import {TranslocoModule} from '@jsverse/transloco';
import {FileDropEventsDirective} from '../file-drop-events.directive';
import {StorageLocationsComponent} from '../storage-locations/storage-locations.component';
import {MediaBrowserComponent} from './media-browser.component';

// Shared by the game manager and the theme editor without bringing in the master's routes.
@NgModule({
  imports: [FormsModule, MatButtonModule, MatButtonToggleModule, MatFormFieldModule, MatIconModule, MatInputModule,
    MatListModule, MatProgressBarModule, TranslocoModule],
  declarations: [FileDropEventsDirective, StorageLocationsComponent, MediaBrowserComponent],
  exports: [FileDropEventsDirective, StorageLocationsComponent, MediaBrowserComponent]
})
export class StorageBrowserModule {}
