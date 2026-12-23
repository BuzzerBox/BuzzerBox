import {expect, type Page} from '@playwright/test';
import {blue, buzzer, expectScores, secondQuestion, teamCard, test} from './quiz';
import {classic, edit, pause, question, resume, rounds, save, start, upload} from './round-fixtures';

async function advance(master: Page, accept = true) {
  master.once('dialog', dialog => accept ? dialog.accept() : dialog.dismiss());
  await master.getByRole('button', {name: /Nächste Runde/}).click();
}

test('[CE0031] a confirmed round change keeps scores and releases buzzers only on start', async ({roles}) => {
  const {master, screen, board} = roles;
  const name = await upload(roles, [classic()]);
  await edit(master, name);
  await master.getByRole('button', {name: '+ Klassisch'}).click();
  await master.getByLabel('Rundenname').fill('Runde B');
  await master.getByRole('button', {name: /Frage hinzufügen/}).click();
  await master.locator('textarea[formcontrolname=text]').fill(secondQuestion);
  await master.locator('mat-slide-toggle[formcontrolname=answersVisible] button').click();
  await save(master);
  await start(roles, name);
  const dialog = master.getByRole('dialog');
  await buzzer(board, 2).click();
  await dialog.getByRole('button', {name: /^Falsch/}).click();
  await expect(teamCard(screen, blue).locator('.lockout')).toBeVisible();
  await buzzer(board, 1).click();
  await dialog.getByRole('button', {name: /^Richtig/}).click();
  await expectScores([master, screen], 1, -1);
  await advance(master, false);
  await expect(teamCard(screen, blue).locator('.lockout')).toBeVisible();
  await advance(master);
  for (const page of [master, screen]) {
    await expect(page.locator('.round-break')).toContainText('Runde B');
    await expect(page.locator('.team-card.marked')).toHaveCount(0);
    await expect(page.getByText(secondQuestion, {exact: true})).toHaveCount(0);
  }
  await buzzer(board, 1).click();
  await expectScores([master, screen], 1, -1);
  await master.getByRole('button', {name: 'Runde starten'}).click();
  await expect(screen.getByText(secondQuestion, {exact: true})).toBeVisible();
  await expect(master.locator('button.nav-button').first()).toBeDisabled();
  await buzzer(board, 2).click();
  await expect(dialog.getByRole('heading')).toHaveText(blue + ' hat gebuzzert');
  await dialog.getByRole('button', {name: /^Richtig/}).click();
  await expectScores([master, screen], 1, 0);
  await master.getByRole('button', {name: 'Spiel beenden', exact: true}).click();
  await dialog.getByRole('button', {name: 'Ja, ich will'}).click();
  await expect(screen.locator('.podium-place.place-1 .podium-points')).toHaveText('1');
});

test('[CE0032] intermission survives reload and a saved resume without revealing the next question', async ({roles}) => {
  const {master, screen} = roles;
  const name = await upload(roles, rounds());
  await start(roles, name);
  await advance(master);
  await expect(screen.locator('.round-break')).toContainText('Runde B');
  await screen.reload();
  await expect(screen.locator('.round-break')).toContainText('Runde B');
  await master.reload();
  await expect(master.locator('.round-break')).toContainText('Runde B');
  await pause(master);
  await resume(master, name);
  await expect(screen.locator('.round-break')).toContainText('Runde B');
  await master.getByRole('button', {name: 'Runde starten'}).click();
  await expect(screen.getByText(secondQuestion, {exact: true})).toBeVisible();
});

test('[CE0033] an unfinished reserve is reported but excluded from play and media checks', async ({roles}) => {
  const {master, screen} = roles;
  const round = classic();
  round.questions.push(question('q2', secondQuestion));
  const name = await upload(roles, [{...round, unassignedQuestions: [
    {...question('unassigned', ''), mediaDetails: {fileSrc: 'absent.png'}}]}]);
  await start(roles, name, true);
  await master.getByRole('button', {name: 'Nächste Frage'}).click();
  await expect(screen.getByText(secondQuestion, {exact: true})).toBeVisible();
  await expect(master.getByRole('button', {name: 'Spiel beenden', exact: true})).toBeVisible();
  await pause(master);
  await master.getByRole('link', {name: /^Spiele verwalten/}).click();
  await edit(master, name);
  await master.getByRole('button', {name: /Nicht zugeordnet \(1\)/}).click();
  await expect(master.locator('textarea[formcontrolname=text]')).toHaveValue('');
});
