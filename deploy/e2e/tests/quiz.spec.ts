import {expect} from '@playwright/test';
import {beginQuiz, blue, buzzer, expectScores, prepareQuiz, red, secondQuestion, teamCard, test} from './quiz';

test('[CE0001] master, screen and virtual buzzers play a complete quiz', async ({roles}) => {
  const {master, screen, board} = roles;
  const views = [master, screen];
  const dialog = master.getByRole('dialog');
  await prepareQuiz(roles);

  await test.step('The first buzz locks out the second team', async () => {
    await beginQuiz(roles);
    await buzzer(board, 1).click();
    await expect(dialog.getByRole('heading')).toHaveText(`${red} hat gebuzzert`);
    await expect(teamCard(screen, red).locator('.team-card')).toHaveClass(/\bmarked\b/);
    await buzzer(board, 2).click();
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
    await buzzer(board, 1).click();
    await expect(dialog.getByRole('heading')).toHaveText(`${red} hat gebuzzert`);
    await dialog.getByRole('button', {name: /Tiger/}).click();
    await dialog.getByRole('button', {name: /^Falsch/}).click();
    await expect(dialog).toBeHidden();
    await expect(master.getByRole('button', {name: /Buzzer frei$/})).toBeVisible();
    await expect(teamCard(screen, red).locator('.team-card')).not.toHaveClass(/\bmarked\b/);
    await expectScores(views, 1, 0);

    await buzzer(board, 2).click();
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
