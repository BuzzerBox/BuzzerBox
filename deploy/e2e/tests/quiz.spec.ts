import path from 'node:path';
import {expect, test as base, type Page} from '@playwright/test';

const quizName = 'Playwright Beispielquiz';
const firstQuestion = 'Wie heißt die Hauptstadt von Australien?';
const secondQuestion = 'Welches dieser Tiere ist ein weiblicher Löwe?';
const red = 'Team Rot';
const blue = 'Team Blau';

const test = base.extend<{roles: {master: Page; screen: Page; board: Page}}>({
  roles: async ({browser, baseURL, locale}, use, testInfo) => {
    const masterContext = await browser.newContext({baseURL, locale});
    const screenContext = await browser.newContext({baseURL, locale});
    const boardContext = await browser.newContext({baseURL, locale});
    const contexts = [masterContext, screenContext, boardContext];
    // BuzzUI remembers its own language preference independently of the browser locale.
    await Promise.all(contexts.map(context => context.addInitScript(() => {
      localStorage.setItem('buzzerbox.language', 'de');
    })));
    const roles = {
      master: await masterContext.newPage(),
      screen: await screenContext.newPage(),
      board: await boardContext.newPage(),
    };

    try {
      await use(roles);
    } finally {
      if (testInfo.status !== testInfo.expectedStatus) {
        await Promise.all(Object.entries(roles).map(async ([role, page]) => {
          try {
            const screenshot = testInfo.outputPath(`${role}.png`);
            await page.screenshot({path: screenshot, timeout: 3_000, animations: 'disabled'});
            await testInfo.attach(role, {path: screenshot, contentType: 'image/png'});
          } catch (error) {
            console.warn(`Could not capture the ${role} page:`, error);
          }
        }));
      }
      await Promise.all(contexts.map(context => context.close()));
    }
  },
});

function teamCard(page: Page, name: string) {
  return page.locator('app-team-card').filter({has: page.getByText(name, {exact: true})});
}

async function expectScores(pages: Page[], redPoints: number, bluePoints: number) {
  for (const page of pages) {
    await expect(teamCard(page, red).locator('.points-value')).toHaveText(String(redPoints));
    await expect(teamCard(page, blue).locator('.points-value')).toHaveText(String(bluePoints));
  }
}

test('master, screen and virtual buzzers play a complete quiz', async ({roles: {master, screen, board}}) => {
  const views = [master, screen];
  const buzzer = (number: number) => board.locator('#buzzer-buttons-container .buzzer-button')
    .filter({hasText: new RegExp(`^\\s*${number}\\s*$`)});
  const dialog = master.getByRole('dialog');

  await test.step('Import the sample quiz and prepare two teams', async () => {
    await Promise.all([master.goto('/master'), screen.goto('/screen'), board.goto('/dev-board')]);
    await master.getByRole('link', {name: /^Spiele verwalten/}).click();
    const [chooser] = await Promise.all([
      master.waitForEvent('filechooser'),
      master.getByRole('button', {name: /Spiel hochladen/}).click(),
    ]);
    await chooser.setFiles(path.join(__dirname, 'fixtures', 'Beispielquiz.json'));
    await master.getByRole('button', {name: 'Importieren', exact: true}).click();
    await expect(master.getByText(/„Playwright Beispielquiz“ wurde importiert/)).toBeVisible();

    await master.locator('a.home-link').click();
    await master.getByRole('link', {name: /^Neues Spiel/}).click();
    await master.locator('mat-list-item').filter({hasText: quizName})
      .getByRole('button', {name: /Beginnen/}).click();
    for (const [number, name] of [[1, red], [2, blue]] as const) {
      const checkbox = master.getByRole('checkbox', {name: new RegExp(`Buzzer ${number}$`)});
      const row = master.locator('.team-row').filter({has: checkbox});
      await checkbox.check();
      await row.getByRole('textbox', {name: 'Teamname'}).fill(name);
    }
    await master.getByRole('radio', {name: /^Studio/}).click();
    await master.getByRole('button', {name: /Spiel starten/}).click();

    await expect(screen.locator('.welcome-title')).toHaveText(quizName);
    await expect(buzzer(1)).toBeVisible();
    await expect(buzzer(2)).toBeVisible();
    await expectScores(views, 0, 0);
  });

  await test.step('The first buzz locks out the second team', async () => {
    await master.getByRole('button', {name: /Spiel starten/}).click();
    for (const page of views) {
      await expect(page.getByText(firstQuestion, {exact: true})).toBeVisible();
    }
    await expect(master.getByRole('button', {name: /Buzzer frei$/})).toBeVisible();

    await buzzer(1).click();
    await expect(dialog.getByRole('heading')).toHaveText(`${red} hat gebuzzert`);
    await expect(teamCard(screen, red).locator('.team-card')).toHaveClass(/\bmarked\b/);
    await buzzer(2).click();
    await expect(dialog.getByRole('heading')).toHaveText(`${red} hat gebuzzert`);
    await expect(teamCard(screen, blue).locator('.team-card')).not.toHaveClass(/\bmarked\b/);

    await dialog.getByRole('button', {name: /Canberra/}).click();
    await dialog.getByRole('button', {name: /^Richtig/}).click();
    const correctAnswer = screen.getByRole('button', {name: /^Canberra/});
    await expect(correctAnswer).toBeVisible();
    await expect(correctAnswer).toHaveClass(/\bcorrect\b/);
    await expectScores(views, 1, 0);
  });

  await test.step('A wrong answer releases the buzzers on the same question', async () => {
    await master.getByRole('button', {name: 'Nächste Frage'}).click();
    await expect(screen.getByText(secondQuestion, {exact: true})).toBeVisible();
    await buzzer(1).click();
    await expect(dialog.getByRole('heading')).toHaveText(`${red} hat gebuzzert`);
    await dialog.getByRole('button', {name: /Tiger/}).click();
    await dialog.getByRole('button', {name: /^Falsch/}).click();
    await expect(dialog).toBeHidden();
    await expect(master.getByRole('button', {name: /Buzzer frei$/})).toBeVisible();
    await expect(teamCard(screen, red).locator('.team-card')).not.toHaveClass(/\bmarked\b/);
    await expectScores(views, 1, 0);

    await buzzer(2).click();
    await expect(dialog.getByRole('heading')).toHaveText(`${blue} hat gebuzzert`);
    await expect(teamCard(screen, blue).locator('.team-card')).toHaveClass(/\bmarked\b/);
    await expect(screen.getByText(secondQuestion, {exact: true})).toBeVisible();
  });

  await test.step('Both devices agree on the final score and the screen shows the winner', async () => {
    await dialog.getByRole('button', {name: /Löwin/}).click();
    await dialog.getByRole('button', {name: /^Richtig/}).click();
    await expectScores(views, 1, 2);
    await master.getByRole('button', {name: 'Spiel beenden', exact: true}).click();
    await dialog.getByRole('button', {name: 'Ja, ich will'}).click();

    const winner = screen.locator('.podium-place.place-1');
    await expect(winner.getByText(blue, {exact: true})).toBeVisible();
    await expect(winner.locator('.podium-points')).toHaveText('2');
  });
});
