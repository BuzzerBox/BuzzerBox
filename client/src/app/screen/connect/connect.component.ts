import {Component, OnDestroy, OnInit} from '@angular/core';
import {GameService} from '../../services/game.service';
import {Subscription} from 'rxjs';
import {ConfigService} from '../../services/config.service';
import {ScreenThemeHelper} from '../../themes/screen-theme.helper';
import {TeamColorHelper} from '../../helper/team-color.helper';
import {IPreviewTeam} from '../../../../../shared/shared';

@Component({
    selector: 'app-connect',
    templateUrl: './connect.component.html',
    styleUrls: ['./connect.component.css'],
    standalone: false
})
export class ConnectComponent implements OnInit, OnDestroy {
  public isWebsocketConnected = false;
  // the theme of the screen's last game, until the next one is set up
  private readonly theme = ScreenThemeHelper.getStored();
  public readonly isShowStyle = this.theme.style === 'show';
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
    ScreenThemeHelper.apply(this.theme.id);
    this.isWebsocketConnectedSubscription = this.game.observeIsWebsocketConnected().subscribe(isConnected => {
      if (isConnected) {
        this.isWebsocketConnected = true;
      }
    });
    this.teamsSubscription = this.game.observePreviewTeams().subscribe(teams => this.teams = teams);
  }

  public getTextColor(color: string | undefined): string {
    return color ? TeamColorHelper.getTextColor(color) : 'var(--bb-text)';
  }

  ngOnInit(): void {
  }

  ngOnDestroy(): void {
    this.isWebsocketConnectedSubscription.unsubscribe();
    this.teamsSubscription.unsubscribe();
  }

}
