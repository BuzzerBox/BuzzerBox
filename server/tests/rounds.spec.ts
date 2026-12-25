import {afterEach, beforeEach, test} from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {StorageService} from '../services/storage.service';
import {ConfigService} from '../services/config.service';
import {GameService} from '../services/game.service';
import {boardProgress, drawBoard, EGradeResults, EGameStates, EPacketTypes, IClassicRound, IGameDefinition, IGameInstanceState, IGameState, IJeopardyRound, Rounds} from '../../shared/shared';

ConfigService.turnOffWirelessBuzzers();
let root: string;
const storage = StorageService.get();
const classic = (id = 'a'): IClassicRound => ({
    mode: 'classic', id, name: id, questions: [{id: id + '1', text: 'Question', show: false, answers: [],
        solution: 'Hidden', notes: 'Private'}], unassignedQuestions: []
});
const grid = (): IJeopardyRound => ({
    id: 'grid', name: 'Board', mode: 'jeopardy', unassignedQuestions: [],
    categories: [{id: 'history', name: 'History'}], levels: [{id: 'high', value: 300}],
    tiles: [{id: 'cell', categoryId: 'history', levelId: 'high', questions: []}]
});

beforeEach(async () => {
    root = await fs.mkdtemp(path.join(tmpdir(), 'rounds-'));
    Object.assign(storage, {config: {...ConfigService.get(), storage: {...ConfigService.get().storage, boxPath: root}}});
});
afterEach(() => fs.rm(root, {recursive: true, force: true}));

test('[SU0016] a draft losing playability keeps the unplayed original and reuses the next version', async () => {
    const round = classic();
    assert.equal((await storage.saveVersion('box', 'Quiz', {rounds: [round]})).version, 1);
    round.unassignedQuestions.push({id: 'empty', text: '', show: false, answers: []});
    assert.equal((await storage.saveVersion('box', 'Quiz', {baseVersion: 1, rounds: [round]})).overwritten, true);
    const file = path.join(root, 'games/Quiz/versions/1.json');
    const before = await fs.readFile(file);
    const board = grid();
    const saved = await storage.saveVersion('box', 'Quiz', {baseVersion: 1, rounds: [round, board]});
    assert.equal(saved.version, 2);
    assert.equal(saved.startBlock, 'incomplete');
    board.name = 'Second';
    const again = await storage.saveVersion('box', 'Quiz', {baseVersion: 2, rounds: [round, board]});
    assert.equal(again.overwritten, true);
    assert.equal(again.version, 2);
    assert.deepEqual(await fs.readFile(file), before);
    assert.equal((await storage.listGames('box'))[0].versions[1].startBlock, undefined);
    await assert.rejects(storage.saveVersion('box', 'Quiz', {baseVersion: 2, questions: []}));
});

test('[SU0017] a v4 file and its state resolve identical questions by position without rewriting', async () => {
    await storage.createGame('box', 'Old');
    const file = path.join(root, 'games/Old/versions/1.json');
    const q = {text: 'Same', answers: [], show: false};
    const original = JSON.stringify({formatVersion: 4, kind: 'game', version: 1, questions: [q, q], ext: {x: 2}});
    await fs.writeFile(file, original);
    await fs.writeFile(path.join(root, 'games/Old/states/Old.json'), JSON.stringify({formatVersion: 4, kind: 'state',
        gameVersion: 1, teams: [], gameState: {currentQuestionNumber: 1, lockedOutTeamIds: ['B'], themeId: 'studio'}}));
    const game = await storage.getVersion('box', 'Old', '1');
    const state = await storage.getState('box', 'Old', 'Old');
    assert.equal(state.gameState.roundProgress[0].currentQuestionId, 'legacy-r1-q2');
    assert.deepEqual(state.gameState.lockedOutTeamIds, ['B']);
    await storage.markVersionPlayed({locationId: 'box', gameName: 'Old', stateName: 'Old', gameVersion: 1});
    assert.equal((await storage.saveVersion('box', 'Old', {...game, baseVersion: 1})).unchanged, true);
    game.rounds[0].name = 'Changed';
    assert.equal((await storage.saveVersion('box', 'Old', {...game, baseVersion: 1})).version, 2);
    assert.equal((await storage.getState('box', 'Old', 'Old')).gameVersion, 1);
    assert.equal(await fs.readFile(file, 'utf8'), original);
});

test('[SU0018] invalid grids and broken references fail before publishing an import', async () => {
    const board = grid();
    const game: IGameDefinition = {kind: 'game', version: 1, formatVersion: 5, savedAt: '', rounds: [board]};
    board.tiles[0].categoryId = 'unknown';
    await assert.rejects(storage.importBundle('box', 'Broken', {formatVersion: 5, kind: 'bundle', gameName: 'Broken', game}));
    assert.deepEqual(await storage.listGames('box'), []);
    assert.throws(() => Rounds.validate([classic(), classic()]));
    assert.throws(() => Rounds.definition({...game, formatVersion: 6}));
    assert.throws(() => Rounds.validate([{...grid(), mode: 'unknown'} as never]));
    const other = grid();
    other.categories.push({id: 'extra', name: 'Second'});
    other.tiles.push({...other.tiles[0], id: 'copy'});
    assert.throws(() => Rounds.validate([other]));
});

test('[SU0019] pool and reserve media stay protected across archive and question copies', async () => {
    const board = grid();
    board.tiles[0].questions = [{...classic().questions[0], mediaDetails: {fileSrc: 'image.png'}}];
    board.unassignedQuestions = [{...classic('b').questions[0], mediaDetails: {fileSrc: 'slides', slides: ['slides/1.jpg']}}];
    await storage.saveVersion('box', 'Board', {rounds: [board]});
    const media = path.join(root, 'games/Board/media');
    await fs.mkdir(path.join(media, 'slides'));
    await fs.writeFile(path.join(media, 'image.png'), 'image');
    await fs.writeFile(path.join(media, 'slides/1.jpg'), 'slide');
    await assert.rejects(storage.deleteGameMedia('box', 'Board', 'image.png'));
    await assert.rejects(storage.deleteGameMedia('box', 'Board', 'slides'));
    await storage.importGameArchive('box', 'Clone', await storage.createGameArchive('box', 'Board'), undefined);
    const copy = await storage.getVersion('box', 'Clone', '1');
    assert.deepEqual(copy.rounds, [board]);
    assert.equal(await fs.readFile(path.join(root, 'games/Clone/media/slides/1.jpg'), 'utf8'), 'slide');
    await fs.writeFile(path.join(root, 'games/Clone/media/image.png'), 'different');
    const result = await storage.copyQuestions('box', 'Clone', {
        fromLocation: 'box', fromGame: 'Board', fromVersion: 1, questionIds: ['a1', 'b1']
    });
    assert.notEqual(result.questions[0].id, 'a1');
    assert.notEqual(result.questions[0].mediaDetails.fileSrc, 'image.png');
    assert.deepEqual(result.missingMedia, []);
});

test('[SU0020] a round boundary rejects stale commands and locks input until the first question', () => {
    const rounds = [classic(), classic('b')];
    rounds[1].questions[0].text = 'Next prompt';
    const game = Object.assign(Object.create(GameService.prototype), {
        rounds, questions: rounds[0].questions, currentStateInAutomaton: EGameStates.PLAYING,
        webSocketConnectionMaster: {send: () => undefined}, webSocketConnectionsScreens: new Map(),
        teams: [{teamId: 'A', buzzerId: 'A', points: 10}], lockoutRevision: 0,
        lockoutCallbacks: [], lockReleasedCallbacks: [], keypressLocked: false
    });
    const state = game.currentGameState = game.makeInitialGameState();
    Rounds.init(state, rounds, 'question');
    const old = Rounds.context(state);
    const advance = {packetType: EPacketTypes.SET_ROUND, targetId: 'b', navigation: old};
    const send = packet => game.onPacket(game.webSocketConnectionMaster, null, packet);
    game.onPacket({}, null, advance);
    send({...advance, targetId: 'unknown'});
    assert.equal(state.currentRoundId, 'a');
    send(advance);
    send(advance);
    game.releaseFromBox();
    game.pressBuzzers(['A']);
    assert.equal(state.phase, 'intermission');
    assert.equal(game.getUdpBuzzerState('A').locked, true);
    assert.deepEqual(state.markedTeamIds, []);
    assert.equal(state.navigationRevision, 1);
    assert.doesNotMatch(JSON.stringify(game.makeInitDataForScreen()), /Next prompt/);
    send({packetType: EPacketTypes.SET_QUESTION, navigation: Rounds.context(state), set: 0, targetId: 'b1'});
    assert.equal(state.phase, 'question');
    assert.equal(state.setBuzzerLock, false);
    const media = state.mediaQuestionState;
    send({packetType: EPacketTypes.UPDATE_MEDIA_STATE, navigation: old, mediaQuestionState: {}});
    send({packetType: EPacketTypes.GRADE_ANSWER, navigation: old, teamId: 'A', result: 1});
    assert.equal(state.mediaQuestionState, media);
    assert.equal(game.teams[0].points, 10);
    const screen = JSON.stringify(game.makeInitDataForScreen());
    assert.match(screen, /Next prompt/);
    assert.doesNotMatch(screen, /Hidden|Private/);
    assert.equal(Rounds.index(state, rounds), 0);
});

test('[SU0021] a truncated setup cannot activate a stored mixed version', async () => {
    const saved = await storage.saveVersion('box', 'Mixed', {rounds: [classic(), completeBoard()]});
    assert.equal(saved.startBlock, undefined);
    const sent = [];
    const master = {send: p => sent.push(p)};
    const game = Object.assign(Object.create(GameService.prototype), {
        webSocketConnectionMaster: master, currentStateInAutomaton: EGameStates.WAITING_FOR_SETUP, teams: []
    });
    await game.checkSetup(master, {storage: {locationId: 'box', gameName: 'Mixed', gameVersion: 1},
        mediaBase: 'http://client/BuzzerBox/Mixed/media/', isNewState: true,
        rounds: [classic()], teams: [{teamId: 'A'}, {teamId: 'B'}]});
    assert.equal(sent[0].wasSuccessful, false);
    assert.deepEqual(game.teams, []);
    const info = (await storage.listGames('box'))[0];
    assert.equal(info.versions[0].isDraft, true);
    assert.deepEqual(info.states, []);
});

test('[SU0022] mixed archives and JSON preserve versioned progress and reject missing question references', async () => {
    await storage.createGame('box', 'Versions');
    const folder = path.join(root, 'games/Versions');
    const flat = {kind: 'game', version: 1, formatVersion: 4, savedAt: '', questions: classic().questions};
    await fs.writeFile(path.join(folder, 'versions/1.json'), JSON.stringify(flat));
    await storage.markVersionPlayed({locationId: 'box', gameName: 'Versions', stateName: 'First', gameVersion: 1});
    const old = JSON.parse(await fs.readFile(path.join(folder, 'versions/1.json'), 'utf8'));
    assert.equal(old.formatVersion, 4);
    assert.ok(old.playedAt);
    const rounds = [classic(), classic('b')];
    await storage.saveVersion('box', 'Versions', {rounds, baseVersion: 1});
    const game = await storage.getVersion('box', 'Versions', '2');
    const progress = {themeId: 'classic', lockedOutTeamIds: ['red']} as IGameState;
    Rounds.init(progress, rounds, 'question');
    progress.currentRoundId = 'b';
    progress.roundProgress[0].completed = true;
    progress.roundProgress[1].currentQuestionId = 'b1';
    const state: IGameInstanceState = {kind: 'state', formatVersion: 5, gameVersion: 2, teams: [],
        finished: false, createdAt: '2026-01-01', updatedAt: '2026-01-02', gameState: progress};
    const ref = {locationId: 'box', gameName: 'Versions', gameVersion: 2, stateName: 'Later'};
    await storage.writeState(ref, state);
    const persisted = JSON.parse(await fs.readFile(path.join(folder, 'states/Later.json'), 'utf8'));
    assert.equal('currentQuestionNumber' in persisted.gameState, false);
    assert.equal('welcome' in persisted.gameState, false);
    await storage.importGameArchive('box', 'Archive', await storage.createGameArchive('box', 'Versions'), undefined);
    assert.deepEqual(await storage.getState('box', 'Archive', 'Later'), state);
    assert.equal((await storage.getVersion('box', 'Archive', '1')).rounds[0].id, 'legacy-r1');
    await storage.importBundle('box', 'Bundle', {kind: 'bundle', formatVersion: 5, gameName: 'Versions', game,
        state: persisted, stateName: 'Later'});
    assert.deepEqual(await storage.getState('box', 'Bundle', 'Later'), {...state, gameVersion: 1});
    progress.roundProgress[1].currentQuestionId = 'gone';
    await storage.writeState(ref, state);
    await assert.rejects(storage.importGameArchive('box', 'Rejected', await storage.createGameArchive('box', 'Versions'), undefined));
    assert.equal((await storage.listGames('box')).some(info => info.name === 'Rejected'), false);
});

test('[SU0023] a master replaced during setup cannot activate a version or take over the new connection', async () => {
    await storage.saveVersion('box', 'Quiz', {rounds: [classic()]});
    const mediaBase = 'http://client/BuzzerBox/Quiz/media/';
    const rounds = Rounds.playable(await storage.getVersion('box', 'Quiz', '1'), mediaBase);
    let activated = false;
    const master = {send: () => assert.fail('Unexpected setup response')};
    const replacement = {send: () => assert.fail('Unexpected replacement response')};
    const game = Object.assign(Object.create(GameService.prototype), {
        webSocketConnectionMaster: master, currentStateInAutomaton: EGameStates.WAITING_FOR_SETUP, teams: [],
        onSetupGamePackage: () => { activated = true; }
    });
    const check = game.checkSetup(master, {storage: {locationId: 'box', gameName: 'Quiz', gameVersion: 1},
        mediaBase, isNewState: true, rounds: JSON.parse(JSON.stringify(rounds)), teams: [{teamId: 'A'}, {teamId: 'B'}]});
    game.webSocketConnectionMaster = replacement;
    await check;
    assert.equal(activated, false);
    assert.equal(game.webSocketConnectionMaster, replacement);
    assert.equal(game.checkingSetup, false);
    assert.deepEqual(game.teams, []);
    assert.equal((await storage.listGames('box'))[0].versions[0].isDraft, true);
});

function completeBoard(): IJeopardyRound {
    const round = grid();
    round.tiles[0].questions = ['first', 'second'].map(id => ({
        id, text: id, solution: 'Hidden', notes: 'Private', show: false, answers: [], points: 999
    }));
    return round;
}

function playingBoard(round = completeBoard()) {
    const screen: string[] = [];
    const game = Object.assign(Object.create(GameService.prototype), {
        rounds: [round], questions: [], currentStateInAutomaton: EGameStates.PLAYING,
        webSocketConnectionMaster: {send: () => undefined},
        webSocketConnectionsScreens: new Map([['s', {send: packet => screen.push(JSON.stringify(packet))}]]),
        teams: ['A', 'B'].map((teamId, buzzerIndex) => ({teamId, buzzerIndex, buzzerId: teamId, points: 0})),
        lockoutRevision: 0, lockoutCallbacks: [], lockReleasedCallbacks: [], keypressLocked: true
    });
    const state: IGameState = game.currentGameState = game.makeInitialGameState();
    Rounds.init(state, game.rounds, 'question', 0, () => 0);
    const p = boardProgress(state);
    const send = (packetType: EPacketTypes, fields = {}, con = game.webSocketConnectionMaster) =>
        game.onPacket(con, null, {packetType, navigation: Rounds.context(state), ...fields});
    const pick = () => {
        send(EPacketTypes.SET_PICKING_TEAM, {teamId: 'A'});
        send(EPacketTypes.SELECT_QUESTION, {tileId: 'cell'});
    };
    return {game, state, p, send, pick, screen};
}

test('[SU0024] a draw stays within its pool and corrupted board saves are rejected', () => {
    const round = completeBoard();
    assert.deepEqual(drawBoard(round, () => 0), {cell: 'first'});
    assert.deepEqual(drawBoard(round, () => 0.999), {cell: 'second'});
    const {state, pick} = playingBoard(round);
    pick();
    const saved = JSON.parse(JSON.stringify(state));
    assert.equal(Rounds.index(saved, [round]), 0);
    for (const change of [{drawByTile: {}}, {drawByTile: {cell: 'unknown'}}, {currentQuestionId: 'second'},
        {activeTileId: null}, {usedTileIds: ['cell']}, {usedTileIds: ['ghost']}, {boardPage: 1}, {stage: 'buzzed'}]) {
        const broken = structuredClone(saved);
        Object.assign(boardProgress(broken), change);
        assert.throws(() => Rounds.index(broken, [round]));
    }
    round.tiles[0].questions[1].solution = '';
    assert.equal(Rounds.startBlock([round]), 'incomplete');
});

test('[SU0025] only the master can open a fresh tile and a retried buzz rejects stale grades', () => {
    const {state, p, game, send, pick} = playingBoard();
    state.oneTryPerTile = false;
    send(EPacketTypes.SET_PICKING_TEAM, {teamId: 'A'}, {});
    send(EPacketTypes.SELECT_QUESTION, {tileId: 'cell'});
    assert.equal(p.activeTileId, null);
    pick();
    game.releaseFromBox();
    game.pressBuzzers(['B']);
    assert.deepEqual(state.markedTeamIds, []);
    send(EPacketTypes.OPEN_BUZZERS);
    game.pressBuzzers(['A', 'B']);
    const first = {teamId: 'A', result: EGradeResults.WRONG, attempt: p.attempt, navigation: Rounds.context(state)};
    send(EPacketTypes.GRADE_ANSWER, first);
    game.pressBuzzers(['A']);
    send(EPacketTypes.GRADE_ANSWER, first);
    send(EPacketTypes.GRADE_ANSWER, {...first, navigation: Rounds.context(state)});
    send(EPacketTypes.GRADE_ANSWER, {teamId: 'A', result: EGradeResults.DOUBLE, attempt: p.attempt});
    assert.equal(game.teams[0].points, -300);
    assert.deepEqual(state.markedTeamIds, ['A']);
    const valid = {teamId: 'A', result: EGradeResults.CORRECT, attempt: p.attempt};
    send(EPacketTypes.GRADE_ANSWER, valid);
    send(EPacketTypes.GRADE_ANSWER, valid);
    assert.equal(game.teams[0].points, 0);
    send(EPacketTypes.RETURN_TO_BOARD);
    send(EPacketTypes.SELECT_QUESTION, {tileId: 'cell'});
    assert.equal(p.stage, 'board');
    assert.deepEqual(p.usedTileIds, ['cell']);
});

test('[SU0026] the first eligible radio press wins and hardware release preserves exclusions', () => {
    const {game, state, p, pick, send} = playingBoard();
    const hardware: string[][] = [];
    game.lockoutCallbacks.push(ids => hardware.push(ids));
    pick();
    send(EPacketTypes.OPEN_BUZZERS);
    game.pressBuzzers(['A', 'B']);
    send(EPacketTypes.GRADE_ANSWER, {teamId: 'A', result: EGradeResults.WRONG, attempt: p.attempt});
    assert.equal(game.getUdpBuzzerState('A').locked, true);
    assert.equal(game.getUdpBuzzerState('B').locked, false);
    assert.equal(game.pressBuzzers(['A']), true);
    game.pressBuzzers(['A', 'B']);
    assert.deepEqual(state.markedTeamIds, ['B']);
    game.releaseFromBox('serial-buzzers');
    assert.deepEqual(hardware[hardware.length - 1], ['A']);
    assert.deepEqual(state.markedTeamIds, []);
    assert.deepEqual(state.lockedOutTeamIds, ['A']);
    assert.equal(game.teams[1].points, 0);
    send(EPacketTypes.CLOSE_TILE);
    assert.deepEqual(hardware[hardware.length - 1], []);
    game.releaseFromBox();
    assert.equal(game.getUdpBuzzerState('B').locked, true);
});

test('[SU0027] live and reconnected displays never receive pools, notes or hidden solutions', () => {
    for (const choices of [true, false]) {
        const round = completeBoard();
        if (choices) {
            Object.assign(round.tiles[0].questions[0], {show: true, answers: [
                {text: 'One', isCorrect: true}, {text: 'Two', isCorrect: false}]});
        }
        const {game, pick, send, screen} = playingBoard(round);
        screen.push(JSON.stringify(game.makeInitDataForScreen()));
        pick();
        send(EPacketTypes.SHOW_SOLUTION);
        send(EPacketTypes.CLOSE_TILE);
        screen.push(JSON.stringify(game.makeInitDataForScreen()));
        assert.doesNotMatch(screen.join(''), /drawByTile|second|Hidden|Private|"isCorrect":true/);
        send(EPacketTypes.SHOW_SOLUTION);
        const shown = JSON.stringify(game.makeInitDataForScreen());
        assert.match(shown, choices ? /"isCorrect":true/ : /Hidden/);
        assert.doesNotMatch(shown, /drawByTile|second|Private/);
    }
});

test('[SU0028] a new board is persisted before activation and a failed write cannot start play', async t => {
    await storage.saveVersion('box', 'Tiles', {rounds: [completeBoard()]});
    const mediaBase = 'http://client/BuzzerBox/Tiles/media/';
    const rounds = Rounds.playable(await storage.getVersion('box', 'Tiles', '1'), mediaBase);
    const sent = [];
    const master = {send: packet => sent.push(packet)};
    const events: string[] = [];
    const game = Object.assign(Object.create(GameService.prototype), {
        webSocketConnectionMaster: master, currentStateInAutomaton: EGameStates.WAITING_FOR_SETUP, activeExtensionId: null,
        teams: [], onSetupGamePackage: () => events.push('active')
    });
    const ref = {locationId: 'box', gameName: 'Tiles', gameVersion: 1, stateName: 'Play'};
    const setup = () => game.checkSetup(master, {storage: {...ref}, mediaBase, isNewState: true,
        rounds: structuredClone(rounds), teams: ['A', 'B'].map(id => ({teamId: id, buzzerId: id}))});
    const write = storage.writeState.bind(storage);
    const mock = t.mock.method(storage, 'writeState', async () => { throw new Error('No space'); });
    await setup();
    assert.equal(sent[0].wasSuccessful, false);
    assert.deepEqual(events, []);
    mock.mock.mockImplementation(async (target, snapshot) => {
        await write(target, snapshot);
        events.push('saved');
    });
    await Promise.all([setup(), setup()]);
    assert.deepEqual(events, ['saved', 'active']);
    const saved = await storage.getState('box', 'Tiles', 'Play');
    assert.ok(['first', 'second'].includes(boardProgress(saved.gameState).drawByTile.cell));
    assert.equal((await storage.listGames('box'))[0].states.length, 1);
});

test('[SU0029] an archive keeps every pool draw and a replacement team cannot inherit a pending buzz', async () => {
    const round = completeBoard();
    const second = completeBoard();
    second.id = 'more';
    second.categories[0].id = second.tiles[0].categoryId = 'science';
    second.levels[0].id = second.tiles[0].levelId = 'low';
    second.tiles[0].id = 'later';
    for (const q of second.tiles[0].questions) { q.id += '-other'; }
    const rounds = [round, second];
    await storage.saveVersion('box', 'Match', {rounds});
    const {game, state, pick, send} = playingBoard(round);
    Rounds.init(state, rounds, 'question', 0, () => 0.9);
    pick();
    send(EPacketTypes.OPEN_BUZZERS);
    game.pressBuzzers(['B']);
    const ref = {locationId: 'box', gameName: 'Match', gameVersion: 1, stateName: 'Round'};
    await storage.writeState(ref, {kind: 'state', gameVersion: 1, formatVersion: 5, gameState: state,
        teams: game.teams, finished: false, createdAt: '2026-01-01', updatedAt: '2026-01-02'});
    await storage.importGameArchive('box', 'Restored', await storage.createGameArchive('box', 'Match'), undefined);
    const saved = await storage.getState('box', 'Restored', 'Round');
    assert.deepEqual(saved.gameState.roundProgress, state.roundProgress);
    const replacement = {teams: [{teamId: 'new-A', buzzerId: 'new-A', buzzerIndex: 0},
        {teamId: 'new-C', buzzerId: 'new-C', buzzerIndex: 2}]};
    game.restoreBoardGame(replacement, saved.gameState, saved.teams);
    assert.deepEqual(saved.gameState.markedTeamIds, []);
    assert.equal(boardProgress(saved.gameState).stage, 'reading');
    assert.equal(boardProgress(saved.gameState).pickingTeamId, 'new-A');
    assert.equal(boardProgress(saved.gameState).currentQuestionId, 'second');
});
