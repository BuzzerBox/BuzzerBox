import {MatDialogRef} from '@angular/material/dialog';
import {MatSnackBar} from '@angular/material/snack-bar';
import {IGameDefinition, IGameInfo, IQuestion, IQuestionCopyResult, IStorageLocation} from '../../../../../shared/shared';
import {IGameRef, StorageService} from '../../services/storage.service';
import {DialogCopyQuestionsComponent, TDialogCopyQuestionsResult} from './dialog-copy-questions.component';

describe('DialogCopyQuestionsComponent', () => {
  const box = {id: 'box', type: 'box', name: 'BuzzerBox'} as IStorageLocation;
  const target: IGameRef = {location: box, gameName: 'Neu'};
  const question = (text: string, mediaDetails?: IQuestion['mediaDetails']): IQuestion =>
    ({text, show: true, answers: [{text: 'x', isCorrect: true}], mediaDetails});
  const questions = [question('Eins'), question('Zwei', {fileSrc: 'a.jpg'}), question('Drei', {fileSrc: 'trip', slides: ['trip/1.jpg', 'trip/2.jpg']})];

  let storage: jasmine.SpyObj<StorageService>;
  let dialogRef: jasmine.SpyObj<MatDialogRef<DialogCopyQuestionsComponent, TDialogCopyQuestionsResult>>;
  let snackBar: jasmine.SpyObj<MatSnackBar>;
  let component: DialogCopyQuestionsComponent;

  beforeEach(() => {
    storage = jasmine.createSpyObj<StorageService>('StorageService', ['listGames', 'getVersion', 'copyQuestions']);
    storage.listGames.and.resolveTo([
      {name: 'Alt', latestVersion: 3} as IGameInfo,
      {name: 'Leer', latestVersion: null} as IGameInfo,
      {name: 'Neu', latestVersion: 1} as IGameInfo
    ]);
    storage.getVersion.and.resolveTo({version: 3, questions} as IGameDefinition);
    dialogRef = jasmine.createSpyObj('MatDialogRef', ['close']);
    snackBar = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);
    component = new DialogCopyQuestionsComponent({game: target}, storage, dialogRef, snackBar);
  });

  it('[CU0085] offers the games with questions, this one too', async () => {
    await component.chooseLocation(box);
    expect(component.games.map(game => game.name)).toEqual(['Alt', 'Neu']);
    expect(component.isThisGame(component.games[1])).toBeTrue();
  });

  it('[CU0086] copies the picked questions in the order of the other game and closes with them', async () => {
    const copied: IQuestionCopyResult = {questions: [questions[0], questions[2]], missingMedia: []};
    storage.copyQuestions.and.resolveTo(copied);
    await component.chooseLocation(box);
    await component.chooseGame('Alt');
    expect(component.getMediaIcon(questions[1])).toBe('image');
    expect(component.getMediaIcon(questions[2])).toBe('burst_mode');
    component.toggle(2);
    component.toggle(0);
    await component.copy();
    expect(storage.copyQuestions).toHaveBeenCalledOnceWith(target, {location: box, gameName: 'Alt'}, 3, [0, 2]);
    expect(dialogRef.close).toHaveBeenCalledOnceWith(copied.questions);
    expect(snackBar.open).not.toHaveBeenCalled();
  });

  it('[CU0087] says which media the other game doesn\'t have', async () => {
    storage.copyQuestions.and.resolveTo({questions: [questions[1]], missingMedia: ['a.jpg']});
    await component.chooseLocation(box);
    await component.chooseGame('Alt');
    component.toggleAll();
    expect(component.areAllSelected()).toBeTrue();
    await component.copy();
    expect(snackBar.open.calls.mostRecent().args[0]).toContain('a.jpg');
  });

  it('[CU0088] copies nothing without a picked question', async () => {
    await component.chooseLocation(box);
    await component.chooseGame('Alt');
    await component.copy();
    expect(storage.copyQuestions).not.toHaveBeenCalled();
  });

  it('[CU0323] checks completeness before copying a reserve into a classic list by ID', async () => {
    const spare = {text: '', show: false, answers: [], id: 'spare'};
    storage.getVersion.and.resolveTo({formatVersion: 5, kind: 'game', version: 3, savedAt: '', rounds: [
      {mode: 'classic', id: 'r', name: 'A', questions: [], unassignedQuestions: [spare]}]});
    component = new DialogCopyQuestionsComponent({game: target, requireComplete: true}, storage, dialogRef, snackBar);
    await component.chooseLocation(box);
    await component.chooseGame('Alt');
    component.toggle(0);
    await component.copy();
    expect(storage.copyQuestions).not.toHaveBeenCalled();
    expect(component.error).toBeTruthy();
    spare.text = 'Complete';
    storage.copyQuestions.and.resolveTo({questions: [{...spare, id: 'copy'}], missingMedia: []});
    await component.copy();
    expect(storage.copyQuestions).toHaveBeenCalledOnceWith(target, {location: box, gameName: 'Alt'}, 3, ['spare']);
  });
});
