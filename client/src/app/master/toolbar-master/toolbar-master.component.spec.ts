import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatMenuModule} from '@angular/material/menu';
import {MatToolbarModule} from '@angular/material/toolbar';
import {RouterLink, provideRouter} from '@angular/router';
import {NEVER} from 'rxjs';
import {LanguageSwitchComponent} from '../../i18n/language-switch.component';
import {provideTestGame} from '../../../testing/game';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ToolbarMasterComponent } from './toolbar-master.component';

describe('ToolbarMasterComponent', () => {
  let component: ToolbarMasterComponent;
  let fixture: ComponentFixture<ToolbarMasterComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      teardown: {destroyAfterEach: true},
      imports: [MatButtonModule, MatIconModule, MatMenuModule, MatToolbarModule, RouterLink, LanguageSwitchComponent],
      providers: [provideRouter([]), provideTestGame({observeAutosaveInfo: () => NEVER})],
      declarations: [ ToolbarMasterComponent ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(ToolbarMasterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('[CU0147] should create', () => {
    expect(component).toBeTruthy();
  });
});
