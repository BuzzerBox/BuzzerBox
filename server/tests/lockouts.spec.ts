import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EGameStates, EGradeResults, EPacketTypes, GameStateHelper, PacketHelper, ScoringHelper} from '../../shared/shared';
import {ConfigService} from '../services/config.service';
import {GameService} from '../services/game.service';
import {UdpBuzzerService} from '../services/udp-buzzer.service';
import {SerialBuzzersExtension} from '../extensions/serial-buzzers/serial-buzzers.extension';
import {SerialPortService} from '../extensions/serial-buzzers/serial-port.service';

ConfigService.turnOffWirelessBuzzers();

// Test real game handlers with in-memory connections and no devices, sockets or storage.
function play(ids = ['A', 'B']) {
    const screen: {packetType: EPacketTypes}[] = [];
    const master: {packetType: EPacketTypes}[] = [];
    const game = Object.assign(Object.create(GameService.prototype), {
        lockoutRevision: 0, lockoutCallbacks: [], lockReleasedCallbacks: [], keypressLocked: false,
        currentStateInAutomaton: EGameStates.PLAYING, areBoxBuzzersEnabledByExtension: true,
        webSocketConnectionMaster: {send: packet => master.push(packet)},
        webSocketConnectionsScreens: new Map([['screen', {send: packet => screen.push(packet)}]]),
        questions: [{points: 3}, {points: 1}],
        boxBuzzers: [...ids, 'C'].map(id => ({id})),
        teams: ids.map(id => ({teamId: id, buzzerId: id, name: id, points: 0}))
    });
    const state = game.currentGameState = game.makeInitialGameState();
    state.scoring = ScoringHelper.complete({lockAfterWrongAnswer: true});
    const grade = (id: string, result = EGradeResults.WRONG) =>
        game.onGradeAnswerPacket(PacketHelper.makeGradeAnswerPacket(id, result, false));
    const unlock = (teamId: string | null, revision = state.lockoutRevision, sender = game.webSocketConnectionMaster) =>
        game.onPacket(sender, null, {packetType: EPacketTypes.UNLOCK_TEAMS, teamId, lockoutRevision: revision});
    return {game, state, screen, master, grade, unlock};
}

test('[SU0009] only wrong grades lock teams and a second grade cannot deduct twice', () => {
    const {game, state, grade, screen, master} = play();
    game.pressBuzzers(['A']);
    grade('A');
    grade('A');
    assert.equal(game.teams[0].points, -3);
    assert.deepEqual(state.lockedOutTeamIds, ['A']);
    assert.equal(state.setBuzzerLock, false);
    const updates = master.filter(p => p.packetType === EPacketTypes.TEAM_LOCKOUTS_CHANGED);
    assert.deepEqual(updates, [{
        packetType: EPacketTypes.TEAM_LOCKOUTS_CHANGED, currentQuestionNumber: 0,
        lockedOutTeamIds: ['A'], lockoutRevision: state.lockoutRevision, setBuzzerLock: false
    }]);
    assert.deepEqual(updates, screen.filter(p => p.packetType === EPacketTypes.TEAM_LOCKOUTS_CHANGED));
    assert.deepEqual(game.makeInitDataForScreen().gameState.lockedOutTeamIds, ['A']);
    game.pressBuzzers(['B']);
    grade('B', EGradeResults.DOUBLE);
    assert.equal(game.teams[1].points, 6);
    assert.deepEqual(state.lockedOutTeamIds, ['A']);
    assert.equal(state.setBuzzerLock, true);
});

test('[SU0010] only the current master can unlock the current lockout revision', () => {
    const {game, state, grade, unlock} = play();
    game.pressBuzzers(['A']);
    grade('A');
    const before = state.lockoutRevision;
    unlock(null, before, {});
    unlock('unknown');
    unlock(undefined);
    for (const index of [-1, 0, 2]) {
        game.onSetQuestionPacket(PacketHelper.makeSetQuestionPacket(index));
        assert.deepEqual(state.lockedOutTeamIds, ['A']);
    }
    for (const index of [1, 0]) {
        game.onSetQuestionPacket(PacketHelper.makeSetQuestionPacket(index));
        assert.deepEqual(state.lockedOutTeamIds, []);
    }
    game.pressBuzzers(['A']);
    grade('A');
    unlock(null, before);
    assert.deepEqual(state.lockedOutTeamIds, ['A']);
    unlock('A');
    assert.deepEqual(state.lockedOutTeamIds, []);
    game.pressBuzzers(['B']);
    grade('A');
    assert.deepEqual(state.markedTeamIds, ['B']);
    assert.deepEqual(state.lockedOutTeamIds, []);
    assert.equal(game.teams[0].points, -6);
});

test('[SU0011] releases preserve team lockouts and unlocking cannot steal a live or graded buzz', () => {
    const {game, state, grade, unlock} = play();
    game.pressBuzzers(['A']);
    grade('A');
    game.pressBuzzers(['B']);
    game.releaseFromBox('serial-buzzers');
    assert.deepEqual(state.markedTeamIds, []);
    assert.deepEqual(state.lockedOutTeamIds, ['A']);
    game.pressBuzzers(['B']);
    grade('B');
    game.releaseFromBox('serial-buzzers');
    game.onPacket(game.webSocketConnectionMaster, null, PacketHelper.makeBuzzerLockPacket(false));
    assert.equal(state.setBuzzerLock, true);
    assert.deepEqual(state.lockedOutTeamIds, ['A', 'B']);
    unlock('B');
    assert.equal(state.setBuzzerLock, false);
    game.pressBuzzers(['B']);
    grade('B', EGradeResults.CORRECT);
    unlock(null);
    game.pressBuzzers(['A']);
    assert.deepEqual(state.markedTeamIds, ['B']);
    assert.equal(state.gradedTeamId, 'B');
    assert.equal(state.setBuzzerLock, true);
});

test('[SU0012] a radio window picks the earliest eligible team and cannot leak across a question change', () => {
    const {game, state, grade} = play(['udp:a', 'udp:b', 'udp:c']);
    const radio = UdpBuzzerService.get();
    const press = (id: string, time: number) => radio['onPress']({id} as never, time, 1000);
    radio.addOnPressCallback(ids => game.pressBuzzers(ids));
    try {
        game.pressBuzzers(['udp:a']);
        grade('udp:a');
        assert.equal(game.getUdpBuzzerState('udp:a').locked, true);
        assert.equal(game.getUdpBuzzerState('udp:b').locked, false);
        press('udp:b', 995);
        press('udp:a', 970);
        press('udp:c', 980);
        clearTimeout(radio['pressWindowTimer']);
        radio['resolvePresses']();
        assert.deepEqual(state.markedTeamIds, ['udp:c']);
        press('udp:a', 999);
        game.onSetQuestionPacket(PacketHelper.makeSetQuestionPacket(1));
        assert.equal(radio['presses'].size, 0);
        assert.deepEqual(state.markedTeamIds, []);
        assert.equal(game.getUdpBuzzerState('udp:a').locked, false);
    } finally {
        radio.discardPendingPresses();
        radio['onPressCallbacks'].pop();
    }
});

test('[SU0013] renames preserve lockouts and replacing an excluded team reopens play', () => {
    const {game, state, grade} = play();
    for (const id of ['A', 'B']) {
        game.pressBuzzers([id]);
        grade(id);
    }
    const change = (second: string) => game.onUpdateTeamsPacket({teams: [
        {buzzerId: 'A', name: 'Alpha'}, {buzzerId: second, name: 'Other'}
    ]});
    change('B');
    assert.deepEqual(state.lockedOutTeamIds, ['A', 'B']);
    change('C');
    assert.equal(state.setBuzzerLock, false);
    assert.deepEqual(state.lockedOutTeamIds, ['A']);
    assert.equal(game.teams[1].points, 0);
    game.pressBuzzers(['A', 'C']);
    assert.deepEqual(state.markedTeamIds, ['C']);
});

test('[SU0014] restoring a question normalizes saved lockouts and respects disabled scoring', () => {
    const {state} = play();
    state.lockedOutTeamIds = ['A', 'A'];
    GameStateHelper.applySetup(state, {currentGameState: state});
    assert.deepEqual(state.lockedOutTeamIds, ['A']);
    GameStateHelper.applySetup(state, {currentGameState: state, scoring: ScoringHelper.NEW_GAME_SCORING});
    assert.deepEqual(state.lockedOutTeamIds, []);
});

test('[SU0015] the serial controller resyncs digits and distinguishes release echoes from the button', t => {
    let now = 100;
    t.mock.method(Date, 'now', () => now);
    const {game, state, grade, unlock} = play(['one', 'zero', 'two']);
    game.boxBuzzers = ['one', 'two', '3', '4', '5', '6', '7', '8', '9', 'zero'].map(id => ({id}));
    const serial = new SerialBuzzersExtension();
    const port = Object.create(SerialPortService.prototype);
    const frames: number[][] = [];
    port.onDataInCallbacks = [];
    port.serialPortConnection = {isOpen: true, write: (buffer: Buffer) => frames.push([...buffer])};
    const original = SerialPortService.get;
    SerialPortService.get = () => port;
    const input = (data: string) => port.onDataIn(Buffer.from(data));
    const enable = [4, 0, 255], disableOne = [3, 1, 255], disableZero = [3, 0, 255], release = [1, 0, 255];
    try {
        serial.start({...game.makeExtensionHost(), getBoxSetting: () => 'yes'});
        port.onSync(true);
        assert.deepEqual(frames.splice(0), [enable]);
        input('1');
        grade('one');
        assert.deepEqual(frames.splice(0), [disableOne, release]);
        input('q1'); // echo, then a latched press on old firmware
        assert.deepEqual(frames.splice(0), [release]);
        game.pressBuzzers(['two']);
        input('q'); // delayed echo
        assert.deepEqual(state.markedTeamIds, ['two']);
        input('q'); // physical release
        assert.deepEqual(state.markedTeamIds, []);
        assert.deepEqual(state.lockedOutTeamIds, ['one']);
        assert.deepEqual(frames.splice(0), []);
        input('0');
        grade('zero');
        assert.deepEqual(frames.splice(0), [disableZero, release]);
        input('q');
        port.sendHeartbeat();
        assert.deepEqual(frames.splice(0), [[255], disableOne, disableZero]);
        port.onSync(true);
        assert.deepEqual(frames.splice(0), [enable, disableOne, disableZero]);
        input('2');
        unlock('one');
        assert.deepEqual(frames.splice(0), [enable, disableZero]);
        assert.deepEqual(state.markedTeamIds, ['two']);
        assert.equal(state.setBuzzerLock, true);
        game.onSetQuestionPacket(PacketHelper.makeSetQuestionPacket(1));
        assert.deepEqual(frames.splice(0), [enable, release]);
        // A missing echo must not consume the next physical release indefinitely.
        now += ConfigService.get().serial.heartbeatIntervalInMS;
        input('1q');
        assert.deepEqual(state.markedTeamIds, []);
        assert.equal(state.setBuzzerLock, false);
    } finally {
        SerialPortService.get = original;
    }
});
