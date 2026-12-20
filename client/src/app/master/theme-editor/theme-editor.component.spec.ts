import {TestBed} from '@angular/core/testing';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {IStorageLocation, IThemeTemplate} from '../../../../../shared/shared';
import {StorageService} from '../../services/storage.service';
import {StorageLocationsComponent} from '../storage-locations/storage-locations.component';
import {ThemeEditorComponent} from './theme-editor.component';

describe('ThemeEditorComponent', () => {
  const box: IStorageLocation = {id: 'box', name: 'Box', type: 'box', writable: true, gamesPath: '/BuzzerBox'};
  const stick: IStorageLocation = {
    id: 'usb:Party', name: 'Party', type: 'usb', writable: true, gamesPath: '/Party/buzzerbox-games'
  };
  let template: IThemeTemplate;
  let editor: ThemeEditorComponent;
  let storage: jasmine.SpyObj<StorageService>;
  let close: jasmine.Spy;

  beforeEach(() => {
    template = {
      source: {locationId: stick.id, id: 'd1b3da19-176f-4bb8-a0ad-f06433842411'},
      design: {name: 'Party', base: 'studio', colors: {text: '#123456', brand: '#ffaa55'}, quality: {}},
      images: {}
    };
    storage = jasmine.createSpyObj('StorageService', ['isAvailable', 'getLocations', 'saveTheme']);
    storage.isAvailable.and.returnValue(true);
    storage.saveTheme.and.resolveTo(template);
    close = jasmine.createSpy('close');
    TestBed.configureTestingModule({providers: [
      {provide: MAT_DIALOG_DATA, useValue: {template, copy: false, locationId: stick.id}},
      {provide: MatDialogRef, useValue: {close}},
      {provide: StorageService, useValue: storage}
    ]});
    editor = TestBed.runInInjectionContext(() => new ThemeEditorComponent());
  });

  afterEach(() => editor.ngOnDestroy());

  it('[CU0302] discards private edits and resets just one color to its base', () => {
    editor.design.title = 'Draft';
    editor.design.colors.brand = '#aa22ee';
    editor.reset('text');
    expect(editor.design.colors).toEqual({brand: '#aa22ee'});
    expect(template.design.title).toBeUndefined();
    expect(template.design.colors).toEqual({text: '#123456', brand: '#ffaa55'});
    expect(storage.saveTheme).not.toHaveBeenCalled();
  });

  it('[CU0303] saves a valid edit only to the original writable location', async () => {
    editor.target = box;
    await editor.save();
    editor.target = {...stick, writable: false};
    await editor.save();
    editor.target = stick;
    editor.design.name = '  ';
    await editor.save();
    expect(storage.saveTheme).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    editor.design.name = '  Party  ';
    editor.design.title = '  Konzert  ';
    await editor.save();
    expect(storage.saveTheme).toHaveBeenCalledOnceWith(stick.id, {...template.design, title: 'Konzert'}, {}, template.source.id);
    expect(close).toHaveBeenCalledOnceWith(template);
  });

  it('[CU0304] follows the original stick across removal and reinsertion without falling back to the box', async () => {
    const locations = new StorageLocationsComponent(storage);
    locations.initialId = stick.id;
    locations.fixedLocation = editor.editing;
    const subscription = locations.selectedChange.subscribe(location => editor.target = location);
    for (const available of [[box, stick], [box], [box, {...stick, writable: false}], [box, stick]]) {
      storage.getLocations.and.resolveTo(available);
      await locations.refresh();
      expect(editor.target?.id).toBe(available[1]?.id);
      expect(editor.valid).toBe(!!available[1]?.writable);
    }
    subscription.unsubscribe();
  });
});
