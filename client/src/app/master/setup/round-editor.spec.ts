import {GameFileHelper} from '../../helper/game-file.helper';
import {IClassicRound, IStoredQuestion, Rounds, PacketHelper} from '../../../../../shared/shared';
import {RoundEditor} from './round-editor';

describe('RoundEditor', () => {
  const question = (): IStoredQuestion => ({
    id: 'original', text: 'History', points: 2, notes: 'Private', solution: 'Result', show: false, answers: [],
    mediaDetails: {fileSrc: 'media', slides: ['media/a.png']}
  });

  it('[CU0313] migrates old files with and without progress and preserves the media defaults', () => {
    for (const version of [2, 3]) {
      const file = {version, teams: [], question: [question(), question()]};
      const draft = GameFileHelper.toBundle(file, 'Old.json');
      expect(draft.state).toBeUndefined();
      const saved = GameFileHelper.toBundle({...file, gameState: {currentQuestionNumber: 1, mediaState: 1}}, 'Old.json');
      expect(saved.game.rounds).toEqual(draft.game.rounds);
      expect(saved.state.gameState.roundProgress[0].currentQuestionId).toBe('legacy-r1-q2');
      if (version === 2) {
        expect(saved.state.gameState.mediaVolume).toEqual(PacketHelper.getDefaultMediaVolume());
        expect(saved.state.gameState.mediaQuestionState).toEqual(PacketHelper.getDefaultMediaState());
        expect('mediaState' in saved.state.gameState).toBeFalse();
      }
      expect(Rounds.bundle(saved)).toEqual(saved);
      const exported = GameFileHelper.makeBundle('Old', saved.game, saved.state, saved.stateName);
      expect('currentQuestionNumber' in exported.state.gameState).toBeFalse();
      expect('welcome' in exported.state.gameState).toBeFalse();
      expect(Rounds.bundle(exported)).toEqual(saved);
    }
  });

  it('[CU0314] resizes and reorders a grid without losing its pools', () => {
    const editor = new RoundEditor();
    editor.add(true);
    const board = editor.board;
    expect(board.tiles.length).toBe(25);
    expect(board.levels.map(l => l.value)).toEqual([100, 200, 300, 400, 500]);
    const cell = board.tiles[0];
    cell.questions.push(question());
    editor.changeAxis('categories');
    editor.changeAxis('categories', 0, 1);
    editor.changeAxis('levels', 4);
    expect(board.tiles.length).toBe(24);
    expect(editor.tile(board.categories[1].id, board.levels[0].id)).toBe(cell);
    expect(editor.structuralError).toBeFalse();
    editor.changeAxis('categories', 1);
    expect(board.unassignedQuestions).toEqual([{...question(), origin: editor.round.name + ' · Kategorie 1 · 100'}]);
    expect(editor.count).toBe(1);
    board.levels[0].value = board.levels[1].value;
    expect(editor.structuralError).toBeTrue();
  });

  it('[CU0315] keeps identity on moves and creates independent copies including slides', () => {
    const editor = new RoundEditor();
    const source = editor.group;
    source.questions.push(question());
    editor.add(true);
    const destination = editor.groups.find(g => !!g.tile);
    editor.open(source.round);
    editor.selected.add('original');
    expect(editor.transfer(destination, true)).toBeTrue();
    destination.questions[0].mediaDetails.slides.push('extra');
    expect(source.questions[0]).toEqual(question());
    expect(destination.questions[0].id).not.toBe('original');
    editor.selected.add('original');
    expect(editor.transfer(destination, false)).toBeTrue();
    expect(destination.questions[1]).toEqual(question());
    expect(source.questions).toEqual([]);
  });

  it('[CU0316] retains the reserve across mode changes and excludes it from gameplay', () => {
    const editor = new RoundEditor();
    editor.round.unassignedQuestions.push({...question(), text: '', id: 'spare'});
    editor.group.questions.push(question());
    const id = editor.round.id;
    editor.switchMode();
    editor.switchMode();
    expect(editor.round.id).toBe(id);
    expect(editor.round.unassignedQuestions.map(q => q.id)).toEqual(['original', 'spare']);
    expect(editor.block).toBe('incomplete');
    const active = editor.group;
    editor.open(editor.round, undefined, true);
    editor.selected.add('original');
    expect(editor.transfer(active, false)).toBeTrue();
    expect(editor.block).toBeUndefined();
    const rounds = Rounds.playable({kind: 'game', version: 1, formatVersion: 5, savedAt: '', rounds: editor.rounds}, '/game/');
    expect(rounds[0].unassignedQuestions).toEqual([]);
    if (rounds[0].mode !== 'classic') { return fail('Expected a classic round'); }
    expect(rounds[0].questions[0].mediaDetails.slides).toEqual(['/game/media/a.png']);
    expect(active.questions[0].mediaDetails.slides).toEqual(['media/a.png']);
  });

  it('[CU0317] separates a missing open solution from incomplete multiple choice answers', () => {
    const q = question();
    delete q.solution;
    expect(Rounds.problem(q, true)).toBe('solution');
    expect(Rounds.problem(q, false)).toBeUndefined();
    q.show = true;
    q.answers = [{text: 'One', isCorrect: false}, {text: 'Two', isCorrect: false}];
    expect(Rounds.problem(q, true)).toBe('options');
    q.answers.forEach(a => a.isCorrect = true);
    expect(Rounds.problem(q, true)).toBeUndefined();
  });

  it('[CU0318] rejects stale positions and resolves stable IDs after a reorder', () => {
    const editor = new RoundEditor();
    editor.group.questions.push(question(), {...question(), id: 'next'});
    const rounds = editor.rounds as IClassicRound[];
    const state = {} as import('../../../../../shared/shared').IGameState;
    Rounds.init(state, rounds, 'question');
    const previous = Rounds.context(state);
    rounds[0].questions.reverse();
    expect(Rounds.index(state, rounds)).toBe(1);
    state.navigationRevision++;
    expect(Rounds.matches(state, previous)).toBeFalse();
    state.roundProgress[0].currentQuestionId = 'absent';
    expect(() => Rounds.index(state, rounds)).toThrow();
  });
});
