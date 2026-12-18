import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MatIconModule} from '@angular/material/icon';
import {NextQuestionPreviewComponent} from './next-question-preview.component';
import {GameService} from '../../../services/game.service';
import {IQuestion} from '../../../../../../shared/shared';

describe('NextQuestionPreviewComponent', () => {
  const questions: IQuestion[] = [
    {text: 'First?', show: true, answers: [{text: 'A1', isCorrect: true}, {text: 'A2', isCorrect: false}]},
    {text: 'Second?', show: true, answers: [{text: 'Yes', isCorrect: false}, {text: 'No', isCorrect: true}],
      mediaDetails: {fileSrc: 'http://host/media/pic.jpg'}},
    {text: 'Third?', show: false, answers: [], mediaDetails: {fileSrc: 'http://host/media/clip.mp4'}}
  ];
  let state: {current: number, welcome: boolean};
  let fixture: ComponentFixture<NextQuestionPreviewComponent>;

  const game = {
    getQuestions: () => questions,
    getCurrentQuestionNumber: () => state.current,
    isWelcome: () => state.welcome,
    getQuestionPointsLabel: () => null
  } as unknown as GameService;

  beforeEach(async () => {
    localStorage.setItem(NextQuestionPreviewComponent.EXPANDED_STORAGE_KEY, 'true');
    state = {current: 0, welcome: false};
    await TestBed.configureTestingModule({
      declarations: [NextQuestionPreviewComponent],
      imports: [MatIconModule],
      providers: [{provide: GameService, useValue: game}]
    }).compileComponents();
    fixture = TestBed.createComponent(NextQuestionPreviewComponent);
  });

  afterEach(() => localStorage.removeItem(NextQuestionPreviewComponent.EXPANDED_STORAGE_KEY));

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('[CU0248] shows the question after the current one, with its answers and the correct one marked', () => {
    fixture.detectChanges();
    expect(element().querySelector('.preview-text').textContent).toContain('Second?');
    const answers = Array.from(element().querySelectorAll('.preview-answer'));
    expect(answers.map(item => item.querySelector('.answer-text').textContent)).toEqual(['Yes', 'No']);
    expect(answers[1].classList).toContain('correct');
    expect(element().querySelector('.preview-media img').getAttribute('src')).toBe('http://host/media/pic.jpg');
  });

  it('[CU0249] shows the first question on the welcome screen', () => {
    state.welcome = true;
    fixture.detectChanges();
    expect(element().querySelector('.preview-text').textContent).toContain('First?');
  });

  it('[CU0250] shows a video by its frame and leaves out answers of a question without options', () => {
    state.current = 1;
    fixture.detectChanges();
    expect(element().querySelector('.preview-media video').getAttribute('src')).toBe('http://host/media/clip.mp4#t=0.5');
    expect(element().querySelector('.preview-answers')).toBeNull();
  });

  it('[CU0251] shows nothing after the last question', () => {
    state.current = 2;
    fixture.detectChanges();
    expect(element().querySelector('.control-box')).toBeNull();
  });

  it('[CU0252] starts folded when nothing is remembered', () => {
    localStorage.removeItem(NextQuestionPreviewComponent.EXPANDED_STORAGE_KEY);
    fixture = TestBed.createComponent(NextQuestionPreviewComponent);
    fixture.detectChanges();
    expect(element().querySelector('.preview-body')).toBeNull();
    expect(element().querySelector('.preview-text-line').textContent).toContain('Second?');
  });

  it('[CU0253] folds into one line and remembers it', () => {
    fixture.detectChanges();
    (element().querySelector('.preview-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(element().querySelector('.preview-body')).toBeNull();
    expect(element().querySelector('.preview-text-line').textContent).toContain('Second?');
    expect(localStorage.getItem(NextQuestionPreviewComponent.EXPANDED_STORAGE_KEY)).toBe('false');
  });
});
