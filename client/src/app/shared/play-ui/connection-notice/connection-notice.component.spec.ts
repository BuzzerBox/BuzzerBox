import {provideZoneChangeDetection} from '@angular/core';
import {ComponentFixture, fakeAsync, TestBed, tick} from '@angular/core/testing';
import {MatIconModule} from '@angular/material/icon';
import {BehaviorSubject} from 'rxjs';
import {GameService} from '../../../services/game.service';
import {ConnectionNoticeComponent} from './connection-notice.component';

describe('ConnectionNoticeComponent', () => {
  let server: BehaviorSubject<boolean>;
  let master: BehaviorSubject<boolean>;
  let fixture: ComponentFixture<ConnectionNoticeComponent>;
  let dialog: HTMLDialogElement;

  beforeEach(() => {
    server = new BehaviorSubject(true);
    master = new BehaviorSubject(true);
    TestBed.configureTestingModule({
      declarations: [ConnectionNoticeComponent],
      imports: [MatIconModule],
      providers: [provideZoneChangeDetection(), {provide: GameService, useValue: {
        observeIsWebsocketConnected: () => server.asObservable(),
        observeMasterConnected: () => master.asObservable()
      }}],
      teardown: {destroyAfterEach: true}
    });
    fixture = TestBed.createComponent(ConnectionNoticeComponent);
    dialog = fixture.nativeElement.querySelector('dialog');
  });

  it('[CU0004] hides brief interruptions and starts a fresh delay for the next one', fakeAsync(() => {
    fixture.detectChanges();
    master.next(false);
    tick(2999);
    expect(dialog.open).toBeFalse();
    master.next(true);
    tick(3000);
    expect(dialog.open).toBeFalse();
    master.next(false);
    tick(2999);
    expect(dialog.open).toBeFalse();
    tick(1);
    fixture.detectChanges();
    expect(dialog.open).toBeTrue();
    expect(dialog.textContent).toContain('Warte auf die Spielleitung');
    master.next(true);
    expect(dialog.open).toBeFalse();
  }));

  it('[CU0005] prioritises local connection loss without restarting the delay or hiding a continuing interruption', fakeAsync(() => {
    master.next(false);
    fixture.detectChanges();
    tick(2000);
    server.next(false);
    tick(1000);
    fixture.detectChanges();
    expect(dialog.textContent).toContain('Verbindung zur BuzzerBox verloren');
    server.next(true);
    fixture.detectChanges();
    expect(dialog.textContent).toContain('Warte auf die Spielleitung');
    master.next(true);
    expect(dialog.open).toBeFalse();
  }));

  it('[CU0006] blocks the master immediately and only for its own connection loss', fakeAsync(() => {
    fixture.componentInstance.isMaster = true;
    fixture.detectChanges();
    master.next(false);
    tick(3000);
    expect(dialog.open).toBeFalse();
    server.next(false);
    expect(dialog.matches(':modal')).toBeTrue();
    expect(dialog.dispatchEvent(new Event('cancel', {cancelable: true}))).toBeFalse();
    tick(2999);
    fixture.detectChanges();
    expect(dialog.textContent.trim()).toBe('');
    tick(1);
    fixture.detectChanges();
    expect(dialog.textContent).toContain('Verbindung zur BuzzerBox verloren');
    server.next(true);
    expect(dialog.open).toBeFalse();
  }));

  it('[CU0007] cancels the delay and releases the modal when leaving the play view', fakeAsync(() => {
    fixture.componentInstance.isMaster = true;
    fixture.detectChanges();
    server.next(false);
    expect(dialog.open).toBeTrue();
    fixture.destroy();
    tick(3000);
    expect(dialog.open).toBeFalse();
    expect(fixture.componentInstance.visible).toBeFalse();
  }));
});
