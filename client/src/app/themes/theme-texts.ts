import {NgModule, Pipe, PipeTransform} from '@angular/core';

/**
 * The German texts of the theme editor and the built-in themes' names. This release has no translations, but the
 * editor names its colors, sizes and views by keys, so it looks them up here.
 */
const TEXTS = {
  'themes': {
    'studio': {
      'name': 'Studio',
      'description': 'Dunkel wie im Fernsehstudio, mit Teamfarben, Effekten und Siegertreppchen'
    },
    'daylight': {
      'name': 'Tageslicht',
      'description': 'Wie Studio, aber hell, für helle Räume und Beamer'
    },
    'classic': {
      'name': 'Klassisch',
      'description': 'Das schlichte Aussehen der früheren Versionen, ohne Effekte'
    }
  },
  'themeEditor': {
    'general': 'Allgemein',
    'name': 'Name der Vorlage',
    'title': 'Veranstaltungstitel',
    'base': 'Basistheme',
    'font': 'Schriftart',
    'inherit': 'Vom Basistheme',
    'palette': 'Grundfarben',
    'advanced': 'Antworten und Podium',
    'colors': {
      'background': 'Hintergrund',
      'surface': 'Karten',
      'text': 'Text',
      'brand': 'Akzent',
      'selected': 'Auswahl',
      'correct': 'Richtig',
      'wrong': 'Falsch',
      'gold': 'Gold',
      'silver': 'Silber',
      'bronze': 'Bronze'
    },
    'reset': 'Zurücksetzen',
    'images': 'Bilder',
    'logo': 'Logo',
    'background': 'Hintergrundbild',
    'upload': 'Hochladen',
    'fromUsb': 'Von USB',
    'remove': 'Entfernen',
    'quality': 'Bildqualität',
    'logoSize': {
      'standard': 'Standard · 1024 × 1024',
      'high': 'Hoch · 2048 × 2048',
      'original': 'Original'
    },
    'backgroundSize': {
      'standard': 'Standard · Full HD',
      'high': 'Hoch · 4K',
      'original': 'Original'
    },
    'position': 'Ecklogo im Spiel',
    'off': 'Aus',
    'column': 'Über der rechten Teamspalte',
    'header': 'In einer Kopfzeile',
    'free': 'Nur bei freiem Platz',
    'formats': 'PNG, JPEG oder WebP · bis 16 MiB und 40 Megapixel je Bild. Das Seitenverhältnis bleibt erhalten.',
    'invalidImage': 'Das Bild lässt sich nicht verwenden. Wähle eine PNG-, JPEG- oder WebP-Datei bis 16 MiB und 40 Megapixel.',
    'replaceMissing': 'Ein Bild fehlt. Ersetze oder entferne es vor dem Speichern.',
    'location': 'Speicherort',
    'readOnly': 'Dieser Speicherort ist nicht beschreibbar. Wähle für eine Kopie „Speichern unter“.',
    'preview': 'Vorschau',
    'teams': 'Teams',
    'rotate': 'Vorschau drehen',
    'waiting': 'Wartebildschirm',
    'question': 'Frage',
    'podium': 'Podium',
    'private': 'Nur für dich sichtbar. Die Anzeigen ändern sich erst beim Auswählen.',
    'contrast': 'Niedriger Textkontrast bei {{colors}}. Prüfe die Lesbarkeit in der Vorschau.',
    'sampleQuestion': 'Wie heißt die Hauptstadt von Australien?',
    'create': 'Eigenes Theme erstellen',
    'edit': 'Theme bearbeiten',
    'copy': 'Speichern unter',
    'copyName': '{{name}} – Kopie',
    'save': 'Speichern und auswählen',
    'saved': 'Aus diesem Spielstand',
    'export': 'Theme exportieren',
    'import': 'Theme importieren',
    'importTo': 'Importziel',
    'refresh': 'Themes aktualisieren',
    'delete': 'Theme löschen',
    'confirmDelete': 'Möchtest du „{{name}}“ löschen? Verknüpfte Spielstände können dann nicht mehr auf die Bilder zugreifen.',
    'pin': 'Bilder im Spiel speichern',
    'pinned': 'Die Bilder bleiben im Spiel erhalten, auch wenn du die Vorlage änderst oder ihren USB-Stick abziehst.',
    'linked': 'Das Spiel lädt die jeweils aktuellen Bilder aus der Vorlage. Ihr Speicherort muss verfügbar bleiben.',
    'missing': 'Fehlende Bilder – {{images}}. Prüfe den Speicherort, wähle ein anderes Theme oder starte ohne diese Bilder.',
    'without': 'Ohne fehlende Bilder starten'
  }
};

/**
 * The text for a key such as "themeEditor.colors.text", with {{parameters}} filled in; the key itself if it is unknown
 */
export function t(key: string, params?: Record<string, unknown>): string {
  let value: unknown = TEXTS;
  for (const part of key.split('.')) {
    value = (value as Record<string, unknown> | undefined)?.[part];
  }
  if (typeof value !== 'string') {
    return key;
  }
  return value.replace(/{{\s*(\w+)\s*}}/g, (match, name: string) => params?.[name] != null ? String(params[name]) : match);
}

@Pipe({name: 'text', standalone: true})
export class TextPipe implements PipeTransform {
  transform(key: string, params?: Record<string, unknown>): string {
    return t(key, params);
  }
}

@NgModule({imports: [TextPipe], exports: [TextPipe]})
export class TextModule {
}
