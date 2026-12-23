import {expect, type Page} from '@playwright/test';
import {blue, firstQuestion, red, secondQuestion, test, uploadQuiz, type Roles} from './quiz';

export const question = (id: string, text = id) => ({id, text, answers: [], show: false, solution: 'Result ' + id});
export const classic = (id = 'A', text = firstQuestion) => ({
  id, name: 'Runde ' + id, mode: 'classic', questions: [question('q' + id, text)], unassignedQuestions: []
});
export const board = () => ({
  id: 'grid', name: 'Wissen', mode: 'jeopardy',
  categories: [{id: 'history', name: 'Geschichte'}, {id: 'tech', name: 'Technik'}],
  levels: [{id: '200', value: 200}, {id: '300', value: 300}],
  tiles: ['history', 'tech'].flatMap(categoryId => ['200', '300'].map(levelId => {
    const id = categoryId + levelId;
    const count = id === 'history300' ? 5 : id === 'tech200' ? 6 : 1;
    return {categoryId, levelId, id, questions: Array.from({length: count}, (_, i) => question(id + '-' + i))};
  })),
  unassignedQuestions: []
});
export const rounds = () => [classic(), classic('B', secondQuestion)];

export const panel = (master: Page, name: string) => master.locator('mat-expansion-panel').filter({hasText: name}).first();

export async function upload(roles: Roles, list: unknown[]) {
  const {master, board, screen} = roles;
  const name = 'Rounds ' + test.info().testId.slice(-8) + '-' + Date.now();
  await Promise.all([master.goto('/master'), board.goto('/dev-board'), screen.goto('/screen')]);
  await master.getByRole('link', {name: /^Spiele verwalten/}).click();
  const game = {formatVersion: 5, kind: 'game', version: 1, savedAt: new Date().toISOString(), rounds: list,
    scoring: {doubleAnswer: 'none', wrongAnswer: 'one', lockAfterWrongAnswer: true}};
  await uploadQuiz(master, name, {name: 'rounds.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({formatVersion: 5, kind: 'bundle', gameName: name, game}))});
  return name;
}

export async function edit(master: Page, name: string) {
  const game = panel(master, name);
  await game.locator('mat-expansion-panel-header').click();
  await game.getByRole('button', {name: /Entwurf bearbeiten|Neue Version daraus/}).first().click();
  await expect(master.getByRole('tab', {name: /Runden/})).toHaveAttribute('aria-selected', 'true');
}

export async function save(master: Page) {
  await master.getByRole('button', {name: 'Weiter', exact: true}).click();
  await master.getByRole('button', {name: 'Spiel speichern'}).click();
  await master.getByRole('link', {name: 'Zur Spielverwaltung'}).click();
}

export async function versions(master: Page, name: string) {
  await master.locator('a.home-link').click();
  await master.getByRole('link', {name: /^Neues Spiel/}).click();
  return master.locator('mat-list-item').filter({hasText: name});
}

export async function start(roles: Roles, name: string, reserve = false) {
  const {master, screen} = roles;
  await (await versions(master, name)).getByRole('button', {name: /Beginnen/}).click();
  for (const [number, team] of [[1, red], [2, blue]] as const) {
    const row = master.locator('.team-row').filter({has: master.getByRole('checkbox', {name: new RegExp('Buzzer ' + number + '$')})});
    await row.getByRole('checkbox').check();
    await row.getByRole('textbox').fill(team);
  }
  if (reserve) { await expect(master.getByText(/Gespielte Fragen: 2.*Ablage bleiben 1/)).toBeVisible(); }
  await master.getByRole('button', {name: /Spiel starten/}).click();
  await expect(screen.locator('.welcome-title')).toHaveText(name);
  await master.getByRole('button', {name: /Spiel starten/}).click();
  await expect(screen.getByText(firstQuestion, {exact: true})).toBeVisible();
}

export async function pause(master: Page) {
  await master.getByTitle('Mehr', {exact: true}).click();
  await master.getByRole('menuitem', {name: /Spiel pausieren/}).click();
  await master.getByRole('button', {name: 'Pausieren', exact: true}).click();
}

export async function resume(master: Page, name: string) {
  await master.getByRole('link', {name: /^Spiel fortsetzen/}).click();
  await master.locator('mat-list-item').filter({hasText: name}).getByRole('button', {name: /Fortsetzen/}).click();
  await master.getByRole('button', {name: /Spiel fortsetzen/}).click();
}
