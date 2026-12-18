import {Router} from '@angular/router';
import {MatDialog} from '@angular/material/dialog';
import {MatSnackBar} from '@angular/material/snack-bar';
import {IQuestion} from '../../../../../shared/shared';
import {GameService} from '../../services/game.service';
import {StorageService} from '../../services/storage.service';
import {SetupComponent} from './setup.component';

describe('SetupComponent copied questions', () => {
  let component: SetupComponent;
  let editor: {initQuestionsFormControls: (questions: IQuestion[] | null) => void, buildSetupQuestionsObject: () => IQuestion[]};

  const question = (text: string): IQuestion => ({text, show: true, answers: [{text: 'x', isCorrect: true}, {text: 'y', isCorrect: false},
    {text: 'z', isCorrect: false}, {text: 'w', isCorrect: false}]});

  beforeEach(() => {
    const game = {useAsMaster: () => undefined} as unknown as GameService;
    const snackBar = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);
    component = new SetupComponent(game, {} as StorageService, snackBar, {} as Router, {} as MatDialog);
    editor = component as unknown as typeof editor;
  });

  it('[CU0141] adds them after the questions there are', () => {
    editor.initQuestionsFormControls([question('Eins')]);
    component.addCopiedQuestions([question('Zwei'), {...question('Drei'), mediaDetails: {fileSrc: 'b (2).mp4'}}]);
    const saved = editor.buildSetupQuestionsObject();
    expect(saved.map(q => q.text)).toEqual(['Eins', 'Zwei', 'Drei']);
    expect(saved[2].mediaDetails.fileSrc).toBe('b (2).mp4');
  });

  it('[CU0142] replaces the empty question a new game starts with', () => {
    editor.initQuestionsFormControls(null);
    component.addCopiedQuestions([question('Zwei')]);
    expect(editor.buildSetupQuestionsObject().map(q => q.text)).toEqual(['Zwei']);
  });
});
