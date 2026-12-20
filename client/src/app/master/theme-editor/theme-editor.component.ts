import {FormsModule} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatProgressBarModule} from '@angular/material/progress-bar';
import {TextModule} from '../../themes/theme-texts';
import {StorageBrowserModule} from '../media-browser/storage-browser.module';
import {Component, ElementRef, HostListener, inject, OnDestroy, OnInit, ViewChild} from '@angular/core';
import {MAT_DIALOG_DATA, MatDialogModule, MatDialogRef} from '@angular/material/dialog';
import {IStorageLocation, IScreenDesign, IThemeTemplate, THEME_IMAGES, THEME_IMAGE_BYTES, THEME_COLORS, ThemeColor,
  ThemeImage, ImageQuality, isScreenDesign} from '../../../../../shared/shared';
import {StorageService} from '../../services/storage.service';
import {t} from '../../themes/theme-texts';
import {IPickedMedia} from '../media-browser/media-browser.component';
import {imageUrl, lowContrast, PALETTES} from '../../themes/design';
import {processImage} from '../../themes/theme-images';
import type {PreviewScene} from '../../themes/preview';

export interface ThemeEditorData {
  template?: IThemeTemplate;
  copy: boolean;
  locationId: string;
}

@Component({
  selector: 'app-theme-editor',
  templateUrl: './theme-editor.component.html',
  styleUrls: ['./theme-editor.component.css'],
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatIconModule, MatProgressBarModule, TextModule, StorageBrowserModule]
})
export class ThemeEditorComponent implements OnInit, OnDestroy {
  @ViewChild('frame') frame: ElementRef<HTMLIFrameElement>;
  readonly data = inject<ThemeEditorData>(MAT_DIALOG_DATA);
  private readonly dialog = inject<MatDialogRef<ThemeEditorComponent, IThemeTemplate>>(MatDialogRef);
  private readonly storage = inject(StorageService);
  readonly palettes = PALETTES;
  readonly images = THEME_IMAGES;
  readonly groups = [THEME_COLORS.slice(0, 5), THEME_COLORS.slice(5)];
  readonly editing = !!this.data.template && !this.data.copy;
  readonly design: IScreenDesign = this.data.template ? structuredClone(this.data.template.design)
    : {base: 'studio', colors: {}, quality: {}, name: ''};
  readonly urls: PreviewScene['images'] = {};
  private originals: Partial<Record<ThemeImage, Blob>> = {};
  private pictures: Partial<Record<ThemeImage, Blob>> = {};
  private destroyed = false;
  mode: PreviewScene['mode'] = 'waiting';
  teams = 2;
  portrait = false;
  busy = false;
  saving = false;
  error = '';
  missing: ThemeImage[] = [];
  target: IStorageLocation;
  stick: IStorageLocation;
  picking?: ThemeImage;

  constructor() {
    if (this.data.copy) {
      this.design.name = t('themeEditor.copyName', {name: this.design.name}).slice(0, 80);
    }
  }

  async ngOnInit(): Promise<void> {
    if (this.data.template) {
      this.busy = true;
      for (const key of THEME_IMAGES) {
        const url = imageUrl({themeId: this.design.base, custom: this.data.template}, key);
        if (url) {
          try {
            const blob = await this.load(url);
            await this.setImage(key, blob, this.design.quality[key] ?? 'standard');
          } catch {
            this.missing.push(key);
          }
        }
      }
      this.busy = false;
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    Object.values(this.urls).forEach(url => URL.revokeObjectURL(url));
  }

  @HostListener('window:message', ['$event'])
  ready(event: MessageEvent): void {
    if (event.origin === location.origin && event.source === this.frame?.nativeElement.contentWindow
        && event.data === 'theme-preview-ready') {
      this.preview();
    }
  }

  preview(): void {
    const scene: PreviewScene = {
      mode: this.mode, teams: this.teams, images: this.urls,
      design: {...this.design, name: this.design.name.trim() || '…'}
    };
    this.frame?.nativeElement.contentWindow.postMessage(scene, location.origin);
  }

  reset(key: ThemeColor): void {
    delete this.design.colors[key];
    this.preview();
  }

  get warnings(): string {
    return lowContrast(this.design).map(key => t('themeEditor.colors.' + key)).join(', ');
  }

  get valid(): boolean {
    return !this.busy && !this.missing.length && !!this.target?.writable && isScreenDesign(this.design)
      && (!this.editing || this.target.id === this.data.template.source.locationId);
  }

  remove(key: ThemeImage): void {
    if (this.urls[key]) {
      URL.revokeObjectURL(this.urls[key]);
    }
    delete this.urls[key];
    delete this.originals[key];
    delete this.pictures[key];
    delete this.design.quality[key];
    if (key === 'logo') {
      delete this.design.corner;
    }
    this.missing = this.missing.filter(k => key !== k);
    this.error = '';
    this.preview();
  }

  private async setImage(key: ThemeImage, blob: Blob, quality: ImageQuality): Promise<void> {
    const picture = await processImage(blob, key, quality);
    if (this.destroyed) {
      return;
    }
    if (this.urls[key]) {
      URL.revokeObjectURL(this.urls[key]);
    }
    this.originals[key] = blob;
    this.pictures[key] = picture;
    this.urls[key] = URL.createObjectURL(picture);
    this.design.quality[key] = quality;
    this.missing = this.missing.filter(k => key !== k);
    this.preview();
  }

  async upload(key: ThemeImage, file?: Blob, quality = this.design.quality[key] ?? 'standard'): Promise<void> {
    const original = file ?? this.originals[key];
    if (original) {
      await this.run(() => this.setImage(key, original, quality));
    }
  }

  private async load(url: string): Promise<Blob> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('Das Bild lässt sich nicht verwenden. Wähle eine PNG-, JPEG- oder WebP-Datei bis 16 MiB und 40 Megapixel.');
    }
    return response.blob();
  }

  async pick(media: IPickedMedia): Promise<void> {
    await this.run(async () => {
      if (media.entry.type !== 'file' || media.entry.size > THEME_IMAGE_BYTES) {
        throw new Error('Das Bild lässt sich nicht verwenden. Wähle eine PNG-, JPEG- oder WebP-Datei bis 16 MiB und 40 Megapixel.');
      }
      const blob = await this.load(StorageService.getStickMediaUrl(media.location, media.path));
      await this.setImage(this.picking, blob, this.design.quality[this.picking] ?? 'standard');
      this.picking = undefined;
    });
  }

  async save(): Promise<void> {
    if (this.valid) {
      await this.run(async () => {
        const design = {...this.design, name: this.design.name.trim(), title: this.design.title?.trim() || undefined};
        this.saving = true;
        try {
          const saved = await this.storage.saveTheme(this.target.id, design, this.pictures,
            this.editing ? this.data.template.source.id : undefined);
          this.dialog.close(saved);
        } finally {
          this.saving = false;
        }
      });
    }
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy = true;
    this.error = '';
    try {
      await action();
    } catch (e) {
      this.error = StorageService.getErrorMessage(e);
    } finally {
      this.busy = false;
    }
  }
}
