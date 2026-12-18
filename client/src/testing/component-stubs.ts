import {Component, Input} from '@angular/core';

@Component({selector: 'app-toolbar-master', template: ''})
export class ToolbarMasterStub {
  @Input() showHomeIcon = false;
  @Input() showSaveIcon = false;
  @Input() showGameMenu = false;
  @Input() showQuestionProgress = false;
}

@Component({selector: 'app-play-ui', template: ''})
export class PlayUiStub {
  @Input() isMaster = false;
}
