import {Component, ElementRef, Input, OnDestroy, OnInit, ViewChild} from '@angular/core';
import {combineLatest, Subscription} from 'rxjs';
import {GameService} from '../../../services/game.service';

type Interruption = 'server' | 'master';

@Component({
  selector: 'app-connection-notice',
  templateUrl: './connection-notice.component.html',
  styleUrls: ['./connection-notice.component.css'],
  standalone: false
})
export class ConnectionNoticeComponent implements OnInit, OnDestroy {
  @Input() isMaster = false;
  @Input() showStyle = false;
  @ViewChild('notice', {static: true}) private notice: ElementRef<HTMLDialogElement>;

  public reason: Interruption | null = null;
  public visible = false;
  private delay?: ReturnType<typeof setTimeout>;
  private subscription: Subscription;

  constructor(private game: GameService) {}

  ngOnInit(): void {
    this.subscription = combineLatest([
      this.game.observeIsWebsocketConnected(),
      this.game.observeMasterConnected()
    ]).subscribe(([connected, masterConnected]) => {
      // While offline we cannot tell whether the master is still missing.
      if (!connected) {
        this.interrupt('server');
      } else if (!this.isMaster && !masterConnected) {
        this.interrupt('master');
      } else {
        this.clear();
      }
    });
  }

  private interrupt(reason: Interruption): void {
    const alreadyInterrupted = this.reason !== null;
    this.reason = reason;
    if (alreadyInterrupted) {
      return;
    }
    if (this.isMaster) {
      // Block even the toolbar and an open grading dialog immediately, before the notice appears.
      this.notice.nativeElement.showModal();
    }
    this.delay = setTimeout(() => {
      this.visible = true;
      if (!this.isMaster) {
        this.notice.nativeElement.show();
      }
    }, 3000);
  }

  private clear(): void {
    clearTimeout(this.delay);
    this.reason = null;
    this.visible = false;
    this.notice.nativeElement.close();
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
    this.clear();
  }
}
