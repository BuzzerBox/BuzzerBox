import { NgModule } from '@angular/core';
import {TranslocoModule} from '@jsverse/transloco';
import { CommonModule } from '@angular/common';
import { MainComponent } from './main/main.component';
import {ScreenRoutingModule} from './screen.routing.module';
import {SharedModule} from '../shared/shared.module';
import {MatIconModule} from '@angular/material/icon';
import {MatProgressSpinnerModule} from '@angular/material/progress-spinner';
import {MatCardModule} from '@angular/material/card';



@NgModule({
  declarations: [
    MainComponent
  ],
  imports: [
    CommonModule,
    ScreenRoutingModule,
    SharedModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatCardModule,
    TranslocoModule
  ]
})
export class ScreenModule { }
