import {v4 as uuid} from 'uuid';
import {moveItemInArray} from '@angular/cdk/drag-drop';
import {IJeopardyRound, IQuestionGroup, IRound, IStoredQuestion, ITile, Rounds} from '../../../../../shared/shared';
import {t} from '../../i18n/i18n';

type Axis = 'categories' | 'levels';

function createRound(name: string, board: boolean, id = uuid()): IRound {
  if (!board) { return {id, name, mode: 'classic', questions: [], unassignedQuestions: []}; }
  const round: IJeopardyRound = {
    id, name, mode: 'jeopardy', unassignedQuestions: [], tiles: [],
    categories: Array.from({length: 5}, (_, i) => ({id: uuid(), name: t('rounds.category') + ' ' + (i + 1)})),
    levels: [100, 200, 300, 400, 500].map(value => ({id: uuid(), value}))
  };
  fillGrid(round);
  return round;
}

function fillGrid(board: IJeopardyRound): void {
  const columns = new Set(board.categories.map(c => c.id));
  const rows = new Set(board.levels.map(l => l.id));
  for (const tile of board.tiles) {
    if (!columns.has(tile.categoryId) || !rows.has(tile.levelId)) {
      board.unassignedQuestions.push(...tile.questions);
    }
  }
  const kept = board.tiles.filter(tile => columns.has(tile.categoryId) && rows.has(tile.levelId));
  board.tiles = board.categories.flatMap(c => board.levels.map(l =>
    kept.find(tile => tile.categoryId === c.id && tile.levelId === l.id)
      ?? {id: uuid(), categoryId: c.id, levelId: l.id, questions: []}));
}

/** The active form edits exactly one of these lists, even when its questions are still incomplete. */
export class RoundEditor {
  rounds: IRound[] = [createRound(t('rounds.round') + ' 1', false)];
  round = this.rounds[0];
  group: IQuestionGroup = Rounds.groups(this.rounds)[0];
  selected = new Set<string>();

  get board(): IJeopardyRound | null { return this.round.mode === 'jeopardy' ? this.round : null; }
  get groups(): IQuestionGroup[] { return Rounds.groups(this.rounds); }
  get count(): number { return Rounds.all(this.rounds).length; }
  get block(): string | undefined { return Rounds.startBlock(this.rounds); }
  get structuralError(): boolean {
    try { Rounds.validate(this.rounds); return false; } catch { return true; }
  }

  get issues() {
    return this.groups.filter(g => !g.reserve).flatMap(group => {
      const entries: {group: IQuestionGroup, index: number, error: string}[] = [];
      if (!group.questions.length) { entries.push({group, index: -1, error: 'empty'}); }
      group.questions.forEach((q, index) => {
        const error = Rounds.problem(q, !!group.tile);
        if (error) { entries.push({group, index, error}); }
      });
      return entries;
    });
  }

  open(round: IRound, tile?: ITile, reserve = false): void {
    this.round = round;
    this.selected.clear();
    this.group = Rounds.groups([round]).find(g => g.reserve === reserve && g.tile === tile) ?? null;
  }

  add(board: boolean): void {
    const round = createRound(t('rounds.round') + ' ' + (this.rounds.length + 1), board);
    this.rounds.push(round);
    this.open(round);
  }

  remove(): void {
    if (this.rounds.length === 1) { return; }
    const i = this.rounds.indexOf(this.round);
    this.rounds.splice(i, 1);
    this.open(this.rounds[Math.min(i, this.rounds.length - 1)]);
  }

  switchMode(): void {
    const old = this.round;
    const updated = createRound(old.name, old.mode === 'classic', old.id);
    updated.unassignedQuestions = Rounds.groups([old]).flatMap(group => group.reserve ? group.questions :
      group.questions.map(q => ({...q, origin: this.label(group)})));
    this.rounds[this.rounds.indexOf(old)] = updated;
    this.open(updated);
  }

  changeAxis(axis: Axis, index?: number, delta = 0): void {
    const board = this.board;
    if (index == null) {
      if (axis === 'categories') {
        let n = board.categories.length + 1;
        while (board.categories.some(c => c.name === t('rounds.category') + ' ' + n)) { n++; }
        board.categories.push({id: uuid(), name: t('rounds.category') + ' ' + n});
      } else {
        board.levels.push({id: uuid(), value: Math.max(...board.levels.map(l => l.value)) + 100});
      }
    } else if (delta) {
      moveItemInArray<{id: string}>(board[axis], index, index + delta);
    } else if (board[axis].length > 1) {
      const id = board[axis][index].id;
      for (const group of Rounds.groups([board])) {
        if (group.tile && [group.tile.categoryId, group.tile.levelId].includes(id)) {
          group.questions.forEach(q => q.origin = this.label(group));
        }
      }
      board[axis].splice(index, 1);
    }
    fillGrid(board);
    if (this.group?.tile && !board.tiles.includes(this.group.tile)) { this.open(board); }
  }

  tile(column: string, level: string): ITile {
    return this.board.tiles.find(tile => tile.categoryId === column && tile.levelId === level);
  }

  label(group: IQuestionGroup): string {
    const {round, reserve, tile} = group;
    if (reserve) { return round.name + ' · ' + t('rounds.reserve'); }
    if (round.mode === 'classic') { return round.name; }
    return [round.name, round.categories.find(c => c.id === tile.categoryId).name,
      round.levels.find(l => l.id === tile.levelId).value].join(' · ');
  }

  transfer(destination: IQuestionGroup, copy: boolean): boolean {
    const source = this.group.questions;
    const picked = source.filter(q => this.selected.has(q.id));
    if (!picked.length || (!copy && source === destination.questions)) { return false; }
    if (destination.round.mode === 'classic' && !destination.reserve && picked.some(q => Rounds.problem(q, false))) {
      return false;
    }
    const transferred = copy ? picked.map(q => ({...structuredClone(q), id: uuid()})) : picked;
    for (const q of transferred) {
      if (!destination.reserve) { delete q.origin; }
      else if (!this.group.reserve) { q.origin = this.label(this.group); }
    }
    if (copy) {
      destination.questions.push(...transferred);
    } else {
      const rest: IStoredQuestion[] = source.filter(q => !this.selected.has(q.id));
      source.splice(0, source.length, ...rest);
      destination.questions.push(...picked);
    }
    this.selected.clear();
    return true;
  }
}
