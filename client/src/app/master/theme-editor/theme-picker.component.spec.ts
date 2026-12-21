import {fakeAsync, flushMicrotasks, TestBed} from '@angular/core/testing';
import {MatDialog} from '@angular/material/dialog';
import {of} from 'rxjs';
import {IDisplayTheme, IStorageLocation, IThemeTemplate} from '../../../../../shared/shared';
import {StorageService} from '../../services/storage.service';
import {ThemePickerComponent} from './theme-picker.component';

describe('ThemePickerComponent', () => {
  it('[CU0309] protects deletion and refresh from late file selections and allows retry', fakeAsync(() => {
    const box: IStorageLocation = {id: 'box', name: 'Box', type: 'box', writable: true, gamesPath: '/BuzzerBox'};
    const original: IThemeTemplate = {
      source: {locationId: box.id, id: 'd1b3da19-176f-4bb8-a0ad-f06433842411'},
      design: {name: 'Archiv', base: 'studio', colors: {}, quality: {}},
      images: {logo: 'a'.repeat(64) + '.png'}
    };
    const imported = {...original, source: {...original.source, id: 'a7b3da19-176f-4bb8-a0ad-f06433842411'}};
    const storage = jasmine.createSpyObj<StorageService>('StorageService',
      ['getLocations', 'listThemes', 'deleteTheme', 'importTheme']);
    storage.getLocations.and.resolveTo([box]);
    storage.listThemes.and.resolveTo([original]);
    TestBed.configureTestingModule({providers: [
      {provide: StorageService, useValue: storage},
      {provide: MatDialog, useValue: {open: () => ({afterClosed: () => of(true)})}}
    ]});
    const picker = TestBed.runInInjectionContext(() => new ThemePickerComponent());
    picker.gameRef = {location: box, gameName: 'Quiz'};
    picker.initial = {themeId: 'studio'};
    const displays: IDisplayTheme[] = [];
    picker.selected.subscribe(display => displays.push(display));
    picker.ngOnInit();
    flushMicrotasks();
    picker.choose(picker.choices.find(choice => choice.custom === original));

    let finishDelete: () => void;
    let finishRefresh: (templates: IThemeTemplate[]) => void;
    storage.deleteTheme.and.returnValue(new Promise<void>(resolve => finishDelete = resolve));
    storage.listThemes.and.returnValue(new Promise<IThemeTemplate[]>(resolve => finishRefresh = resolve));
    const file = new File([], 'theme.tar.gz');
    picker.remove(original);
    flushMicrotasks();
    expect(storage.deleteTheme).toHaveBeenCalledWith(original.source);
    picker.importFile(file);
    flushMicrotasks();
    expect(storage.importTheme).not.toHaveBeenCalled();
    expect(picker.busy).toBeTrue();

    finishDelete();
    flushMicrotasks();
    expect(storage.listThemes).toHaveBeenCalledTimes(2);
    picker.importFile(file);
    picker.refresh();
    flushMicrotasks();
    expect(storage.importTheme).not.toHaveBeenCalled();
    expect(storage.listThemes).toHaveBeenCalledTimes(2);
    expect(picker.busy).toBeTrue();
    finishRefresh([]);
    flushMicrotasks();
    expect(picker.busy).toBeFalse();

    storage.importTheme.and.rejectWith(new Error('Import failed'));
    picker.importFile(file);
    flushMicrotasks();
    expect(picker.busy).toBeFalse();
    expect(picker.error).toBeTruthy();
    storage.importTheme.and.resolveTo(imported);
    storage.listThemes.and.resolveTo([imported]);
    picker.importFile(file);
    flushMicrotasks();
    expect(picker.busy).toBeFalse();
    expect(picker.error).toBe('');
    expect(picker.template).toEqual(imported);
    expect(displays.at(-1).custom).toEqual(imported);
  }));
});
