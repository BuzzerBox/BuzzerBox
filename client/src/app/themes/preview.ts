import {Component, HostListener, Injectable, inject, OnInit, provideZoneChangeDetection} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import {provideAnimations} from '@angular/platform-browser/animations';
import {BehaviorSubject, NEVER, of} from 'rxjs';
import {IDisplayTheme, IQuestion, ITeam, IScreenDesign, ThemeImage, isScreenDesign} from '../../../../shared/shared';
import {GameService} from '../services/game.service';
import {SharedModule} from '../shared/shared.module';
import {provideI18n} from '../i18n/i18n.providers';
import {t} from '../i18n/i18n';
import {ScreenThemeHelper} from './screen-theme.helper';

export interface PreviewScene {
  mode: 'waiting' | 'question' | 'podium';
  teams: number;
  design: IScreenDesign;
  images: Partial<Record<ThemeImage, string>>;
}

// The preview uses the same components in a separate frame with local data and no transport.
@Injectable()
class SampleGame {
  readonly display = new BehaviorSubject<IDisplayTheme>({themeId: 'studio'});
  teams: ITeam[] = [];
  readonly question: IQuestion = {
    text: t('themeEditor.sampleQuestion'), show: true,
    answers: ['Canberra', 'Sydney', 'Melbourne', 'Perth'].map((text, i) => ({text, isCorrect: i === 0}))
  };

  useAsScreen(): void {
    // The preview has no server registration.
  }
  observeDisplayTheme = () => this.display.asObservable();
  observePreviewTeams = () => of(this.teams);
  observeIsWebsocketConnected = () => of(true);
  observeMasterConnected = () => of(true);
  observeGradeAnswerPackets = () => NEVER;
  observeAnswerSetStatePacket = () => NEVER;
  observeMarkTeamPackets = () => NEVER;
  observeMediaStateUpdates = () => NEVER;
  getCurrentQuestion = () => this.question;
  getCurrentQuestionNumber = () => 0;
  getQuestions = () => [this.question];
  getQuestionPointsLabel = () => '';
  getGameStateData = () => ({themeId: this.display.value.themeId, activatedAnswers: this.question.answers.slice(0, 2)});
  getTeams = () => this.teams;
  getTeamsOrderedByScore = () => this.teams;
  isWelcome = () => false;
}

@Component({
  selector: 'app-root',
  imports: [SharedModule],
  template: `
    @for (scene of scenes; track scene.teams + scene.mode) {
      @if (scene.mode === 'waiting') {
        <app-connect></app-connect>
      } @else {
        <app-play-ui [preview]="scene.mode"></app-play-ui>
      }
    }
  `
})
class PreviewComponent implements OnInit {
  scenes: PreviewScene[] = [];

  private readonly sample = inject(SampleGame);

  ngOnInit(): void {
    window.parent.postMessage('theme-preview-ready', location.origin);
  }

  @HostListener('window:message', ['$event'])
  update(event: MessageEvent<PreviewScene>): void {
    if (event.origin !== location.origin || event.source !== window.parent || !isScreenDesign(event.data?.design)) {
      return;
    }
    const scene = event.data;
    if (scene.teams !== this.sample.teams.length) {
      this.sample.teams = Array.from({length: scene.teams === 8 ? 8 : 2}, (_, i) =>
        ({name: 'Team ' + (i + 1), teamId: String(i), buzzerId: String(i), buzzerIndex: i, points: 10 - i}));
    }
    ScreenThemeHelper.previewImages = scene.images;
    this.sample.display.next({themeId: scene.design.base, custom: {design: scene.design, images: {}}});
    this.scenes = [scene];
  }
}

export async function startPreview(): Promise<void> {
  await bootstrapApplication(PreviewComponent, {
    providers: [provideZoneChangeDetection(), provideAnimations(), provideI18n(), SampleGame,
      {provide: GameService, useExisting: SampleGame}]
  });
}
