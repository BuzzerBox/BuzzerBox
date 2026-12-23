import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {expect, test as base, type FileChooser, type Page} from '@playwright/test';

export const firstQuestion = 'Wie heißt die Hauptstadt von Australien?';
export const secondQuestion = 'Welches dieser Tiere ist ein weiblicher Löwe?';
export const red = 'Team Rot';
export const blue = 'Team Blau';

export interface Roles {
  master: Page;
  screen: Page;
  board: Page;
  extra?: Page;
}

export const test = base.extend<{roles: Roles; extraDevice: Page}>({
  extraDevice: async ({context, roles}, use) => {
    roles.extra = await context.newPage();
    await use(roles.extra);
  },
  // Keep the extra device's context alive through cleanup in case it took over as master.
  roles: async ({browser, baseURL, locale, context}, use, testInfo) => {
    const masterContext = await browser.newContext({baseURL, locale});
    const screenContext = await browser.newContext({baseURL, locale});
    const boardContext = await browser.newContext({baseURL, locale});
    const contexts = [masterContext, screenContext, boardContext];
    // BuzzUI remembers its own language preference independently of the browser locale.
    await Promise.all([...contexts, context].map(device => device.addInitScript(() => {
      localStorage.setItem('buzzerbox.language', 'de');
    })));
    const roles: Roles = {
      master: await masterContext.newPage(),
      screen: await screenContext.newPage(),
      board: await boardContext.newPage(),
    };

    try {
      await use(roles);
    } finally {
      if (testInfo.status !== testInfo.expectedStatus) {
        await Promise.all(Object.entries(roles).map(async ([role, page]) => {
          if (role === 'extra' && page === roles.master) { return; }
          if (page.isClosed()) { return; }
          try {
            const screenshot = testInfo.outputPath(`${role}.png`);
            await page.screenshot({path: screenshot, timeout: 3_000, animations: 'disabled'});
            await testInfo.attach(role, {path: screenshot, contentType: 'image/png'});
          } catch (error) {
            console.warn(`Could not capture the ${role} page:`, error);
          }
        }));
      }
      try {
        // The server holds on to a running game even when every browser has left.
        if (testInfo.status !== testInfo.expectedStatus) {
          const context = roles.master.context();
          if (!roles.master.isClosed()) { await roles.master.close(); }
          roles.master = await context.newPage();
          await roles.master.goto('/master');
          await expect(roles.master).toHaveURL(/\/master\/(play|home|master-already-registered)$/);
          if (roles.master.url().endsWith('/master-already-registered')) {
            await takeOver(roles.master);
          }
        }
        if (!roles.master.isClosed() && await roles.master.locator('app-connection-notice').count()) {
          await discardGame(roles.master);
        }
      } finally {
        await Promise.all(contexts.map(context => context.close()));
      }
    }
  },
});

export function teamCard(page: Page, name: string) {
  return page.locator('app-team-card').filter({has: page.getByText(name, {exact: true})});
}

export async function expectScores(pages: Page[], redPoints: number, bluePoints: number) {
  for (const page of pages) {
    await expect(teamCard(page, red).locator('.points-value')).toHaveText(String(redPoints));
    await expect(teamCard(page, blue).locator('.points-value')).toHaveText(String(bluePoints));
  }
}

export function buzzer(board: Page, number: number) {
  return board.locator('#buzzer-buttons-container .buzzer-button')
    .filter({hasText: new RegExp(`^\\s*${number}\\s*$`)});
}

export type QuizVariant = 'default' | 'lockout' | 'multi';

export async function uploadQuiz(master: Page, name: string, file: Parameters<FileChooser['setFiles']>[0]) {
  const [chooser] = await Promise.all([
    master.waitForEvent('filechooser'),
    master.getByRole('button', {name: /Spiel hochladen/}).click(),
  ]);
  await chooser.setFiles(file);
  await master.locator('input[name=gameName]').fill(name);
  await master.getByRole('button', {name: 'Importieren', exact: true}).click();
  await expect(master.getByText(`„${name}“ wurde importiert`)).toBeVisible();
}

export async function openPreparation({master, screen, board}: Roles, missingMedia = false, variant: QuizVariant = 'default') {
  const quizName = `Playwright Beispielquiz ${test.info().testId.slice(-8)}`;
  await test.step('Import the sample quiz and open preparation', async () => {
    await Promise.all([master.goto('/master'), screen.goto('/screen'), board.goto('/dev-board')]);
    await expect(master).toHaveURL(/\/master\/home$/);
    await master.getByRole('link', {name: /^Spiele verwalten/}).click();
    const fixture = path.join(__dirname, 'fixtures', 'Beispielquiz.json');
    if (missingMedia || variant !== 'default') {
      const bundle = JSON.parse(await readFile(fixture, 'utf8'));
      if (missingMedia) {
        bundle.game.questions[0].mediaDetails = {fileSrc: 'missing.png'};
      }
      if (variant !== 'default') {
        bundle.game.scoring = {...bundle.game.scoring, lockAfterWrongAnswer: true, wrongAnswer: 'one'};
      }
      if (variant === 'multi') {
        const question = bundle.game.questions[1];
        question.text = 'Welche dieser Tiere sind Großkatzen?';
        question.answers[0].isCorrect = true;
      }
      await uploadQuiz(master, quizName, {name: 'sample.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bundle))});
    } else {
      await uploadQuiz(master, quizName, fixture);
    }

    await master.locator('a.home-link').click();
    await master.getByRole('link', {name: /^Neues Spiel/}).click();
    await master.locator('mat-list-item').filter({hasText: quizName})
      .getByRole('button', {name: /Beginnen/}).click();
    await expect(master.locator('.team-row').first()).toBeVisible();
  });
  return quizName;
}

export async function openQuiz(roles: Roles, variant: QuizVariant = 'default') {
  const {master} = roles;
  const quizName = await openPreparation(roles, false, variant);
  await test.step('Prepare two teams manually', async () => {
    for (const [number, name] of [[1, red], [2, blue]] as const) {
      const checkbox = master.getByRole('checkbox', {name: new RegExp(`Buzzer ${number}$`)});
      const row = master.locator('.team-row').filter({has: checkbox});
      await checkbox.check();
      await row.getByRole('textbox', {name: 'Teamname'}).fill(name);
    }
  });
  return quizName;
}

export async function prepareQuiz(roles: Roles, theme = 'Studio', variant: QuizVariant = 'default') {
  const {master, screen, board} = roles;
  const views = [master, screen];
  const quizName = await openQuiz(roles, variant);
  await test.step('Select the theme and start the quiz', async () => {
    await master.getByRole('radio', {name: new RegExp(`^${theme}`)}).click();
    await master.getByRole('button', {name: /Spiel starten/}).click();

    await expect(screen.locator('.welcome-title')).toHaveText(quizName);
    await expect(buzzer(board, 1)).toBeVisible();
    await expect(buzzer(board, 2)).toBeVisible();
    await expectScores(views, 0, 0);
  });
}

export async function beginQuiz({master, screen}: Roles) {
  await master.getByRole('button', {name: /Spiel starten/}).click();
  for (const page of [master, screen]) {
    await expect(page.getByText(firstQuestion, {exact: true})).toBeVisible();
  }
  await expect(master.getByRole('button', {name: /Buzzer frei$/})).toBeVisible();
}

export async function takeOver(master: Page) {
  await master.getByRole('button', {name: /Steuerung übernehmen/}).click();
  await master.getByRole('dialog').getByRole('button', {name: 'Übernehmen', exact: true}).click();
  await expect(master).toHaveURL(/\/master\/(play|home)$/);
}

async function discardGame(master: Page) {
  const later = master.getByRole('button', {name: 'Später bewerten'});
  if (await later.isVisible()) {
    await later.click({timeout: 5000});
    await expect(later).toBeHidden();
  }
  await master.getByTitle('Mehr', {exact: true}).click();
  await master.getByRole('menuitem', {name: /Spiel verwerfen/}).click();
  await master.getByRole('button', {name: 'Verwerfen', exact: true}).click();
  await expect(master).toHaveURL(/\/master\/home$/);
}
