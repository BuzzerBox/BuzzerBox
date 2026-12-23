import {readFile} from 'node:fs/promises';
import {expect, type Page} from '@playwright/test';
import {firstQuestion, test, uploadQuiz} from './quiz';
import {board, classic, edit, panel, pause, question, resume, save, start, upload, versions} from './round-fixtures';

const pool = (master: Page, name: string) => master.locator('button.pool').filter({hasText: name});
const reserve = (master: Page) => master.getByRole('button', {name: /Nicht zugeordnet \(/});

async function addQuestion(master: Page, text: string, answer = '') {
  await master.getByRole('button', {name: /Frage hinzufügen/}).last().click();
  const active = master.locator('#questionForm mat-expansion-panel.mat-expanded');
  await active.locator('textarea[formcontrolname=text]').fill(text);
  await active.getByRole('switch').click();
  await active.locator('textarea[formcontrolname=solution]').fill(answer);
}

async function download(master: Page, name: string, archive = false) {
  const item = panel(master, name);
  await item.locator('mat-expansion-panel-header').click();
  const [file] = await Promise.all([master.waitForEvent('download'),
    item.getByRole('button', {name: archive ? /Herunterladen$/ : /Ohne Medien herunterladen/}).click()]);
  const output = test.info().outputPath(archive ? 'rounds.buzzerbox.tar.gz' : 'rounds.json');
  await file.saveAs(output);
  return output;
}

test('[CE0034] a configurable board saves incomplete pools and points to the missing solution', async ({roles}) => {
  test.setTimeout(100_000);
  const {master} = roles;
  const name = await upload(roles, [classic()]);
  await edit(master, name);
  await master.getByRole('button', {name: '+ Jeopardy'}).click();
  await expect(master.locator('button.pool')).toHaveCount(25);
  await master.getByLabel('Kategorie 1', {exact: true}).fill('Geschichte');
  await master.getByLabel('Kategorie 2', {exact: true}).fill('Technik');
  await master.getByLabel('Wertstufe 5', {exact: true}).fill('600');
  await pool(master, 'Geschichte · 300').click();
  for (let i = 1; i <= 5; i++) { await addQuestion(master, 'History ' + i, 'Solution ' + i); }
  await pool(master, 'Technik · 200').click();
  for (let i = 1; i <= 6; i++) { await addQuestion(master, 'Tech ' + i, i === 6 ? '' : 'Solution ' + i); }
  await master.locator('textarea[formcontrolname=notes]').last().fill('Private note');
  await save(master);
  await edit(master, name);
  await master.locator('.round-tab').last().click();
  await expect(pool(master, 'Geschichte · 300').locator('strong')).toHaveText('5');
  await expect(pool(master, 'Technik · 200')).toContainText('Offen: 1');
  await expect(master.getByLabel('Wertstufe 5', {exact: true})).toHaveValue('600');
  await master.getByRole('button', {name: 'Weiter', exact: true}).click();
  await master.getByRole('button', {name: /Technik.*200.*Lösung fehlt/}).click();
  await expect(master.locator('textarea[formcontrolname=notes]').last()).toHaveValue('Private note');
  await master.locator('textarea[formcontrolname=solution]').last().fill('Solution 6');
  await expect(pool(master, 'Technik · 200')).not.toContainText('Offen');
  await expect(pool(master, 'Technik · 200').locator('strong')).toHaveText('6');
});

test('[CE0035] pool copies are independent and removing a category rescues its questions', async ({roles}) => {
  const {master} = roles;
  const grid = board();
  grid.tiles.find(t => t.id === 'history200').questions = [];
  const name = await upload(roles, [grid]);
  await edit(master, name);
  const history = pool(master, 'Geschichte · 300');
  const tech = pool(master, 'Technik · 200');
  await history.click();
  const select = async (action: string) => {
    await master.getByRole('checkbox', {name: 'Frage auswählen'}).first().check();
    await master.locator('.rounds select').selectOption({label: 'Wissen · Technik · 200'});
    await master.getByRole('button', {name: action, exact: true}).click();
  };
  await select('Kopieren');
  await expect(history.locator('strong')).toHaveText('5');
  await expect(tech.locator('strong')).toHaveText('7');
  await master.locator('textarea[formcontrolname=text]').first().fill('Edited');
  await select('Verschieben');
  await expect(history.locator('strong')).toHaveText('4');
  await expect(tech.locator('strong')).toHaveText('8');
  await tech.click();
  await expect(master.locator('textarea[formcontrolname=text]').nth(6)).toHaveValue('history300-0');
  await expect(master.locator('textarea[formcontrolname=text]').last()).toHaveValue('Edited');
  master.once('dialog', d => d.accept());
  await master.getByRole('button', {name: 'Kategorie entfernen'}).first().click();
  await save(master);
  await edit(master, name);
  await expect(reserve(master)).toContainText('(4)');
  await expect(tech.locator('strong')).toHaveText('8');
});

test('[CE0036] changing a populated mode preserves each question once until assigned', async ({roles}) => {
  const {master} = roles;
  const name = await upload(roles, [classic()]);
  await edit(master, name);
  const change = master.getByRole('button', {name: 'Modus wechseln'});
  master.once('dialog', d => d.dismiss());
  await change.click();
  await expect(master.locator('textarea[formcontrolname=text]')).toHaveValue(firstQuestion);
  for (let i = 0; i < 2; i++) {
    master.once('dialog', d => d.accept());
    await change.click();
    await expect(reserve(master)).toContainText('(1)');
  }
  await reserve(master).click();
  await master.getByRole('checkbox', {name: 'Frage auswählen'}).check();
  await master.locator('.rounds select').selectOption({label: 'Runde A'});
  await master.getByRole('button', {name: 'Verschieben', exact: true}).click();
  await expect(reserve(master)).toContainText('(0)');
  await save(master);
  await expect((await versions(master, name)).locator('.split-button button').first()).toBeEnabled();
});

test('[CE0037] an unplayed classic version remains selectable after two draft edits', async ({roles}) => {
  const {master} = roles;
  const name = await upload(roles, [classic()]);
  await edit(master, name);
  await master.getByRole('button', {name: '+ Jeopardy'}).click();
  await save(master);
  for (const title of ['Board A', 'Board B']) {
    await edit(master, name);
    await master.locator('.round-tab').last().click();
    await master.getByLabel('Rundenname').fill(title);
    await save(master);
  }
  const game = await versions(master, name);
  await expect(game.locator('.split-main')).toBeDisabled();
  await game.locator('.split-toggle').click();
  await expect(master.getByRole('menuitem')).toHaveCount(2);
  await expect(master.getByRole('menuitem', {name: /Version 2/})).toBeDisabled();
  await master.getByRole('menuitem', {name: /Version 1/}).click();
  await expect(master.locator('.team-row').first()).toBeVisible();
});

test('[CE0038] a saved classic game resumes after adding a Jeopardy draft', async ({roles}) => {
  const {master, screen} = roles;
  const name = await upload(roles, [classic()]);
  await start(roles, name);
  await pause(master);
  await master.getByRole('link', {name: /^Spiele verwalten/}).click();
  await edit(master, name);
  await master.getByRole('button', {name: '+ Jeopardy'}).click();
  await save(master);
  await master.locator('a.home-link').click();
  await resume(master, name);
  await expect(screen.getByText(firstQuestion, {exact: true})).toBeVisible();
});

test('[CE0039] archives retain pools and JSON reports missing reserve media', async ({roles}) => {
  const {master} = roles;
  const grid = {...board(), unassignedQuestions: [
    {...question('photo'), mediaDetails: {fileSrc: 'photo.png'}},
    {...question('show'), mediaDetails: {fileSrc: 'slides', slides: ['slides/1.jpg']}}]};
  const name = await upload(roles, [grid]);
  const archive = await download(master, name, true);
  await uploadQuiz(master, 'Archive ' + name, archive);
  const file = await download(master, 'Archive ' + name);
  const bundle = JSON.parse(await readFile(file, 'utf8'));
  expect(bundle.game.rounds).toEqual([grid]);
  await uploadQuiz(master, 'JSON ' + name, file);
  await expect(master.locator('.import .warning')).toContainText('photo.png');
  await expect(master.locator('.import .warning')).toContainText('slides/1.jpg');
  await expect((await versions(master, 'JSON ' + name)).locator('.split-button button')).toBeDisabled();
});
