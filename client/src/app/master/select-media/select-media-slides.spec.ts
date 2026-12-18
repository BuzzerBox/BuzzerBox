import {ChangeDetectorRef} from '@angular/core';
import {MatDialog} from '@angular/material/dialog';
import {MatSnackBar} from '@angular/material/snack-bar';
import {NEVER} from 'rxjs';
import {IDirectoryTree} from '../../../../../shared/shared';
import {StorageService} from '../../services/storage.service';
import {IMediaSelection} from '../interfaces/IMediaSelection';
import {SelectMediaComponent} from './select-media.component';

describe('SelectMediaComponent slide order', () => {
  const image = (name: string): IDirectoryTree => ({name, path: 'trip/' + name, type: 'file'} as IDirectoryTree);
  const folder: IDirectoryTree = {
    name: 'trip', path: 'trip', type: 'directory',
    children: [image('10.jpg'), image('2.jpg'), image('notes.txt'), image('1.jpg')]
  } as IDirectoryTree;

  let component: SelectMediaComponent;
  let emitted: IMediaSelection[];

  beforeEach(() => {
    const storage = {observeGameMediaChanges: () => NEVER} as unknown as StorageService;
    component = new SelectMediaComponent(storage, {markForCheck: () => undefined} as ChangeDetectorRef,
      {} as MatDialog, {} as MatSnackBar);
    emitted = [];
    component.locationChange.subscribe(selection => emitted.push(selection));
    component.activeNode = folder;
  });

  it('[CU0127] shows the folder\'s images by name until the question has an order of its own', () => {
    expect(component.getOrderedSlides()).toEqual(['trip/1.jpg', 'trip/2.jpg', 'trip/10.jpg']);
    expect(component.isCustomSlideOrder()).toBeFalse();
    component.slides = ['trip/10.jpg', 'trip/1.jpg', 'trip/2.jpg'];
    expect(component.getOrderedSlides()).toEqual(['trip/10.jpg', 'trip/1.jpg', 'trip/2.jpg']);
    expect(component.isCustomSlideOrder()).toBeTrue();
  });

  it('[CU0128] moves a slide and passes the new order on', () => {
    component.moveSlide(2, 0);
    expect(emitted).toEqual([{path: 'trip', slides: ['trip/10.jpg', 'trip/1.jpg', 'trip/2.jpg']}]);
  });

  it('[CU0129] doesn\'t move a slide beyond the ends', () => {
    component.moveSlide(0, -1);
    component.moveSlide(2, 3);
    component.moveSlide(1, 1);
    expect(emitted).toEqual([]);
  });

  it('[CU0130] sorts the slides by name again', () => {
    component.slides = ['trip/10.jpg', 'trip/1.jpg', 'trip/2.jpg'];
    component.sortSlidesByName();
    expect(emitted).toEqual([{path: 'trip', slides: ['trip/1.jpg', 'trip/2.jpg', 'trip/10.jpg']}]);
  });

  it('[CU0131] sorts only the shown slides and leaves the others out', () => {
    component.slides = ['trip/10.jpg', 'trip/1.jpg'];
    expect(component.isCustomSlideOrder()).toBeTrue();
    component.sortSlidesByName();
    expect(emitted).toEqual([{path: 'trip', slides: ['trip/1.jpg', 'trip/10.jpg']}]);
    component.slides = ['trip/1.jpg', 'trip/10.jpg'];
    expect(component.isCustomSlideOrder()).toBeFalse();
  });

  it('[CU0132] leaves a slide out and lists it as not shown', () => {
    component.slides = ['trip/10.jpg', 'trip/1.jpg', 'trip/2.jpg'];
    component.removeSlide(1);
    expect(emitted).toEqual([{path: 'trip', slides: ['trip/10.jpg', 'trip/2.jpg']}]);
    component.slides = ['trip/10.jpg', 'trip/2.jpg'];
    expect(component.getHiddenSlides()).toEqual(['trip/1.jpg']);
    expect(component.getKindText(folder)).toContain('2');
  });

  it('[CU0133] keeps at least two slides', () => {
    component.slides = ['trip/10.jpg', 'trip/2.jpg'];
    expect(component.canRemoveSlide()).toBeFalse();
    component.removeSlide(0);
    expect(emitted).toEqual([]);
  });

  it('[CU0134] adds a left-out slide again at the end', () => {
    component.slides = ['trip/10.jpg', 'trip/2.jpg'];
    component.addSlide('trip/1.jpg');
    component.addSlide('trip/2.jpg');
    expect(emitted).toEqual([{path: 'trip', slides: ['trip/10.jpg', 'trip/2.jpg', 'trip/1.jpg']}]);
  });
});
