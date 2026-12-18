import {Component, EventEmitter, Input, Output} from '@angular/core';
import {DragDropModule} from '@angular/cdk/drag-drop';
import {TextFieldModule} from '@angular/cdk/text-field';
import {ReactiveFormsModule} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MatButtonToggleModule} from '@angular/material/button-toggle';
import {MatCheckboxModule} from '@angular/material/checkbox';
import {MatExpansionModule} from '@angular/material/expansion';
import {MatIconModule} from '@angular/material/icon';
import {MatInputModule} from '@angular/material/input';
import {MatProgressSpinnerModule} from '@angular/material/progress-spinner';
import {MatSlideToggleModule} from '@angular/material/slide-toggle';
import {MatStepperModule} from '@angular/material/stepper';
import {RouterLink, provideRouter} from '@angular/router';
import {IStorageLocation} from '../../../../../shared/shared';
import {ToolbarMasterStub} from '../../../testing/component-stubs';
import {provideTestGame} from '../../../testing/game';
import {IGameRef} from '../../services/storage.service';
import {IMediaSelection} from '../interfaces/IMediaSelection';
import {MediaQuestionDisplayOrderConfigurationComponent} from '../media-question-display-order-configuration/media-question-display-order-configuration.component';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SetupComponent } from './setup.component';

@Component({selector: 'app-storage-locations', template: ''})
class StorageLocationsStub {
  @Input() initialId: string;
  @Output() selectedChange = new EventEmitter<IStorageLocation | null>();
}

@Component({selector: 'app-select-media', template: ''})
class SelectMediaStub {
  @Input() game: IGameRef;
  @Input() fileLocation: string;
  @Input() slides: string[] | null;
  @Output() locationChange = new EventEmitter<IMediaSelection>();
}

describe('SetupComponent', () => {
  let component: SetupComponent;
  let fixture: ComponentFixture<SetupComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      teardown: {destroyAfterEach: true},
      imports: [
        DragDropModule, TextFieldModule, ReactiveFormsModule, RouterLink,
        MatButtonModule, MatButtonToggleModule, MatCheckboxModule, MatExpansionModule,
        MatIconModule, MatInputModule, MatProgressSpinnerModule, MatSlideToggleModule, MatStepperModule,
        ToolbarMasterStub, StorageLocationsStub, SelectMediaStub, MediaQuestionDisplayOrderConfigurationComponent
      ],
      providers: [provideRouter([]), provideTestGame()],
      declarations: [ SetupComponent ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(SetupComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('[CU0145] should create', () => {
    expect(component).toBeTruthy();
  });
});
