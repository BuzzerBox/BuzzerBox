import {TestBed} from '@angular/core/testing';
import {provideZoneChangeDetection} from '@angular/core';
import {MatDialog, MatDialogModule} from '@angular/material/dialog';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';

import {DialogGradeAnswerComponent, IDialogGradeAnswerData, RELEASE_WITHOUT_GRADE, TGradeDialogResult} from './dialog-grade-answer.component';
import {DialogConfirmComponent} from '../../../dialog-confirm/dialog-confirm.component';
import {IScoring} from '../../../../../../../shared/shared';

describe('DialogGradeAnswerComponent', () => {
  let dialog: MatDialog;
  let scoring: IScoring;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [DialogGradeAnswerComponent, DialogConfirmComponent],
      imports: [MatDialogModule, MatButtonModule, MatIconModule],
      providers: [provideZoneChangeDetection()]
    }).compileComponents();
    dialog = TestBed.inject(MatDialog);
    scoring = {doubleAnswer: 'double', wrongAnswer: 'questionPoints'};
    answers = [];
  });

  afterEach(() => dialog.closeAll());

  // the dialog's close animation ends asynchronously
  const settle = () => new Promise(resolve => setTimeout(resolve, 200));

  // the answer options the dialog shows; none unless a test sets them
  let answers: IDialogGradeAnswerData['answers'] = [];

  // the question the dialog repeats; none unless a test sets it
  let questionText: string | undefined;
  beforeEach(() => questionText = undefined);

  // a question with several correct answers, see GameStateHelper.isMultiAnswerQuestion
  let multi: Pick<IDialogGradeAnswerData, 'isMultiAnswer' | 'correctAnswersLeft'> = {};
  beforeEach(() => multi = {});

  async function open(): Promise<{closed: jasmine.Spy, element: HTMLElement, close: (result?: TGradeDialogResult) => void}> {
    const dialogRef = dialog.open<DialogGradeAnswerComponent, IDialogGradeAnswerData, TGradeDialogResult>(DialogGradeAnswerComponent, {
      disableClose: true,
      data: {teamName: 'Team A', questionText, points: 1, answers, answersHiddenOnScreens: false, scoring, ...multi}
    });
    const closed = jasmine.createSpy('closed');
    dialogRef.afterClosed().subscribe(closed);
    await settle();
    return {closed, element: document.querySelector('app-dialog-grade-answer') as HTMLElement, close: result => dialogRef.close(result)};
  }

  // the hint that shows; the others take the same place, invisible
  const shownHint = (element: HTMLElement): string => element.querySelector('.hint-state:not(.inactive)').textContent;
  const confirmation = (): HTMLElement => document.querySelector('app-dialog-confirm');

  function findButton(element: HTMLElement, text: string): HTMLButtonElement {
    return Array.from(element.querySelectorAll('button')).find(b => b.textContent.trim() === text) as HTMLButtonElement;
  }

  it('[CU0220] repeats the question, which it may cover on a small screen', async () => {
    questionText = 'Wie hoch ist die Zugspitze?';
    const {element} = await open();
    expect(element.querySelector('.question').textContent.trim()).toBe('Wie hoch ist die Zugspitze?');
  });

  it('[CU0221] shows no question box without a question text', async () => {
    const {element} = await open();
    expect(element.querySelector('.question')).toBeNull();
  });

  it('[CU0222] closes without a grade with the X', async () => {
    const {closed, element} = await open();
    const close = element.querySelector('button.close') as HTMLButtonElement;
    expect(close.getAttribute('aria-label')).toBe('Schließen');
    close.click();
    await settle();
    expect(closed).toHaveBeenCalledOnceWith(undefined);
  });

  // click() above skips hit testing; a tap or click goes to whatever is on top at that point
  it('[CU0223] has nothing on top of the X', async () => {
    const {element} = await open();
    const close = element.querySelector('button.close') as HTMLButtonElement;
    const box = close.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    expect(close.contains(hit)).withContext(`hit ${hit?.tagName}.${hit?.className}`).toBeTrue();
  });

  it('[CU0224] closes without a grade with "Später bewerten"', async () => {
    const {closed, element} = await open();
    findButton(element, 'Später bewerten').click();
    await settle();
    expect(closed).toHaveBeenCalledOnceWith(undefined);
  });

  it('[CU0225] releases without a grade once confirmed', async () => {
    const {closed, element} = await open();
    findButton(element, 'Ohne Wertung freigeben').click();
    await settle();
    expect(closed).not.toHaveBeenCalled();
    expect(confirmation().textContent).toContain('Team A');
    findButton(confirmation(), 'Freigeben').click();
    await settle();
    expect(closed).toHaveBeenCalledOnceWith(RELEASE_WITHOUT_GRADE);
  });

  it('[CU0226] goes back to grading when the release is cancelled', async () => {
    const {closed, element} = await open();
    findButton(element, 'Ohne Wertung freigeben').click();
    await settle();
    findButton(confirmation(), 'Abbrechen').click();
    await settle();
    expect(confirmation()).toBeNull();
    expect(closed).not.toHaveBeenCalled();
    expect(document.querySelector('app-dialog-grade-answer')).not.toBeNull();
  });

  it('[CU0227] drops the confirmation when it closes meanwhile', async () => {
    const {closed, element, close} = await open();
    findButton(element, 'Ohne Wertung freigeben').click();
    await settle();
    // as when the team is no longer marked
    close();
    await settle();
    expect(confirmation()).toBeNull();
    expect(closed).toHaveBeenCalledOnceWith(undefined);
  });

  it('[CU0228] offers double points and a deduction for a wrong answer by default', async () => {
    const {element} = await open();
    expect(findButton(element, 'Doppelt (+2 Punkte)')).toBeTruthy();
    expect(findButton(element, 'Falsch (−1 Punkt)')).toBeTruthy();
  });

  it('[CU0229] offers no double grade in a game without it', async () => {
    scoring = {doubleAnswer: 'none', wrongAnswer: 'questionPoints'};
    const {element} = await open();
    expect(element.querySelector('button.double')).toBeNull();
  });

  it('[CU0230] offers a bonus of one point in a game that has it', async () => {
    scoring = {doubleAnswer: 'plusOne', wrongAnswer: 'questionPoints'};
    const {element} = await open();
    expect(findButton(element, 'Bonus (+2 Punkte)')).toBeTruthy();
  });

  it('[CU0231] shows what a wrong answer costs', async () => {
    scoring = {doubleAnswer: 'double', wrongAnswer: 'one'};
    let {element} = await open();
    expect(findButton(element, 'Falsch (−1 Punkt)')).toBeTruthy();
    dialog.closeAll();
    scoring = {doubleAnswer: 'double', wrongAnswer: 'none'};
    ({element} = await open());
    expect((element.querySelector('button.wrong') as HTMLElement).textContent.trim()).toBe('Falsch');
  });

  it('[CU0232] shows the answer options as a choice, with the picked one checked', async () => {
    answers = [
      {answer: {text: 'Paris', isCorrect: true}, letter: 'A', isRevealed: false},
      {answer: {text: 'Lyon', isCorrect: false}, letter: 'B', isRevealed: false}
    ];
    const {element} = await open();
    expect(element.textContent).toContain('Tippe die Antwort an, die das Team gegeben hat');
    const icons = () => Array.from(element.querySelectorAll('.choice-icon')).map(icon => icon.textContent.trim());
    expect(icons()).toEqual(['radio_button_unchecked', 'radio_button_unchecked']);
    (element.querySelectorAll('button.answer-option')[1] as HTMLButtonElement).click();
    await settle();
    expect(icons()).toEqual(['radio_button_unchecked', 'radio_button_checked']);
    // picking it again unpicks it
    (element.querySelectorAll('button.answer-option')[1] as HTMLButtonElement).click();
    await settle();
    expect(icons()).toEqual(['radio_button_unchecked', 'radio_button_unchecked']);
  });

  it('[CU0233] aligns a correct answer\'s text on the left like the others, with only its check on the right', async () => {
    answers = [
      {answer: {text: 'Paris', isCorrect: true}, letter: 'A', isRevealed: false},
      {answer: {text: 'Lyon', isCorrect: false}, letter: 'B', isRevealed: false}
    ];
    const {element} = await open();
    const [correct, wrong] = Array.from(element.querySelectorAll('button.answer-option')) as HTMLElement[];
    const left = (button: HTMLElement, selector: string) =>
      button.querySelector(selector).getBoundingClientRect().left - button.getBoundingClientRect().left;
    expect(Math.abs(left(correct, '.text') - left(wrong, '.text'))).toBeLessThan(1);
    const check = correct.querySelector('.correct-icon').getBoundingClientRect();
    expect(correct.getBoundingClientRect().right - check.right).toBeLessThan(20);
  });

  it('[CU0234] makes the grade buttons equally wide', async () => {
    const {element} = await open();
    const widths = Array.from(element.querySelectorAll('.grade-actions button')).map(b => Math.round(b.getBoundingClientRect().width));
    expect(widths.length).toBe(3);
    expect(widths).toEqual([widths[0], widths[0], widths[0]]);
  });

  it('[CU0235] lines the grade buttons up with the answer options', async () => {
    answers = [
      {answer: {text: 'Paris', isCorrect: true}, letter: 'A', isRevealed: false},
      {answer: {text: 'Lyon', isCorrect: false}, letter: 'B', isRevealed: false}
    ];
    const {element} = await open();
    const options = Array.from(element.querySelectorAll('button.answer-option')).map(b => b.getBoundingClientRect());
    const grades = Array.from(element.querySelectorAll('.grade-actions button')).map(b => b.getBoundingClientRect());
    expect(Math.round(grades[0].left)).toBe(Math.round(options[0].left));
    expect(Math.round(grades[grades.length - 1].right)).toBe(Math.round(options[options.length - 1].right));
  });

  describe('with several correct answers', () => {
    beforeEach(() => {
      answers = [
        {answer: {text: 'Rhein', isCorrect: true}, letter: 'A', isRevealed: false},
        {answer: {text: 'Donau', isCorrect: true}, letter: 'B', isRevealed: false},
        {answer: {text: 'Elbe', isCorrect: true}, letter: 'C', isRevealed: false},
        {answer: {text: 'Seine', isCorrect: false}, letter: 'D', isRevealed: false}
      ];
    });

    it('[CU0236] says that without a choice no answer is revealed', async () => {
      multi = {isMultiAnswer: true, correctAnswersLeft: 3};
      const {element} = await open();
      expect(element.textContent).toContain('Ohne Auswahl deckt „Richtig“ keine auf und beendet die Frage.');
    });

    it('[CU0237] says how many are left to find after the picked one', async () => {
      multi = {isMultiAnswer: true, correctAnswersLeft: 3};
      const {element} = await open();
      (element.querySelectorAll('button.answer-option')[0] as HTMLButtonElement).click();
      await settle();
      expect(shownHint(element)).toContain('Noch 2 richtige Antworten sind zu finden.');
    });

    it('[CU0238] says nothing more for the last one', async () => {
      multi = {isMultiAnswer: true, correctAnswersLeft: 1};
      const {element} = await open();
      (element.querySelectorAll('button.answer-option')[2] as HTMLButtonElement).click();
      await settle();
      expect(shownHint(element)).not.toContain('zu finden');
    });

    it('[CU0239] keeps its size when an answer is picked', async () => {
      multi = {isMultiAnswer: true, correctAnswersLeft: 3};
      const {element} = await open();
      const height = () => element.getBoundingClientRect().height;
      const before = height();
      (element.querySelectorAll('button.answer-option')[0] as HTMLButtonElement).click();
      await settle();
      expect(height()).toBe(before);
      (element.querySelectorAll('button.answer-option')[3] as HTMLButtonElement).click();
      await settle();
      expect(height()).toBe(before);
    });
  });
});
