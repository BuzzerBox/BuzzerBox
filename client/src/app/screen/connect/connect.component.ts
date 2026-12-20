import {Component, OnDestroy, OnInit} from '@angular/core';
import {GameService} from '../../services/game.service';
import {Subscription} from 'rxjs';
import {ConfigService} from '../../services/config.service';
import {ScreenThemeHelper} from '../../themes/screen-theme.helper';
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

  constructor(private game: GameService) {
    game.useAsScreen();
    this.displaySubscription = this.game.observeDisplayTheme().subscribe(display => this.applyTheme(display));
    this.isWebsocketConnectedSubscription = this.game.observeIsWebsocketConnected().subscribe(isConnected => {
      if (isConnected) {
        this.isWebsocketConnected = true;
      }
    });
    this.teamsSubscription = this.game.observePreviewTeams().subscribe(teams => this.teams = teams);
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
    this.isWebsocketConnectedSubscription.unsubscribe();
    this.teamsSubscription.unsubscribe();
  }

}
