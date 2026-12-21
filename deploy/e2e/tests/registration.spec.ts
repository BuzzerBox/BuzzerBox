import {expect, type Page, type WebSocketRoute} from '@playwright/test';
import {beginQuiz, buzzer, openPreparation, prepareQuiz, red, teamCard, test} from './quiz';

const row = (page: Page, n: number) => page.locator('.team-row').filter({
  has: page.getByRole('checkbox', {name: new RegExp('Buzzer ' + n + '$')})
});
const name = (page: Page, n: number) => row(page, n).getByRole('textbox');
const start = (page: Page) => page.getByRole('button', {name: /Spiel starten/});

test('[CE0017] teams join in press order and the first quiz buzz wins', async ({roles, extraDevice}) => {
  const {master, board, screen} = roles;
  const quiz = await openPreparation(roles);
  await expect(master.locator('.team-row input:checked')).toHaveCount(0);
  await expect(start(master)).toBeDisabled();
  await buzzer(board, 6).click();
  await expect(name(master, 6)).toBeFocused();
  await buzzer(board, 3).click();
  await expect(name(master, 3)).toBeEnabled();
  await expect(name(master, 6)).toBeFocused();
  await name(master, 6).fill('Sechs');
  await name(master, 6).press('Enter');
  await expect(name(master, 6)).not.toBeFocused();
  await name(master, 3).fill('Drei');
  await row(master, 3).getByRole('checkbox').uncheck();
  await expect(row(master, 3)).not.toHaveClass(/buzzed/);
  await buzzer(board, 3).click();
  await expect(row(master, 3)).toHaveClass(/buzzed/);
  await expect(name(master, 3)).toBeDisabled();
  await row(master, 3).getByRole('checkbox').check();
  await expect(screen.getByText('Drei', {exact: true})).toBeVisible();
  await extraDevice.goto('/screen');
  await expect(extraDevice.getByText('Sechs', {exact: true})).toBeVisible();
  await start(master).click();
  await expect(screen.locator('.welcome-title')).toHaveText(quiz);
  await beginQuiz(roles);
  await buzzer(board, 3).click();
  const dialog = master.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toHaveText('Drei hat gebuzzert');
  await buzzer(board, 6).click();
  await expect(dialog.getByRole('heading')).toHaveText('Drei hat gebuzzert');
  await dialog.getByRole('button', {name: /Canberra/}).click();
  await dialog.getByRole('button', {name: /^Richtig/}).click();
  await expect(teamCard(screen, 'Drei').locator('.points-value')).toHaveText('1');
});

test('[CE0018] a new team joins a saved game with zero points', async ({roles}) => {
  const {master, board, screen} = roles;
  await prepareQuiz(roles);
  const quiz = await screen.locator('.welcome-title').innerText();
  await beginQuiz(roles);
  await buzzer(board, 1).click();
  const dialog = master.getByRole('dialog');
  await dialog.getByRole('button', {name: /Canberra/}).click();
  await dialog.getByRole('button', {name: /^Richtig/}).click();
  await expect(teamCard(screen, red).locator('.points-value')).toHaveText('1');
  await master.getByTitle('Mehr', {exact: true}).click();
  await master.getByRole('menuitem', {name: /Spiel pausieren/}).click();
  await master.getByRole('button', {name: 'Pausieren', exact: true}).click();
  await master.getByRole('link', {name: /^Spiel fortsetzen/}).click();
  await master.locator('mat-list-item').filter({hasText: quiz}).getByRole('button', {name: /Fortsetzen/}).click();
  await expect(name(master, 1)).toHaveValue(red);
  await buzzer(board, 3).click();
  await name(master, 3).fill('Neu');
  await master.getByRole('button', {name: /Spiel fortsetzen/}).click();
  await expect(teamCard(screen, red).locator('.points-value')).toHaveText('1');
  await expect(teamCard(screen, 'Neu').locator('.points-value')).toHaveText('0');
});

test('[CE0019] registration survives editing a theme and reconnecting the master', async ({roles}) => {
  const {master, board, screen} = roles;
  let blocked = false;
  let pair: WebSocketRoute[] = [];
  await master.routeWebSocket('**/ws', async ws => {
    if (blocked) { await ws.close(); return; }
    pair = [ws, ws.connectToServer()];
  });
  await openPreparation(roles);
  await master.getByRole('button', {name: 'Eigenes Theme erstellen'}).click();
  const editor = master.locator('app-theme-editor');
  const title = editor.getByLabel('Veranstaltungstitel');
  await title.fill('Privater Entwurf');
  await buzzer(board, 1).click();
  await expect(screen.getByText('Team 1', {exact: true})).toBeVisible();
  await expect(title).toBeFocused();
  await expect(screen.getByText('Privater Entwurf')).toHaveCount(0);
  await editor.getByRole('button', {name: 'Abbrechen'}).click();
  await expect(editor).toHaveCount(0);
  await expect(name(master, 1)).toBeEnabled();
  blocked = true;
  await Promise.all(pair.map(socket => socket.close()));
  await expect(screen.getByText('Team 1', {exact: true})).toBeHidden();
  blocked = false;
  await expect(screen.getByText('Team 1', {exact: true})).toBeVisible();
  const stateName = master.locator('.state-name input');
  await stateName.fill('Bonn');
  await buzzer(board, 2).click();
  await expect(name(master, 2)).toBeEnabled();
  await expect(stateName).toBeFocused();
  await expect(stateName).toHaveValue('Bonn');
  await expect(name(master, 1)).toBeEnabled();
});

test('[CE0020] cancelling the media warning reopens registration without replaying presses', async ({roles}) => {
  const {master, board} = roles;
  await openPreparation(roles, true);
  await expect(master.locator('.missing-media')).toContainText('missing.png');
  await buzzer(board, 1).click();
  await buzzer(board, 2).click();
  await start(master).click();
  const dialog = master.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await buzzer(board, 3).click();
  await dialog.getByRole('button', {name: 'Abbrechen'}).click();
  await expect(start(master)).toBeEnabled();
  await buzzer(board, 4).click();
  await expect(name(master, 4)).toBeEnabled();
  await expect(name(master, 3)).toBeDisabled();
  await buzzer(board, 3).click();
  await expect(name(master, 3)).toBeEnabled();
});
