import {expect, type Page} from '@playwright/test';
import {blue, buzzer, expectScores, red, type Roles, secondQuestion, teamCard, test} from './quiz';
import {logo} from './theme-images';
import {board, classic, panel, pause, question, resume, start, upload, versions} from './round-fixtures';

const action = (page: Page, name: string) => page.getByRole('button', {name, exact: true});
const status = (page: Page) => page.locator('.tile-status');
const prompt = (page: Page) => page.locator('.question-text');
const picker = (page: Page) => page.locator('app-board select');

async function prepare(roles: Roles, grid: unknown) {
  const {master} = roles;
  const name = await upload(roles, [grid]);
  await prepareTeams(master, name);
  return name;
}

async function prepareTeams(master: Page, name: string) {
  await (await versions(master, name)).getByRole('button', {name: /Beginnen/}).click();
  for (const [i, team] of [red, blue].entries()) {
    const row = master.locator('.team-row').nth(i);
    await row.getByRole('checkbox').check();
    await row.getByRole('textbox').fill(team);
  }
}

async function begin({master, screen}: Roles, name: string) {
  await master.getByRole('button', {name: /Spiel starten/}).click();
  await expect(screen.locator('.welcome-title')).toHaveText(name);
  await master.getByRole('button', {name: /Spiel starten/}).click();
  await choose(master, screen, red);
}

async function choose(master: Page, screen: Page, team: string) {
  await picker(master).selectOption({label: team});
  await expect(screen.locator('app-board header')).toContainText(team);
}

async function open({master, screen}: Roles, label = 'Geschichte 300') {
  await action(master, label).click();
  await action(master, 'Frage öffnen').click();
  await expect(status(screen)).toContainText('Buzzer gesperrt');
}

async function release({master, screen}: Roles) {
  await action(master, 'Buzzer freigeben').click();
  await expect(status(screen)).toContainText('Buzzer frei');
}

async function buzz({master, board}: Roles, number: 1 | 2) {
  await buzzer(board, number).click();
  const dialog = master.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toHaveText((number === 1 ? red : blue) + ' hat gebuzzert');
  return dialog;
}

async function grade(master: Page, correct: boolean) {
  const dialog = master.getByRole('dialog');
  await dialog.getByRole('button', {name: correct ? /^Richtig/ : /^Falsch/}).click();
  await expect(dialog).toBeHidden();
}

async function back({master, screen}: Roles) {
  await action(master, 'Zurück zum Board').click();
  await expect(screen.locator('app-board')).toBeVisible();
}

test('[CE0040] the master confirms a tile and only eligible buzzes score its full value', async ({roles}) => {
  const {master, screen} = roles;
  const name = await prepare(roles, board());
  await expect(master.locator('.summary')).toContainText('4 Fragen');
  await expect(master.getByText('Fragen in den Pools · 13')).toBeVisible();
  await begin(roles, name);
  await expect(screen.locator('.tile')).toHaveCount(4);
  await action(master, 'Technik 200').click();
  await expect(action(master, 'Technik 200')).toHaveAttribute('aria-pressed', 'true');
  await expect(screen.locator('app-board')).toBeVisible();
  await open(roles);
  await expect(prompt(screen)).toHaveText(/^history300-[0-4]$/);
  await buzzer(roles.board, 1).click();
  await release(roles);
  const dialog = await buzz(roles, 1);
  await expect(dialog.locator('.wrong')).toContainText('300');
  await grade(master, false);
  await expectScores([master, screen], -300, 0);
  await expect(teamCard(screen, red).locator('.lockout')).toBeVisible();
  await buzzer(roles.board, 1).click();
  await buzz(roles, 2);
  await grade(master, true);
  await expectScores([master, screen], -300, 300);
  await expect(status(screen)).toContainText(blue);
  await expect(screen.getByText(/Result history/)).toHaveCount(0);
  await back(roles);
  await expect(action(master, 'Geschichte 300')).toHaveCount(0);
  await expect(screen.locator('app-board header')).toContainText(blue);
  await expect(screen.locator('.spent')).toHaveCount(1);
  await choose(master, screen, red);
  await open(roles, 'Technik 200');
  await expect(prompt(screen)).toHaveText(/^tech200-[0-5]$/);
  await release(roles);
  await buzz(roles, 1);
});

test('[CE0041] a saved tile preserves the draw, exclusions, pending grade and optional solution', async ({roles}) => {
  const {master, screen} = roles;
  const name = await prepare(roles, board());
  await begin(roles, name);
  await open(roles);
  const text = await prompt(screen).innerText();
  await release(roles);
  await master.reload();
  await expect(action(master, 'Buzzer freigeben')).toBeVisible();
  await expect(prompt(screen)).toHaveText(text);
  await release(roles);
  await buzz(roles, 1);
  await grade(master, false);
  await expect(teamCard(screen, red).locator('.lockout')).toBeVisible();
  await pause(master);
  await resume(master, name);
  await expect(prompt(screen)).toHaveText(text);
  await expect(teamCard(master, red).locator('.lockout')).toBeVisible();
  await release(roles);
  await buzz(roles, 2);
  await master.reload();
  await expect(master.getByRole('dialog').getByRole('heading')).toContainText(blue);
  await grade(master, true);
  await expectScores([screen, master], -300, 300);
  await action(master, 'Lösung zeigen').click();
  await expect(screen.locator('.tile-solution')).toContainText('Result ' + text);
  await screen.reload();
  await expect(screen.locator('.tile-solution')).toContainText('Result ' + text);
  await pause(master);
  await resume(master, name);
  await expect(screen.locator('.tile-solution')).toContainText('Result ' + text);
  await back(roles);
  await expect(screen.locator('app-board header')).toContainText(blue);
  await expectScores([screen, master], -300, 300);
});

test('[CE0042] the host can unlock teams or close an unsolved tile without changing the picker', async ({roles}) => {
  const {master, screen} = roles;
  await begin(roles, await prepare(roles, board()));
  await open(roles);
  await release(roles);
  for (const number of [1, 2] as const) {
    await buzz(roles, number);
    await grade(master, false);
  }
  await expect(screen.locator('.lockout')).toHaveCount(2);
  await expect(status(screen)).toContainText('gesperrt');
  await teamCard(master, red).getByRole('button', {name: 'Entsperren', exact: true}).click();
  await expect(status(screen)).toContainText('Buzzer frei');
  await expect(teamCard(screen, blue).locator('.lockout')).toHaveCount(1);
  await action(master, 'Alle entsperren').click();
  await expect(screen.locator('.lockout')).toHaveCount(0);
  await action(master, 'Ohne Gewinner schließen').click();
  await expect(status(screen)).toContainText('Ohne Gewinner');
  await back(roles);
  await expect(screen.locator('app-board header')).toContainText(red);
  await expectScores([master, screen], -300, -300);
});

test('[CE0043] disabling the tile limit allows retries and one oral grade covers every correct option', async ({roles}) => {
  const {master, screen} = roles;
  const grid = board();
  Object.assign(grid.tiles[0].questions[0], {show: true, answers: [
    {text: 'A', isCorrect: true}, {text: 'B', isCorrect: false}, {text: 'C', isCorrect: true}]});
  const name = await prepare(roles, grid);
  await master.getByRole('checkbox', {name: /Nur ein Versuch/}).uncheck();
  await begin(roles, name);
  await open(roles, 'Geschichte 200');
  await release(roles);
  await buzz(roles, 1);
  await grade(master, false);
  await expectScores([screen], -200, 0);
  const dialog = await buzz(roles, 1);
  await expect(dialog.locator('.answer-option, .double')).toHaveCount(0);
  await grade(master, true);
  await expectScores([master, screen], 0, 0);
  await expect(screen.locator('.answer-cell .correct')).toHaveCount(0);
  await action(master, 'Lösung zeigen').click();
  await expect(screen.locator('.tile-solution')).toContainText('A · C');
  await expect(screen.locator('.answer-cell .correct')).toHaveCount(2);
});

async function next(master: Page) {
  master.once('dialog', dialog => dialog.accept());
  await master.getByRole('button', {name: /Nächste Runde/}).click();
  await action(master, 'Runde starten').click();
}

test('[CE0044] a board between classic rounds keeps the scores and restores classic scoring', async ({roles}) => {
  const {master, screen} = roles;
  const grid = board();
  grid.categories.length = grid.levels.length = grid.tiles.length = 1;
  const name = await upload(roles, [classic(), grid, classic('B', secondQuestion)]);
  await start(roles, name);
  await next(master);
  await choose(master, screen, blue);
  await open(roles, 'Geschichte 200');
  await release(roles);
  await buzz(roles, 1);
  await grade(master, true);
  await back(roles);
  await next(master);
  await expect(prompt(screen)).toHaveText(secondQuestion);
  await buzz(roles, 2);
  await grade(master, false);
  await expectScores([master, screen], 200, -1);
});

test('[CE0045] a large grid pages across categories and values on both displays', async ({roles}) => {
  const {master, screen} = roles;
  const categories = Array.from({length: 7}, (_, i) => ({id: 'c' + i, name: 'Kategorie ' + i}));
  const levels = Array.from({length: 6}, (_, i) => ({id: 'l' + i, value: 100 * (i + 1)}));
  const tiles = categories.flatMap(c => levels.map(l => ({
    id: 't' + c.id + l.id, categoryId: c.id, levelId: l.id, questions: [question('q' + c.id + l.id)]})));
  await begin(roles, await prepare(roles, {...board(), categories, levels, tiles}));
  await expect(screen.locator('.tile')).toHaveCount(30);
  for (const [view, page] of Object.entries({master, screen})) {
    const grid = page.locator('app-board .grid');
    await expect(grid).toBeVisible();
    await expect.poll(() => grid.evaluate(node => node.scrollWidth <= node.clientWidth && node.scrollHeight <= node.clientHeight)).toBe(true);
    await test.info().attach(view + '-board', {body: await page.screenshot(), contentType: 'image/png'});
  }
  for (let i = 2; i <= 4; i++) {
    await action(master, 'Nächste Seite').click();
    await expect(screen.locator('app-board nav')).toContainText(i + ' / 4');
  }
  await screen.reload();
  await expect(screen.locator('.tile')).toHaveText('600');
  await open(roles, 'Kategorie 6 600');
  await expect(prompt(screen)).toHaveText('qc6l5');
});

test('[CE0046] the last tile allows manual corrections and ends on the corrected podium', async ({roles}) => {
  const {master, screen} = roles;
  const grid = board();
  grid.categories.length = grid.levels.length = grid.tiles.length = 1;
  await begin(roles, await prepare(roles, grid));
  await open(roles, 'Geschichte 200');
  await release(roles);
  await buzz(roles, 1);
  await grade(master, true);
  await teamCard(master, red).locator('.remove-tile').click();
  await teamCard(master, blue).locator('.points-button.question').click();
  await expectScores([master, screen], 0, 200);
  await back(roles);
  await expect(screen.locator('.spent')).toHaveCount(1);
  await action(master, 'Spiel beenden').click();
  await master.getByRole('dialog').getByRole('button', {name: 'Ja, ich will'}).click();
  await expect(screen.locator('.podium-place.place-1 .podium-points')).toHaveText('200');
});

test('[CE0047] missing media warnings identify every affected pool before starting', async ({roles}) => {
  const {master, screen} = roles;
  const grid = board();
  const pool = grid.tiles.find(t => t.id === 'history300');
  for (const q of pool.questions) { Object.assign(q, {mediaDetails: {fileSrc: q.id + '.png'}}); }
  const name = await prepare(roles, grid);
  await expect(master.getByText(/Wissen · Geschichte · 300/)).toHaveCount(5);
  await master.getByRole('button', {name: /Spiel starten/}).click();
  await expect(master.getByRole('dialog')).toContainText('5 Mediendateien');
  await action(master, 'Trotzdem beginnen').click();
  await expect(screen.locator('.welcome-title')).toHaveText(name);
  await action(master, 'Spiel starten').click();
  await expect(screen.locator('.tile')).toHaveCount(4);
});

test('[CE0048] a themed board serves the drawn image and follows the master visibility control', async ({roles}) => {
  const {master, screen} = roles;
  const grid = board();
  Object.assign(grid.tiles[0].questions[0], {mediaDetails: {fileSrc: logo.name}});
  const name = await upload(roles, [grid]);
  const item = panel(master, name);
  await item.locator('mat-expansion-panel-header').click();
  await item.locator('app-media-browser input[type=file]').setInputFiles(logo);
  await expect(item.locator('.uploads mat-icon').first()).toHaveText('check_circle');
  await prepareTeams(master, name);
  await action(master, 'Eigenes Theme erstellen').click();
  const editor = master.locator('app-theme-editor');
  await editor.getByLabel('Name der Vorlage').fill(name);
  await editor.locator('input[type=file][aria-label="Logo"]').setInputFiles(logo);
  await editor.getByLabel('Ecklogo im Spiel').selectOption('column');
  await editor.getByRole('button', {name: 'Speichern und auswählen'}).click();
  await expect(editor).toHaveCount(0);
  await begin(roles, name);
  await expect(screen.locator('.corner-logo')).toHaveJSProperty('naturalWidth', 400);
  await open(roles, 'Geschichte 200');
  const media = screen.locator('app-media-question img');
  await expect(media).toHaveJSProperty('naturalWidth', 400);
  await master.locator('.screen-visibility').filter({hasText: 'Bild'}).click();
  await expect(media).toHaveCount(0);
  await expect(status(screen)).toContainText('gesperrt');
});
