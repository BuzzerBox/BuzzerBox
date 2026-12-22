import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EGameStates, EPacketTypes, ITeamBuzzersPressed} from '../../shared/shared';
import {GameService} from '../services/game.service';
import {ConfigService} from '../services/config.service';
import {UdpBuzzerService} from '../services/udp-buzzer.service';
import {SerialBuzzersExtension} from '../extensions/serial-buzzers/serial-buzzers.extension';
import {MicroControllerSerialAdapter} from '../extensions/serial-buzzers/micro-controller-serial.adapter';

// Exercise the real packet and byte handlers without starting sockets or storage services.
ConfigService.turnOffWirelessBuzzers();
function setup() {
    const received: ITeamBuzzersPressed[] = [];
    const master = {send: (packet: ITeamBuzzersPressed) => received.push(packet)};
    const game = Object.assign(Object.create(GameService.prototype), {
        webSocketConnectionMaster: master, currentStateInAutomaton: EGameStates.WAITING_FOR_SETUP,
        activeExtensionId: null, registrationId: null, teams: [], currentGameState: {lockedOutTeamIds: []}
    });
    const registration = (registrationId: number, open = true, sender = master) =>
        game.onPacket(sender, null, {packetType: EPacketTypes.SET_TEAM_REGISTRATION, registrationId, open});
    return {game, received, registration};
}

test('[SU0006] only the current master can open and close its registration phase', () => {
    const {game, received, registration} = setup();
    registration(1, true, {send: () => 0});
    game.pressBuzzers(['a']);
    assert.equal(received.length, 0);
    registration(2);
    registration(1, false);
    game.pressBuzzers(['udp:01', 'udp:02']);
    registration(2, false);
    game.pressBuzzers(['b']);
    assert.deepEqual(received, [{packetType: EPacketTypes.TEAM_BUZZERS_PRESSED,
        registrationId: 2, buzzerType: 'udp', buzzerIds: ['udp:01', 'udp:02']}]);
});

test('[SU0007] only physical setup presses release the serial controller', () => {
    const {game, received, registration} = setup();
    const serial = new SerialBuzzersExtension();
    const buzzers = [{id: 'a'}, {id: 'b'}];
    Object.assign(serial, {host: {getBoxBuzzers: () => buzzers, pressBuzzer: (id: string) => game.pressBuzzers([id])}});
    let releases = 0;
    const original = MicroControllerSerialAdapter.sendSerialCommandReleaseLock;
    MicroControllerSerialAdapter.sendSerialCommandReleaseLock = () => releases++;
    try {
        registration(1);
        serial['onDataIn'](Buffer.from([0x31, 0x32, 0x31]));
        game.pressBuzzers(['a']);
        game.pressBuzzers(['udp:01']);
        assert.deepEqual(received.map(p => p.buzzerIds[0]), ['a', 'b', 'a', 'a', 'udp:01']);
        assert.equal(releases, 3);
        registration(1, false);
        game.currentStateInAutomaton = EGameStates.WAITING_FOR_MASTER;
        serial['onDataIn'](Buffer.from([0x31]));
        assert.equal(received.length, 5);
        assert.equal(releases, 4);
        game.currentStateInAutomaton = EGameStates.WAITING_FOR_START;
        game.teams = [{buzzerId: 'a'}, {buzzerId: 'b'}];
        const winners: string[] = [];
        game.lockOnTeam = team => { winners.push(team.buzzerId); game.keypressLocked = true; };
        game.isGameSetUp = () => false;
        serial['onDataIn'](Buffer.from([0x32, 0x31]));
        assert.deepEqual(winners, ['b']);
        assert.equal(releases, 4);
    } finally {
        MicroControllerSerialAdapter.sendSerialCommandReleaseLock = original;
    }
});

test('[SU0008] wireless windows order distinct presses and expire on phase changes', () => {
    const {game, registration, received} = setup();
    const radio = UdpBuzzerService.get();
    const forward = (ids: string[]) => game.pressBuzzers(ids);
    radio.addOnPressCallback(forward);
    const press = (id: string, time: number) => radio['onPress']({id} as never, time, 1000);
    try {
        registration(1);
        press('udp:a', 990);
        press('udp:b', 980);
        press('udp:c', 980);
        press('udp:a', 970);
        clearTimeout(radio['pressWindowTimer']);
        radio['resolvePresses']();
        assert.deepEqual(received[0].buzzerIds, ['udp:a', 'udp:b', 'udp:c']);
        press('udp:late', 999);
        registration(1, false);
        assert.equal(radio['pressWindowTimer'], null);
        registration(2);
        assert.equal(radio['presses'].size, 0);
        assert.equal(received.length, 1);
    } finally {
        radio.discardPendingPresses();
        radio['onPressCallbacks'].pop();
    }
});
