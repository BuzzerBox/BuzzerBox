import {Subject} from 'rxjs';
import {MatDialog} from '@angular/material/dialog';
import {Router} from '@angular/router';
import {MatSnackBar} from '@angular/material/snack-bar';
import {IGameVersionInfo, IQuestion, IStorageLocation} from '../../../../../shared/shared';
import {GameService} from '../../services/game.service';
import {StorageService} from '../../services/storage.service';
import {SetupComponent} from './setup.component';

describe('SetupComponent drafts', () => {
  let component: SetupComponent;
  let storage: jasmine.SpyObj<StorageService>;
  let snackBar: jasmine.SpyObj<MatSnackBar>;

  const saved = (version: number, overwritten: boolean, isDraft = true): IGameVersionInfo & {unchanged: boolean, overwritten: boolean} =>
    ({version, savedAt: '', questionCount: 1, stateCount: 0, missingMediaCount: 0, isDraft, unchanged: false, overwritten});

  beforeEach(() => {
    const game = {useAsMaster: () => undefined} as unknown as GameService;
    storage = jasmine.createSpyObj<StorageService>('StorageService', ['saveVersion']);
    snackBar = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);
    component = new SetupComponent(game, storage, snackBar, {} as Router, {} as MatDialog);
    (component as unknown as {initQuestionsFormControls: (questions: IQuestion[]) => void})
      .initQuestionsFormControls([{text: 'Frage', show: false, answers: []}]);
    component.ref = {location: {id: 'box'} as IStorageLocation, gameName: 'Quiz'};
  });

  it('[CU0143] saves over the version it edits, which the server overwrites while it is a draft', async () => {
    component.loadedVersion = 4;
    storage.saveVersion.and.resolveTo(saved(4, true));
    await component.saveGame();
    expect(storage.saveVersion.calls.mostRecent().args[5]).toBe(4);
    expect(snackBar.open.calls.mostRecent().args[0]).toBe('Der Entwurf, Version 4, wurde gespeichert.');
    expect(component.loadedIsDraft).toBeTrue();
  });

  it('[CU0144] goes on from the new version once the played one got a successor', async () => {
    component.loadedVersion = 4;
    storage.saveVersion.and.resolveTo(saved(5, false));
    await component.saveGame();
    expect(snackBar.open.calls.mostRecent().args[0]).toBe('Version 5 wurde gespeichert.');
    expect(component.loadedVersion).toBe(5);
    expect(component.latestVersion).toBe(5);
  });

  it('[CU0319] restores IDs and media after reordering and undoing a deletion in another pool', () => {
    const undo = new Subject<void>();
    snackBar.open.and.returnValue({onAction: () => undo} as never);
    component.addCopiedQuestions([{text: 'Zwei', show: false, answers: [], id: 'two',
      mediaDetails: {fileSrc: 'photos', slides: ['photos/1.jpg', 'photos/2.jpg']}}]);
    component.moveQuestion(1, -1);
    const group = component.editor.group;
    const ids = group.questions.map(q => q.id);
    expect(ids[0]).toBe('two');
    component.removeQuestion(0, new MouseEvent('click'));
    component.addRound(true);
    component.openGroup(component.editor.round, component.editor.board.tiles[0]);
    undo.next();
    expect(component.editor.round).toBe(group.round);
    expect(group.questions.map(q => q.id)).toEqual(ids);
    expect(group.questions[0].mediaDetails.slides).toEqual(['photos/1.jpg', 'photos/2.jpg']);
  });

  it('[CU0320] keeps an unfinished pool editable when saving fails and retries the same draft', async () => {
    component.loadedVersion = 2;
    component.addRound(true);
    const round = component.editor.round;
    const tile = component.editor.board.tiles[0];
    component.openGroup(round, tile);
    component.addCopiedQuestions([{text: 'Unfinished', show: false, answers: []}]);
    expect(component.isComplete('question0')).toBeFalse();
    storage.saveVersion.and.rejectWith(new Error('Offline'));
    await component.saveGame();
    expect(component.saveError).toBeTruthy();
    expect(component.dirty).toBeTrue();
    expect(component.saving).toBeFalse();
    expect(tile.questions[0].text).toBe('Unfinished');
    component.getQuestionFormGroup('question0').get('solution').setValue('Answer');
    storage.saveVersion.and.resolveTo(saved(2, true));
    await component.saveGame();
    expect(tile.questions[0].solution).toBe('Answer');
    expect(component.savedVersion).toBe(2);
    expect(component.dirty).toBeFalse();
  });
});
