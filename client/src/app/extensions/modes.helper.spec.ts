import {ModesHelper} from '../../../../shared/shared';

// MODES of buzzerbox.txt (shared/helper/modes.helper.ts), which the server and the master's settings page read
describe('ModesHelper', () => {
  it('[CU0012] takes mode IDs separated by commas, with spaces around them', () => {
    expect(ModesHelper.isValid('buzzer')).toBe(true);
    expect(ModesHelper.isValid('buzzer,games')).toBe(true);
    expect(ModesHelper.isValid('games , buzzer')).toBe(true);
    expect(ModesHelper.isValid('')).toBe(false);
    expect(ModesHelper.isValid('buzzer,')).toBe(false);
    expect(ModesHelper.isValid('[buzzer,games]')).toBe(false);
    expect(ModesHelper.isValid('buzzer games')).toBe(false);
  });

  it('[CU0013] reads the modes in their order, lower-cased and each once, and nothing for a missing or invalid value', () => {
    expect(ModesHelper.parse('Games, buzzer,games')).toEqual(['games', 'buzzer']);
    expect(ModesHelper.parse(undefined)).toBeUndefined();
    expect(ModesHelper.parse('buzzer;games')).toBeUndefined();
  });

  it('[CU0014] runs every mode of the build, the quiz first, if MODES doesn\'t say', () => {
    expect(ModesHelper.resolve(undefined, ['games', 'other'])).toEqual(['buzzer', 'games', 'other']);
  });

  it('[CU0015] keeps the order of MODES, leaves out modes the build doesn\'t have, and falls back to the quiz', () => {
    expect(ModesHelper.resolve(['games', 'buzzer'], ['games'])).toEqual(['games', 'buzzer']);
    expect(ModesHelper.resolve(['unknown', 'games'], ['games'])).toEqual(['games']);
    expect(ModesHelper.resolve(['unknown'], ['games'])).toEqual(['buzzer']);
  });

  it('[CU0016] runs the quiz, not nothing, for a MODES without a mode of the build', () => {
    // a typo, or another build's mode
    expect(ModesHelper.resolve(ModesHelper.parse('gmaes'), ['games'])).toEqual(['buzzer']);
    // an extension without a mode (the server only passes those with hasMode)
    expect(ModesHelper.resolve(ModesHelper.parse('serial-buzzers'), ['games'])).toEqual(['buzzer']);
    expect(ModesHelper.resolve(ModesHelper.parse('games'), [])).toEqual(['buzzer']);
  });
});
