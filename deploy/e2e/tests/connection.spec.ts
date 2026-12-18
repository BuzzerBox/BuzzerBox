import {expect, type Page, type WebSocketRoute} from '@playwright/test';
import {beginQuiz, buzzer, expectScores, firstQuestion, prepareQuiz, red, type Roles, secondQuestion, takeOver, teamCard, test} from './quiz';

// Only this page's game socket is interrupted. HTTP, the other players and the real game server stay up.
async function controlSocket(page: Page) {
  let blocked = false;
  let pair: WebSocketRoute[] = [];
  await page.routeWebSocket('**/ws', async socket => {
    if (blocked) {
      await socket.close();
      return;
    }
    pair = [socket, socket.connectToServer()];
  });
  return {
    async disconnect() {
      expect(pair).toHaveLength(2);
      blocked = true;
      await Promise.all(pair.map(socket => socket.close()));
    },
    async reconnect() {
      // The app reloads to register again. Wait for the new document before checking the restored state.
      const reloaded = page.waitForEvent('load', {timeout: 10_000});
      blocked = false;
      await reloaded;
    }
  };
}

const notice = (page: Page) => page.locator('app-connection-notice [role=status]');
const waiting = 'Warte auf die Spielleitung';
const offline = 'Verbindung zur BuzzerBox verloren';

async function captureNotice(page: Page, name: string) {
  await expect(notice(page)).toBeVisible();
  await test.info().attach(name, {body: await page.screenshot(), contentType: 'image/png'});
}

async function play(roles: Roles, theme = 'Studio') {
  await prepareQuiz(roles, theme);
  await beginQuiz(roles);
}

async function rejoin(roles: Roles) {
  roles.master = await roles.master.context().newPage();
  await roles.master.goto('/master');
}

async function gradeFirstQuestion(master: Page) {
  const dialog = master.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toHaveText('Team Rot hat gebuzzert');
  await dialog.getByRole('button', {name: /Canberra/}).click();
  await dialog.getByRole('button', {name: /^Richtig/}).click();
  await expect(dialog).toBeHidden();
}

async function nextQuestion(master: Page, ...screens: Page[]) {
  await master.getByRole('button', {name: 'Nächste Frage'}).click();
  for (const screen of screens) {
    await expect(screen.getByText(secondQuestion, {exact: true})).toBeVisible();
    await expect(notice(screen)).toBeHidden();
  }
}

test('[CE0002] the same master returns to the current question and scores', async ({roles}) => {
  const {master, board, screen} = roles;
  await play(roles);
  await buzzer(board, 1).click();
  await gradeFirstQuestion(master);
  await expectScores([master, screen], 1, 0);
  await nextQuestion(master, screen);
  await master.close();
  await expect(notice(screen)).toContainText(waiting);
  await captureNotice(screen, 'Studio');
  await rejoin(roles);
  await expect(roles.master.getByText(secondQuestion, {exact: true})).toBeVisible();
  await expect(notice(screen)).toBeHidden();
  await expectScores([roles.master, screen], 1, 0);
  await buzzer(board, 2).click();
  await expect(roles.master.getByRole('dialog').getByRole('heading')).toHaveText('Team Blau hat gebuzzert');
});

test('[CE0003] a disconnected master cannot grade, then recovers the locked buzz and grades once', async ({roles}) => {
  const {master, board, screen} = roles;
  const connection = await controlSocket(master);
  await play(roles);
  await buzzer(board, 1).click();
  const grade = master.getByRole('dialog').getByRole('button', {name: /^Richtig/});
  await master.getByRole('dialog').getByRole('button', {name: /Canberra/}).click();
  await expect(grade).toBeEnabled();
  const point = await grade.boundingBox();
  await connection.disconnect();
  const blocker = master.locator('app-connection-notice dialog:modal');
  await expect(blocker).toBeAttached({timeout: 1500});
  await expect(notice(master)).toBeEmpty();
  await master.keyboard.press('Escape');
  await master.mouse.click(point!.x + point!.width / 2, point!.y + point!.height / 2);
  await expect(blocker).toBeAttached();
  await expect(master.locator('.grade-actions')).toBeVisible();
  await expect(notice(master)).toContainText(offline);
  await expect(notice(screen)).toContainText(waiting);
  await captureNotice(master, 'Master');
  await expectScores([screen], 0, 0);

  await connection.reconnect();
  await expect(master.locator('.buzzer-lock')).toHaveClass(/\blocked\b/);
  await expect(notice(master)).toBeHidden();
  await expect(notice(screen)).toBeHidden();
  await expect(teamCard(screen, red).locator('.team-card')).toHaveClass(/\bmarked\b/);
  await expectScores([master, screen], 0, 0);
  await gradeFirstQuestion(master);
  await expectScores([master, screen], 1, 0);
});

test('[CE0004] only the disconnected screen falls behind and catches up automatically', async ({roles, extraDevice}) => {
  const {master, screen} = roles;
  const connection = await controlSocket(screen);
  await play(roles, 'Klassisch');
  await extraDevice.goto('/screen');
  await expect(extraDevice.getByText(firstQuestion, {exact: true})).toBeVisible();
  await connection.disconnect();
  await expect(notice(screen)).toContainText(offline);
  await captureNotice(screen, 'Classic');
  await expect(notice(master)).toBeHidden();
  await nextQuestion(master, extraDevice);
  await expect(screen.getByText(firstQuestion, {exact: true})).toBeVisible();
  await connection.reconnect();
  await expect(screen.getByText(secondQuestion, {exact: true})).toBeVisible();
  await expect(notice(screen)).toBeHidden();
});

test('[CE0005] a quick master reload does not flash a notice', async ({roles}) => {
  const {master, screen} = roles;
  await play(roles);
  // Record even a notice that disappears before the next assertion.
  const flashed = await notice(screen).evaluateHandle(status => {
    const result = {shown: false};
    new MutationObserver(records => {
      if (records.some(record => record.addedNodes.length)) { result.shown = true; }
    }).observe(status, {childList: true});
    return result;
  });
  await master.reload();
  await expect(master.getByText(firstQuestion, {exact: true})).toBeVisible();
  await nextQuestion(master, screen);
  expect(await flashed.jsonValue()).toEqual({shown: false});
});

test('[CE0006] a screen joining during the interruption also waits for the master', async ({roles, extraDevice}) => {
  await play(roles, 'Tageslicht');
  await roles.master.close();
  await expect(notice(roles.screen)).toContainText(waiting);
  await extraDevice.goto('/screen');
  await expect(notice(extraDevice)).toContainText(waiting);
  await captureNotice(extraDevice, 'Daylight');
  await rejoin(roles);
  await nextQuestion(roles.master, roles.screen, extraDevice);
});

test('[CE0007] another device can take over and continue the interrupted game', async ({roles, extraDevice}) => {
  await play(roles);
  await roles.master.close();
  await expect(notice(roles.screen)).toContainText(waiting);
  await extraDevice.goto('/master');
  await takeOver(extraDevice);
  roles.master = extraDevice;
  await nextQuestion(roles.master, roles.screen);
});

test('[CE0008] a screen that reconnects first switches from offline to waiting for the master', async ({roles}) => {
  const {master, screen} = roles;
  const masterSocket = await controlSocket(master);
  const screenSocket = await controlSocket(screen);
  await play(roles);
  await masterSocket.disconnect();
  await expect(notice(screen)).toContainText(waiting);
  await screenSocket.disconnect();
  await expect(notice(screen)).toContainText(offline);
  await expect(notice(master)).toContainText(offline);
  await screenSocket.reconnect();
  await expect(notice(screen)).toContainText(waiting);
  await masterSocket.reconnect();
  await nextQuestion(master, screen);
  await expect(notice(master)).toBeHidden();
});

test('[CE0009] closing the master after a regular end returns the screen to the lobby', async ({roles}) => {
  const {master, screen} = roles;
  await play(roles);
  await nextQuestion(master, screen);
  await master.getByRole('button', {name: 'Spiel beenden', exact: true}).click();
  await master.getByRole('dialog').getByRole('button', {name: 'Ja, ich will'}).click();
  await expect(screen.locator('app-score-board')).toBeVisible();
  await expect(screen.locator('app-connection-notice')).toHaveCount(0);
  await master.close();
  await expect(screen).toHaveURL(/\/screen\/connect$/);
  await expect(screen.locator('app-connect')).toBeVisible();
  await expect(screen.locator('app-connection-notice')).toHaveCount(0);
});
