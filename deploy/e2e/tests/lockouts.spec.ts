import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {expect, type Page} from '@playwright/test';
import {beginQuiz, blue, buzzer, expectScores, firstQuestion, prepareQuiz, red, type Roles, secondQuestion,
  teamCard, test, uploadQuiz} from './quiz';

async function start(roles: Roles, variant: 'default' | 'lockout' | 'multi' = 'lockout') {
  await prepareQuiz(roles, 'Studio', variant);
  const name = await roles.screen.locator('.welcome-title').innerText();
  await beginQuiz(roles);
  return name;
}

async function buzz({master, screen, board}: Roles, number: 1 | 2) {
  const name = number === 1 ? red : blue;
  await buzzer(board, number).click();
  const dialog = master.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toHaveText(`${name} hat gebuzzert`);
  await expect(teamCard(screen, name).locator('.team-card')).toHaveClass(/\bmarked\b/);
  return dialog;
}

async function wrong(roles: Roles, number: 1 | 2) {
  const dialog = await buzz(roles, number);
  await dialog.getByRole('button', {name: /^Falsch/}).click();
  await expect(dialog).toBeHidden();
}

async function locked({master, screen}: Roles, ...names: string[]) {
  for (const page of [master, screen]) {
    for (const name of [red, blue]) {
      const card = teamCard(page, name);
      await expect(card).toBeVisible();
      const badge = card.locator('.lockout');
      if (names.includes(name)) {
        await expect(badge).toContainText('Gesperrt');
        await expect(badge.locator('mat-icon')).toHaveText('lock');
      } else {
        await expect(badge).toHaveCount(0);
      }
    }
  }
  const status = master.locator('.lockout-controls');
  if (names.length) {
    await expect(status).toContainText(names.length === 2 ? 'Alle Teams gesperrt' : '1 von 2 Teams gesperrt');
  } else {
    await expect(status).toHaveCount(0);
  }
}

async function bothOut(roles: Roles) {
  await wrong(roles, 1);
  await locked(roles, red);
  await wrong(roles, 2);
  await locked(roles, red, blue);
}

const unlockRed = (master: Page) => teamCard(master, red).getByRole('button', {name: 'Entsperren', exact: true}).click();
const unlockAll = (master: Page) => master.getByRole('button', {name: /Alle entsperren/}).click();

test('[CE0021] an existing quiz lets the same team retry a wrong answer', async ({roles}) => {
  await start(roles, 'default');
  await wrong(roles, 1);
  await locked(roles);
  await buzz(roles, 1);
});

test('[CE0022] the scoring editor saves and round-trips the lockout rule', async ({roles}, testInfo) => {
  const {master} = roles;
  const name = 'Lockout editor ' + testInfo.testId.slice(-8);
  await master.goto('/master');
  await master.getByRole('link', {name: /^Spiele verwalten/}).click();
  await uploadQuiz(master, name, path.join(__dirname, 'fixtures', 'Beispielquiz.json'));
  const panel = (title: string) => master.locator('mat-expansion-panel').filter({hasText: title});
  const edit = async (title: string) => {
    await panel(title).locator('mat-expansion-panel-header').click();
    await panel(title).getByRole('button', {name: /Entwurf bearbeiten|Neue Version daraus/}).first().click();
    await expect(master.getByRole('tab', {name: /Fragen/})).toHaveAttribute('aria-selected', 'true');
    await master.getByRole('tab', {name: /Spiel/}).click();
    await master.getByText('Wertung', {exact: true}).click();
  };
  const options = master.locator('.lockout-options');
  await edit(name);
  await expect(options.locator('.mat-button-toggle-checked')).toContainText('Alle Teams dürfen erneut buzzern');
  await options.getByText('Team bis zur nächsten Frage sperren').click();
  for (let step = 0; step < 2; step++) {
    await master.getByRole('button', {name: 'Weiter', exact: true}).click();
  }
  await master.getByRole('button', {name: 'Spiel speichern'}).click();
  await master.getByRole('link', {name: 'Zur Spielverwaltung'}).click();
  await panel(name).locator('mat-expansion-panel-header').click();
  const [download] = await Promise.all([
    master.waitForEvent('download'),
    panel(name).getByRole('button', {name: /Ohne Medien herunterladen/}).click(),
  ]);
  const file = testInfo.outputPath('export.json');
  await download.saveAs(file);
  expect(JSON.parse(await readFile(file, 'utf8')).game.scoring.lockAfterWrongAnswer).toBe(true);
  await uploadQuiz(master, name + ' copy', file);
  await edit(name + ' copy');
  await expect(options.locator('.mat-button-toggle-checked')).toContainText('Team bis zur nächsten Frage sperren');
});

test('[CE0023] a locked press loses to the next eligible team', async ({roles}) => {
  await start(roles);
  await wrong(roles, 1);
  await locked(roles, red);
  await expectScores([roles.master, roles.screen], -1, 0);
  await buzzer(roles.board, 1).click();
  await buzz(roles, 2);
});

test('[CE0024] all teams stay out until the master decides what to do', async ({roles}) => {
  await start(roles);
  await bothOut(roles);
  await buzzer(roles.board, 1).click();
  await buzzer(roles.board, 2).click();
  await expect(roles.master.locator('button.buzzer-lock')).toBeDisabled();
  await expect(roles.screen.getByText(firstQuestion, {exact: true})).toBeVisible();
  await expectScores([roles.master, roles.screen], -1, -1);
  await expect(roles.master.getByRole('dialog')).toHaveCount(0);
  await roles.master.getByRole('button', {name: 'Nächste Frage'}).click();
  await expect(roles.screen.getByText(secondQuestion, {exact: true})).toBeVisible();
});

test('[CE0025] unlocking one team preserves deductions and the other lockout', async ({roles}) => {
  await start(roles);
  await bothOut(roles);
  await unlockRed(roles.master);
  await locked(roles, blue);
  await expectScores([roles.master, roles.screen], -1, -1);
  await buzzer(roles.board, 2).click();
  await buzz(roles, 1);
});

test('[CE0026] unlocking everyone reopens play on the same question', async ({roles}) => {
  await start(roles);
  await bothOut(roles);
  await unlockAll(roles.master);
  await locked(roles);
  await expectScores([roles.master, roles.screen], -1, -1);
  await expect(roles.screen.getByText(firstQuestion, {exact: true})).toBeVisible();
  await wrong(roles, 2);
  await buzz(roles, 1);
});

test('[CE0027] navigating forward and back clears each question’s lockouts', async ({roles}) => {
  await start(roles);
  for (const [action, title] of [['Nächste Frage', secondQuestion], ['Vorherige Frage', firstQuestion]]) {
    await wrong(roles, 1);
    await locked(roles, red);
    await roles.master.getByRole('button', {name: action}).click();
    await expect(roles.screen.getByText(title, {exact: true})).toBeVisible();
    await locked(roles);
  }
  await buzz(roles, 1);
});

test('[CE0028] a correct partial answer keeps earlier lockouts and lets its team retry', async ({roles}) => {
  await start(roles, 'multi');
  await roles.master.getByRole('button', {name: 'Nächste Frage'}).click();
  await expect(roles.screen.getByText('Welche dieser Tiere sind Großkatzen?', {exact: true})).toBeVisible();
  await wrong(roles, 1);
  await locked(roles, red);
  const dialog = await buzz(roles, 2);
  await dialog.getByRole('button', {name: /Tiger/}).click();
  await dialog.getByRole('button', {name: /^Richtig/}).click();
  await expectScores([roles.master, roles.screen], -1, 2);
  await locked(roles, red);
  await buzzer(roles.board, 1).click();
  await buzz(roles, 2);
});

for (const all of [false, true]) {
  test(`[CE0029] reload and resume preserve lockouts (all = ${all})`, async ({roles}) => {
    const {master, screen} = roles;
    const name = await start(roles);
    await wrong(roles, 1);
    await locked(roles, red);
    if (all) { await wrong(roles, 2); }
    const names = all ? [red, blue] : [red];
    await locked(roles, ...names);
    await master.reload();
    await locked(roles, ...names);
    await screen.reload();
    await locked(roles, ...names);
    await master.getByTitle('Mehr', {exact: true}).click();
    await master.getByRole('menuitem', {name: /Spiel pausieren/}).click();
    await master.getByRole('button', {name: 'Pausieren', exact: true}).click();
    await master.getByRole('link', {name: /^Spiel fortsetzen/}).click();
    await master.locator('mat-list-item').filter({hasText: name}).getByRole('button', {name: /Fortsetzen/}).click();
    await master.getByRole('button', {name: /Spiel fortsetzen/}).click();
    await locked(roles, ...names);
    await expectScores([master, screen], -1, all ? -1 : 0);
    if (all) {
      await expect(master.locator('button.buzzer-lock')).toBeDisabled();
      await unlockRed(master);
      await buzz(roles, 1);
    } else {
      await buzzer(roles.board, 1).click();
      await buzz(roles, 2);
    }
  });

  test(`[CE0030] unlocking during deferred grading preserves the current buzz (all = ${all})`, async ({roles}) => {
    const {master, board, screen} = roles;
    await start(roles);
    await wrong(roles, 1);
    await locked(roles, red);
    const dialog = await buzz(roles, 2);
    await dialog.getByRole('button', {name: 'Später bewerten'}).click();
    await (all ? unlockAll(master) : unlockRed(master));
    await locked(roles);
    await buzzer(board, 1).click();
    await expect(teamCard(screen, blue).locator('.team-card')).toHaveClass(/\bmarked\b/);
    await master.locator('app-buzzer-lock .grade').click();
    await expect(dialog.getByRole('heading')).toHaveText(`${blue} hat gebuzzert`);
    await dialog.getByRole('button', {name: /^Falsch/}).click();
    await locked(roles, blue);
    await expectScores([master, screen], -1, -1);
    await buzz(roles, 1);
  });
}
