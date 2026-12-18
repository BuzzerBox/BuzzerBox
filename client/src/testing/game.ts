import {NEVER} from 'rxjs';
import {EGameStatesMaster} from '../app/master/enums/EGameStatesMaster';
import {GameService} from '../app/services/game.service';

// A fresh, idle game for component tests. Keep scenario-specific behavior in the spec.
export function provideTestGame(overrides: Partial<GameService> = {}) {
  const game: Partial<GameService> = {
    useAsMaster: () => undefined,
    getGameState: () => EGameStatesMaster.STARTING,
    getGameName: () => '',
    getGameStateData: () => undefined,
    getTeams: () => [],
    observeMarkTeamPackets: () => NEVER,
    ...overrides
  };
  return {provide: GameService, useValue: game};
}
