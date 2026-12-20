import {FormsModule} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatCheckboxModule} from '@angular/material/checkbox';
import {TextModule} from '../../themes/theme-texts';
import {Component, EventEmitter, Input, OnInit, Output, inject} from '@angular/core';
import {MatDialog} from '@angular/material/dialog';
import {IDisplayTheme, IStorageLocation, IThemeSnapshot, IThemeTemplate, THEME_ARCHIVE_EXTENSION,
  THEME_MEDIA_FOLDER, StorageApiHelper, isSnapshot} from '../../../../../shared/shared';
import {t} from '../../themes/theme-texts';
import {IGameRef, StorageService} from '../../services/storage.service';
import {DialogConfirmComponent} from '../../shared/dialog-confirm/dialog-confirm.component';
import {IScreenTheme, SCREEN_THEMES} from '../../themes/screen-themes';
import {imageUrl, PALETTES} from '../../themes/design';
import {ThemeEditorComponent, ThemeEditorData} from './theme-editor.component';

interface Choice extends Omit<IScreenTheme, 'name' | 'description'> {
  name?: string;
  custom?: IThemeSnapshot;
  description?: string;
  logo?: string;
}

@Component({
  selector: 'app-theme-picker',
  templateUrl: './theme-picker.component.html',
  styleUrls: ['./theme-picker.component.css'],
  imports: [FormsModule, MatButtonModule, MatIconModule, MatCheckboxModule, TextModule]
})
export class ThemePickerComponent implements OnInit {
  @Input() gameRef: IGameRef;
  @Input() initial: IDisplayTheme;
  @Output() selected = new EventEmitter<IDisplayTheme>();
  choices: Choice[] = SCREEN_THEMES;
  current: Choice;
  saved?: Choice;
  locations: IStorageLocation[] = [];
  importLocation: string;
  copyImages = true;
  error = '';
  missing = '';
  busy = false;
  readonly archiveExtension = THEME_ARCHIVE_EXTENSION;

  private readonly storage = inject(StorageService);
  private readonly dialog = inject(MatDialog);

  async ngOnInit(): Promise<void> {
    this.current = SCREEN_THEMES.find(theme => theme.id === this.initial.themeId) ?? SCREEN_THEMES[0];
    const custom = this.initial.custom;
    if (isSnapshot(custom)) {
      this.saved = this.choice(custom, 'Aus diesem Spielstand', 'saved');
      this.current = this.saved;
      this.copyImages = !custom.source;
    }
    await this.refresh();
  }

  get template(): IThemeTemplate | undefined {
    return this.current !== this.saved && this.current?.custom?.source ? this.current.custom as IThemeTemplate : undefined;
  }

  private display(custom: IThemeSnapshot): IDisplayTheme {
    const mediaRoot = StorageApiHelper.getGameMediaPath(this.gameRef.location.gamesPath, this.gameRef.gameName);
    return {themeId: custom.design.base, custom, ...(!custom.source ? {mediaRoot: mediaRoot + '/' + THEME_MEDIA_FOLDER} : {})};
  }

  private choice(custom: IThemeSnapshot, description: string, id: string): Choice {
    const {background, surface, text, brand} = {...PALETTES[custom.design.base], ...custom.design.colors};
    return {id, custom, description, style: 'show', logo: imageUrl(this.display(custom), 'logo'),
      preview: {background, surface, text, accent: brand}};
  }

  private key(template: IThemeTemplate): string {
    return template.source.locationId + '/' + template.source.id;
  }

  async refresh(select?: IThemeTemplate): Promise<void> {
    this.error = '';
    this.busy = true;
    try {
      this.locations = await this.storage.getLocations();
      if (!this.locations.some(l => l.id === this.importLocation && l.writable)) {
        this.importLocation = this.locations.find(l => l.writable)?.id;
      }
      const lists = await Promise.all(this.locations.map(async location => {
        const templates = await this.storage.listThemes(location);
        return templates.map(template => this.choice(template, StorageService.getLocationLabel(location), this.key(template)));
      }));
      const templates = lists.flat();
      if (this.saved?.custom.source) {
        // Refresh only linked picture slots, keeping the design from the played game.
        const saved = this.saved.custom;
        const source = templates.find(c => c.id === this.key(saved as IThemeTemplate));
        if (source) {
          const images = {...saved.images};
          for (const key of ['logo', 'background'] as const) {
            if (images[key] && source.custom.images[key]) {
              images[key] = source.custom.images[key];
            }
          }
          this.saved.custom = {...saved, images};
          this.saved.logo = imageUrl(this.display(this.saved.custom), 'logo');
          if (this.current === this.saved && !select) {
            this.publish();
          }
        }
      }
      this.choices = [...SCREEN_THEMES, ...(this.saved ? [this.saved] : []), ...templates];
      const found = this.choices.find(c => c.id === (select ? this.key(select) : this.current.id));
      if (select && found) {
        this.choose(found);
      } else if (found && this.template) {
        this.current = found;
        this.publish();
      } else if (this.current.custom && !found) {
        // Keep a disconnected source selectable until the host decides how to proceed.
        this.choices.push(this.current);
      }
    } catch (e) {
      this.error = StorageService.getErrorMessage(e);
    } finally {
      this.busy = false;
    }
  }

  choose(choice: Choice): void {
    this.current = choice;
    this.copyImages = choice !== this.saved || !choice.custom?.source;
    this.missing = '';
    this.error = '';
    this.publish();
  }

  private publish(): void {
    this.selected.emit(this.current.custom ? this.display(this.current.custom) : {themeId: this.current.id});
  }

  edit(template?: IThemeTemplate, copy = false): void {
    const locationId = template?.source.locationId ?? this.gameRef.location.id;
    this.dialog.open<ThemeEditorComponent, ThemeEditorData, IThemeTemplate>(ThemeEditorComponent, {
      width: '1200px', maxWidth: '97vw', maxHeight: '95dvh', autoFocus: false, disableClose: true,
      data: {template, copy, locationId}
    }).afterClosed().subscribe(saved => {
      if (saved) {
        void this.refresh(saved);
      }
    });
  }

  async remove(template: IThemeTemplate): Promise<void> {
    const confirmed = await this.dialog.open(DialogConfirmComponent, {data: {
      title: 'Theme löschen', message: t('themeEditor.confirmDelete', {name: template.design.name}),
      confirmText: 'Löschen'
    }}).afterClosed().toPromise();
    if (confirmed) {
      this.busy = true;
      try {
        await this.storage.deleteTheme(template.source);
        this.choose(SCREEN_THEMES[0]);
        await this.refresh();
      } catch (e) {
        this.error = StorageService.getErrorMessage(e);
      } finally {
        this.busy = false;
      }
    }
  }

  async download(template: IThemeTemplate): Promise<void> {
    try {
      const file = await this.storage.exportTheme(template.source);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = StorageApiHelper.sanitizeName(template.design.name) + this.archiveExtension;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      this.error = StorageService.getErrorMessage(e);
    }
  }

  async importFile(file?: File): Promise<void> {
    if (!file) {
      return;
    }
    this.busy = true;
    try {
      const template = await this.storage.importTheme(this.importLocation, file);
      await this.refresh(template);
    } catch (e) {
      this.error = StorageService.getErrorMessage(e);
    } finally {
      this.busy = false;
    }
  }

  async prepare(allowMissing: boolean): Promise<IThemeSnapshot | false | undefined> {
    if (!this.current.custom) {
      return undefined;
    }
    this.error = '';
    this.busy = true;
    try {
      const result = await this.storage.prepareTheme(this.gameRef, this.current.custom, this.copyImages, allowMissing);
      if (!result.custom) {
        this.missing = result.missing.map(key => t('themeEditor.' + key)).join(', ');
        return false;
      }
      this.missing = '';
      return result.custom;
    } catch (e) {
      this.error = StorageService.getErrorMessage(e);
      return false;
    } finally {
      this.busy = false;
    }
  }
}
