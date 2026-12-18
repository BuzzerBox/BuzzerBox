import {MatDialog} from '@angular/material/dialog';
import {Router} from '@angular/router';
import {MatSnackBar} from '@angular/material/snack-bar';
import {IQuestion} from '../../../../../shared/shared';
import {GameService} from '../../services/game.service';
import {StorageService} from '../../services/storage.service';
import {SetupComponent} from './setup.component';

describe('SetupComponent answer count', () => {
  let component: SetupComponent;
  // the editor's private parts that load and build the questions
  let editor: {initQuestionsFormControls: (questions: IQuestion[] | null) => void, buildSetupQuestionsObject: () => IQuestion[]};

  const question = (answers: string[], correct: number, show = true): IQuestion =>
    ({text: 'Q', show, answers: answers.map((text, i) => ({text, isCorrect: i === correct}))});

  beforeEach(() => {
    const game = {useAsMaster: () => undefined} as unknown as GameService;
    component = new SetupComponent(game, {} as StorageService, {} as MatSnackBar, {} as Router, {} as MatDialog);
    editor = component as unknown as typeof editor;
  });

  it('[CU0136] keeps the number of answers a question has, from 2 to 4', () => {
    editor.initQuestionsFormControls([question(['yes', 'no'], 0), question(['a', 'b', 'c'], 2), question(['a', 'b', 'c', 'd'], 1)]);
    expect(component.getAnswerIndexes('question0')).toEqual([0, 1]);
    expect(component.getAnswerIndexes('question1')).toEqual([0, 1, 2]);
    expect(component.getAnswerIndexes('question2')).toEqual([0, 1, 2, 3]);
    expect(component.questionsFormGroup.valid).toBeTrue();
    const saved = editor.buildSetupQuestionsObject();
    expect(saved[0].answers).toEqual([{text: 'yes', isCorrect: true}, {text: 'no', isCorrect: false}]);
    expect(saved[1].answers.length).toBe(3);
    expect(saved[2].answers.length).toBe(4);
  });

  it('[CU0137] starts new questions with 4 answers', () => {
    editor.initQuestionsFormControls(null);
    expect(component.getAnswerCount('question0')).toBe(4);
  });

  it('[CU0138] removes an answer, moving the ones after it up, but not below 2', () => {
    editor.initQuestionsFormControls([question(['a', 'b', 'c'], 2)]);
    component.removeAnswer('question0', 0);
    expect(editor.buildSetupQuestionsObject()[0].answers).toEqual([{text: 'b', isCorrect: false}, {text: 'c', isCorrect: true}]);
    expect(component.canRemoveAnswer('question0')).toBeFalse();
    component.removeAnswer('question0', 0);
    expect(component.getAnswerCount('question0')).toBe(2);
  });

  it('[CU0139] adds an empty answer that has to be filled in', () => {
    editor.initQuestionsFormControls([question(['a', 'b'], 0)]);
    component.addAnswer('question0');
    expect(component.getAnswerIndexes('question0')).toEqual([0, 1, 2]);
    expect(component.questionsFormGroup.valid).toBeFalse();
    component.getAnswerFromGroup('question0').get('answer2.text').setValue('c');
    expect(component.questionsFormGroup.valid).toBeTrue();
    component.addAnswer('question0');
    component.getAnswerFromGroup('question0').get('answer3.text').setValue('d');
    expect(component.canAddAnswer('question0')).toBeFalse();
  });

  it('[CU0140] only counts a correct answer that is in use', () => {
    editor.initQuestionsFormControls([question(['a', 'b', 'c'], 2)]);
    component.removeAnswer('question0', 2);
    expect(component.getAnswerFromGroup('question0').hasError('error')).toBeTrue();
  });
});
