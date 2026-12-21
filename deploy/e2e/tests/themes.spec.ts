import {expect, type Locator, type Page} from '@playwright/test';
import {chmod, mkdir, mkdtemp, rename, rm, writeFile} from 'node:fs/promises';
import {beginQuiz, buzzer, firstQuestion, openQuiz, test} from './quiz';
import {background, expectPattern, invalid, largeBackground, logo, replacement} from './theme-images';

const editor = (page: Page) => page.locator('app-theme-editor');
const button = (parent: Page | Locator, name: string) => parent.getByRole('button', {name, exact: true});
const theme = (page: Page, name: string) => page.getByRole('radio', {name: new RegExp('^' + name)});
const preview = (page: Page) => editor(page).frameLocator('iframe');
const file = (page: Page, name: string) => editor(page).locator('input[type=file][aria-label="' + name + '"]');

async function create(master: Page, name: string) {
  await button(master, 'Eigenes Theme erstellen').click();
  await editor(master).getByLabel('Name der Vorlage').fill(name);
  await editor(master).getByLabel('Veranstaltungstitel').fill(name + ' 2027');
}

async function save(master: Page) {
  await button(editor(master), 'Speichern und auswählen').click();
  await expect(editor(master)).toHaveCount(0);
  await expect(master.getByRole('checkbox', {name: 'Bilder im Spiel speichern'})).toBeVisible();
}

async function setColor(page: Page, name: string, value: string) {
  await editor(page).getByLabel(name, {exact: true}).evaluate((input: HTMLInputElement, color) => {
    input.value = color;
    input.dispatchEvent(new Event('input', {bubbles: true}));
  }, value);
}

async function resume(master: Page, quizName: string) {
  await master.getByRole('link', {name: /^Spiel fortsetzen/}).click();
  await master.locator('mat-list-item').filter({hasText: quizName}).getByRole('button', {name: /Fortsetzen/}).click();
  await expect(master.getByRole('radio', {checked: true})).toContainText('Aus diesem Spielstand');
}

async function pause(master: Page) {
  await expect(master.locator('.autosave')).not.toHaveClass(/autosave-error/);
  await master.getByTitle('Mehr', {exact: true}).click();
  await master.getByRole('menuitem', {name: /Spiel pausieren/}).click();
  await button(master, 'Pausieren').click();
  await expect(master).toHaveURL(/\/master\/home$/);
}

test('[CE0010] previews a private design and shows it on two screens through a full quiz', async ({roles, extraDevice}) => {
  const {master, screen, board} = roles;
  const externalFonts: string[] = [];
  for (const page of [screen, master, extraDevice]) {
    page.on('request', request => {
      if (request.resourceType() === 'font' && new URL(request.url()).hostname !== 'client') {
        externalFonts.push(request.url());
      }
    });
  }
  await openQuiz(roles);
  await create(master, 'Sommerfest');
  const draft = editor(master);
  await draft.getByLabel('Schriftart').selectOption({label: 'Roboto'});
  await draft.getByText('Antworten und Podium', {exact: true}).click();
  await setColor(master, 'Richtig', '#117733');
  await setColor(master, 'Falsch', '#991155');
  await setColor(master, 'Gold', '#ff7700');
  await file(master, 'Logo').setInputFiles(logo);
  await draft.getByLabel('Ecklogo im Spiel').selectOption('column');
  await file(master, 'Hintergrundbild').setInputFiles(background);
  await expect(preview(master).locator('.event-title')).toHaveText('Sommerfest 2027');
  await expect(screen.locator('.event-title')).toHaveCount(0);
  await draft.getByRole('combobox', {name: 'Vorschau'}).selectOption('question');
  await expect(preview(master).locator('button.correct')).toHaveCSS('background-color', 'rgb(17, 119, 51)');
  await expect(preview(master).locator('button.wrong')).toHaveCSS('background-color', 'rgb(153, 17, 85)');
  for (const position of ['column', 'header', 'free']) {
    await draft.getByLabel('Ecklogo im Spiel').selectOption(position);
    await expect(preview(master).locator('.corner-logo.' + position)).toBeVisible();
    await draft.getByRole('combobox', {name: 'Teams'}).selectOption({label: '8'});
    await expect(preview(master).locator('app-team-card')).toHaveCount(8);
    await expect(preview(master).locator('.corner-logo')).toHaveCount(position === 'free' ? 0 : 1);
    await draft.getByRole('combobox', {name: 'Teams'}).selectOption({label: '2'});
  }
  await draft.getByLabel('Ecklogo im Spiel').selectOption('column');
  await button(draft, 'Vorschau drehen').click();
  await expect(preview(master).locator('.play-container')).toHaveCSS('flex-direction', 'column');
  await draft.getByRole('combobox', {name: 'Vorschau'}).selectOption('podium');
  await expect(preview(master).locator('.place-1 .podium-block')).toHaveCSS('border-top-color', 'rgb(255, 119, 0)');
  await save(master);
  await expect(screen.locator('.event-title')).toHaveText('Sommerfest 2027');
  await expectPattern(screen);
  await extraDevice.goto('/screen');
  await expectPattern(extraDevice);
  await button(master, 'Spiel starten').click();
  await expect(screen.locator('.welcome-title')).toBeVisible();
  await beginQuiz(roles);
  await screen.reload();
  await expect(screen.getByText(firstQuestion, {exact: true})).toBeVisible();
  for (const page of [screen, extraDevice]) {
    const corner = page.locator('.corner-logo');
    await expect(corner).toHaveJSProperty('naturalWidth', 400);
    await expect(corner).toHaveCSS('object-fit', 'contain');
    const card = await page.locator('.teams-right-pane app-team-card').boundingBox();
    const rect = await corner.boundingBox();
    expect(rect.y + rect.height).toBeLessThanOrEqual(card.y + 1);
    await expect(page.locator('html')).toHaveCSS('--bb-display-font', /Roboto/);
  }
  await expect(master.locator('.corner-logo')).toHaveCount(0);
  await buzzer(board, 1).click();
  await master.getByRole('dialog').getByRole('button', {name: /Canberra/}).click();
  await master.getByRole('dialog').getByRole('button', {name: /^Richtig/}).click();
  await expect(screen.locator('button.correct')).toHaveCSS('background-color', 'rgb(17, 119, 51)');
  await button(master, 'Nächste Frage').click();
  await button(master, 'Spiel beenden').click();
  await button(master, 'Ja, ich will').click();
  await expect(screen.locator('.place-1 .podium-block')).toHaveCSS('border-top-color', 'rgb(255, 119, 0)');
  expect(externalFonts).toEqual([]);
  await master.close();
  await expect(screen.locator('.event-title')).toHaveText('Sommerfest 2027');
});

for (const copy of [true, false]) {
  test(`[CE0011] resumes with the theme USB stick unplugged (copy = ${copy})`, async ({roles}) => {
    const {master, screen} = roles;
    const quizName = await openQuiz(roles);
    const temporary = await mkdtemp('/artifacts/usb/.theme-test-');
    const stick = temporary.replace('/.theme-test-', '/Stick-');
    const removed = temporary + '/offline';
    await mkdir(stick);
    try {
      await chmod(stick, 0o777);
      await writeFile(stick + '/event-logo.png', logo.buffer);
      await create(master, copy ? 'Pinned' : 'Linked');
      const draft = editor(master);
      await draft.getByRole('button', {name: 'Von USB'}).first().click();
      await draft.locator('app-media-browser .pick-button').first().click();
      await draft.getByLabel('Ecklogo im Spiel').selectOption('header');
      await draft.locator('app-storage-locations:visible mat-button-toggle').filter({hasText: 'Stick-'}).click();
      await save(master);
      const pin = master.getByRole('checkbox', {name: 'Bilder im Spiel speichern'});
      await expect(pin).toBeChecked();
      if (!copy) { await pin.uncheck(); }
      await button(master, 'Spiel starten').click();
      await expect(screen.locator('img.header')).toHaveJSProperty('naturalWidth', 400);
      await beginQuiz(roles);
      await pause(master);
      await rename(stick, removed);
      await resume(master, quizName);
      await button(master, 'Spiel fortsetzen').click();
      if (!copy) {
        await expect(master.getByText(/Fehlende Bilder/)).toBeVisible();
        await button(master, 'Ohne fehlende Bilder starten').click();
      }
      await expect(screen.getByText(firstQuestion, {exact: true})).toBeVisible();
      await screen.reload();
      await expect(screen.getByText(firstQuestion, {exact: true})).toBeVisible();
      if (copy) {
        await expect(screen.locator('img.header')).toHaveJSProperty('naturalWidth', 400);
      } else {
        await expect(screen.locator('img.header')).toHaveCount(0);
      }
    } finally {
      await rm(stick, {recursive: true, force: true});
      await rm(temporary, {recursive: true, force: true});
    }
  });
}

test('[CE0012] round-trips an archive, replaces its logo and restores built-in themes', async ({roles}) => {
  const {master, screen} = roles;
  await openQuiz(roles);
  await create(master, 'Archiv');
  await file(master, 'Logo').setInputFiles(invalid);
  await expect(editor(master).getByRole('alert')).toContainText('Bild');
  await file(master, 'Logo').setInputFiles(logo);
  await save(master);
  const download = master.waitForEvent('download');
  await button(master, 'Theme exportieren').click();
  const archive = await download;
  expect(archive.suggestedFilename()).toMatch(/\.buzzerbox-theme\.tar\.gz$/);
  await button(master, 'Theme löschen').click();
  await button(master.getByRole('dialog'), 'Löschen').click();
  await expect(master.getByRole('dialog')).toBeHidden();
  const importButton = button(master, 'Theme importieren');
  await expect(importButton).toBeEnabled();
  await expect(theme(master, 'Archiv')).toHaveCount(0);
  const [chooser] = await Promise.all([master.waitForEvent('filechooser'), importButton.click()]);
  await chooser.setFiles(await archive.path());
  await expect(theme(master, 'Archiv')).toBeChecked();
  await expect(screen.locator('.event-title')).toHaveText('Archiv 2027');
  await expect(screen.locator('img.logo')).toHaveJSProperty('naturalWidth', 400);
  await button(master, 'Theme bearbeiten').click();
  await file(master, 'Logo').setInputFiles(replacement);
  await save(master);
  await expect(screen.locator('img.logo')).toHaveJSProperty('naturalWidth', 300);
  await theme(master, 'Klassisch').click();
  await expect(screen.locator('mat-spinner')).toBeVisible();
  await theme(master, 'Studio').click();
  await expect(screen.locator('img.logo')).toHaveAttribute('src', 'assets/images/logo.png');
  await expect(screen.locator('.event-title')).toHaveCount(0);
});

test('[CE0013] scales a large background and uploads the original through the proxy', async ({roles}) => {
  const {master, screen} = roles;
  await openQuiz(roles);
  await create(master, 'Panorama');
  const large = largeBackground();
  expect(large.buffer.byteLength).toBeGreaterThan(1024 * 1024);
  await file(master, 'Hintergrundbild').setInputFiles(large);
  const draft = editor(master);
  const thumbnail = draft.locator('.picture img');
  await expect(thumbnail).toHaveJSProperty('naturalWidth', 1920);
  await draft.getByLabel('Bildqualität').selectOption('high');
  await expect(thumbnail).toHaveJSProperty('naturalWidth', 3840);
  await draft.getByLabel('Bildqualität').selectOption('original');
  await save(master);
  await expect(screen.locator('.theme-background')).toHaveJSProperty('naturalWidth', 3840);
});

for (const copy of [true, false]) {
  test(`[CE0014] updates only linked pictures when a template changes (copy = ${copy})`, async ({roles}) => {
    const {master, screen} = roles;
    const name = copy ? 'Festival' : 'Konzert';
    const quiz = await openQuiz(roles);
    await create(master, name);
    await file(master, 'Logo').setInputFiles(logo);
    await editor(master).getByLabel('Ecklogo im Spiel').selectOption('free');
    await save(master);
    if (!copy) {
      await master.getByRole('checkbox', {name: 'Bilder im Spiel speichern'}).uncheck();
    }
    await button(master, 'Spiel starten').click();
    await expect(screen.locator('.corner-logo.free')).toHaveJSProperty('naturalWidth', 400);
    await beginQuiz(roles);
    await pause(master);
    await resume(master, quiz);

    await theme(master, name).filter({hasNotText: 'Aus diesem Spielstand'}).click();
    await button(master, 'Theme bearbeiten').click();
    await editor(master).getByLabel('Veranstaltungstitel').fill('Neuer Titel');
    await file(master, 'Logo').setInputFiles(replacement);
    await save(master);
    await expect(screen.locator('.event-title')).toHaveText('Neuer Titel');
    await theme(master, name).filter({hasText: 'Aus diesem Spielstand'}).click();
    await expect(screen.locator('.event-title')).toHaveText(name + ' 2027');
    await expect(screen.locator('img.logo')).toHaveJSProperty('naturalWidth', copy ? 400 : 300);
    await button(master, 'Spiel fortsetzen').click();
    await expect(screen.getByText(firstQuestion, {exact: true})).toBeVisible();
    await expect(screen.locator('.corner-logo.free')).toHaveJSProperty('naturalWidth', copy ? 400 : 300);
  });
}

test('[CE0015] broadcasts a selection before teams exist and restores the lobby on cancel', async ({roles, extraDevice}) => {
  const {master, screen} = roles;
  await openQuiz(roles);
  const oldTitle = await screen.locator('.event-title').allTextContents();
  for (const number of [1, 2]) {
    await master.getByRole('checkbox', {name: new RegExp('Buzzer ' + number + '$')}).uncheck();
  }
  await expect(screen.locator('.team')).toHaveCount(0);
  await create(master, 'Vorabend');
  const title = 'Sommerfest 2027 – ' + 'Veranstaltung '.repeat(7).trim();
  await editor(master).getByLabel('Veranstaltungstitel').fill(title);
  await save(master);
  await extraDevice.setViewportSize({width: 540, height: 960});
  await extraDevice.goto('/screen');
  for (const page of [screen, extraDevice]) {
    await expect(page.locator('.event-title')).toHaveText(title);
    await expect(page.locator('.team')).toHaveCount(0);
    const heading = await page.locator('.event-title').boundingBox();
    const status = await page.locator('.message').boundingBox();
    expect(heading.y + heading.height).toBeLessThanOrEqual(status.y);
  }
  expect((await extraDevice.request.get('/storage/locations/box/themes')).status()).toBe(401);
  await master.getByRole('link', {name: 'Abbrechen'}).click();
  for (const page of [screen, extraDevice]) {
    await expect(page.locator('.event-title')).toHaveText(oldTitle);
  }
});

test('[CE0016] copies a design with JPEG and WebP files to a separate USB template', async ({roles}) => {
  const {master, screen} = roles;
  await openQuiz(roles);
  const stick = await mkdtemp('/artifacts/usb/Transfer-');
  try {
    await chmod(stick, 0o777);
    await create(master, 'Treffen');
    const pictures = await master.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#086080';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return ['image/jpeg', 'image/webp'].map(type => canvas.toDataURL(type).split(',')[1]);
    });
    await file(master, 'Logo').setInputFiles({name: 'logo.webp', mimeType: 'image/webp', buffer: Buffer.from(pictures[1], 'base64')});
    await expect(editor(master).locator('.picture img')).toHaveJSProperty('naturalWidth', 480);
    await file(master, 'Hintergrundbild').setInputFiles({name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(pictures[0], 'base64')});
    await save(master);
    await expect(screen.locator('.logo')).toHaveAttribute('src', /\.webp$/);
    await expect(screen.locator('.theme-background')).toHaveAttribute('src', /\.jpeg$/);
    await button(master, 'Speichern unter').click();
    await editor(master).getByLabel('Name der Vorlage').fill('Reise');
    await editor(master).locator('mat-button-toggle').filter({hasText: 'Transfer-'}).click();
    await save(master);
    await expect(theme(master, 'Reise')).toHaveAttribute('aria-checked', 'true');
    await expect(screen.locator('img.logo')).toHaveAttribute('src', /Transfer-/);
    await expect(screen.locator('img.logo')).toHaveJSProperty('naturalWidth', 480);
    await expect(screen.locator('.theme-background')).toHaveAttribute('src', /Transfer-.*\.jpeg$/);
    await expect(screen.locator('.theme-background')).toHaveJSProperty('naturalWidth', 480);
    await button(master, 'Theme löschen').click();
    await button(master.getByRole('dialog'), 'Löschen').click();
    await theme(master, 'Treffen').click();
    await expect(theme(master, 'Reise')).toHaveCount(0);
    await expect(theme(master, 'Treffen')).toHaveAttribute('aria-checked', 'true');
    await expect(screen.locator('img.logo')).toHaveAttribute('src', /themes\/box\//);
    await expect(screen.locator('.theme-background')).toHaveJSProperty('naturalWidth', 480);
  } finally {
    await rm(stick, {recursive: true, force: true});
  }
});
