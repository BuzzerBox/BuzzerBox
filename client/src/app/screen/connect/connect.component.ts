import {Component, ElementRef, OnDestroy, OnInit, ViewChild} from '@angular/core';
import {GameService} from '../../services/game.service';
import {Subscription} from 'rxjs';
import {ConfigService} from '../../services/config.service';
import {ScreenThemeHelper} from '../../themes/screen-theme.helper';
import {BreathHelper} from '../../helper/breath.helper';
import {TeamColorHelper} from '../../helper/team-color.helper';
import {IDisplayTheme, IPreviewTeam, isSnapshot} from '../../../../../shared/shared';

@Component({
    selector: 'app-connect',
    templateUrl: './connect.component.html',
    styleUrls: ['./connect.component.css'],
    standalone: false
})
export class ConnectComponent implements OnInit, OnDestroy {
  public isWebsocketConnected = false;
  public isShowStyle = true;
  public title?: string;
  public logoUrl?: string;
  public background?: string;
  private displaySubscription: Subscription;
  // the classic theme's spinner: as large as before on big screens, but no more than half of a small one
  public readonly spinnerDiameter = Math.round(Math.min(400, window.innerHeight * 0.5, window.innerWidth * 0.5));
  // how to get to the master, shown to the person hosting while the screen waits
  public readonly join = ConfigService.get().join;
  private isWebsocketConnectedSubscription: Subscription;
  // the teams the master is entering for the next game, shown as they come, see IPreviewTeamsPacket
  public teams: IPreviewTeam[] = [];
  private teamsSubscription: Subscription;
  // the logo breathing, for a minute after the screen changed (show themes only)
  private logo?: Element;
  private breath?: Animation;

  @ViewChild('logo') set logoRef(ref: ElementRef<HTMLImageElement> | undefined) {
    if (ref?.nativeElement !== this.logo) {
      this.logo = ref?.nativeElement;
      this.breathe();
    }
  }

  constructor(private game: GameService) {
    game.useAsScreen();
    this.displaySubscription = this.game.observeDisplayTheme().subscribe(display => this.applyTheme(display));
    this.isWebsocketConnectedSubscription = this.game.observeIsWebsocketConnected().subscribe(isConnected => {
      if (isConnected && !this.isWebsocketConnected) {
        this.isWebsocketConnected = true;
        // a new message: the logo breathes again for a while
        this.breathe();
      }
    });
    this.teamsSubscription = this.game.observePreviewTeams().subscribe(teams => {
      if (teams.length > 0 && this.teams.length === 0) {
        // a new message as well
        this.breathe();
      }
      this.teams = teams;
    });
  }

  private applyTheme(display: IDisplayTheme): void {
    this.isShowStyle = ScreenThemeHelper.isShowStyle(display.themeId);
    this.title = isSnapshot(display.custom) ? display.custom.design.title : undefined;
    this.logoUrl = ScreenThemeHelper.image(display, 'logo');
    this.background = ScreenThemeHelper.image(display, 'background');
    ScreenThemeHelper.apply(display.themeId, display.custom);
  }

  public getTextColor(color: string | undefined): string {
    return color ? TeamColorHelper.getTextColor(color) : 'var(--bb-text)';
  }

  ngOnInit(): void {
  }

  ngOnDestroy(): void {
    this.displaySubscription.unsubscribe();
    this.breath?.cancel();
    this.isWebsocketConnectedSubscription.unsubscribe();
    this.teamsSubscription.unsubscribe();
  }

  private breathe(): void {
    if (this.logo) {
      this.breath = BreathHelper.breathe(this.logo, this.breath);
    } else {
      this.breath?.cancel();
      this.breath = undefined;
    }
  }

}
