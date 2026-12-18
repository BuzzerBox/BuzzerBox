import {IQuestion} from '../../../../../../shared/shared';
import {GameService} from '../../../services/game.service';
import {QuestionPaneComponent} from './question-pane.component';
import {MatDialog} from '@angular/material/dialog';
import {MatBottomSheet} from '@angular/material/bottom-sheet';

// a question with several correct answers goes on until all are found, and the screens say so
describe('QuestionPaneComponent found answers', () => {
  let component: QuestionPaneComponent;

  const question = (correct: boolean[], show = true): IQuestion =>
    ({text: 'Nenne einen Fluss', show, answers: correct.map((isCorrect, i) => ({text: 'A' + i, isCorrect}))});

  function open(q: IQuestion): void {
    component.question = q;
    component.reset();
  }

  beforeEach(() => {
    // the screens' pane: activating an answer from a packet sends nothing
    component = new QuestionPaneComponent({} as GameService, {} as MatBottomSheet, null, {} as MatDialog);
    component.isMaster = false;
  });

  it('[CU0258] says on the screens only that more answers are left to find, while some are', () => {
    const q = question([true, true, true, false]);
    open(q);
    expect(component.getFoundAnswersText()).toBeNull();
    component.activateAnswer(q.answers[0], false);
    expect(component.getFoundAnswersText()).toBe('Es gibt noch weitere richtige Antworten');
    component.activateAnswer(q.answers[3], false);
    component.activateAnswer(q.answers[1], false);
    expect(component.getFoundAnswersText()).toBe('Es gibt noch weitere richtige Antworten');
    component.activateAnswer(q.answers[2], false);
    expect(component.getFoundAnswersText()).toBeNull();
  });

  it('[CU0259] counts the found answers on the master', () => {
    component.isMaster = true;
    const q = question([true, true, true, false]);
    open(q);
    component.activateAnswer(q.answers[0], false);
    expect(component.getFoundAnswersText()).toBe('1 von 3 Antworten gefunden');
    component.activateAnswer(q.answers[1], false);
    expect(component.getFoundAnswersText()).toBe('2 von 3 Antworten gefunden');
  });

  it('[CU0260] counts nothing for a question with one correct answer or without answer options', () => {
    const single = question([true, false]);
    open(single);
    component.activateAnswer(single.answers[0], false);
    expect(component.getFoundAnswersText()).toBeNull();

    const free = question([true, true], false);
    open(free);
    component.activateAnswer(free.answers[0], false);
    expect(component.getFoundAnswersText()).toBeNull();
  });
});
