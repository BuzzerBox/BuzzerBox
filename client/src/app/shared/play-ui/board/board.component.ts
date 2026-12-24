import {Component, Input, OnChanges} from '@angular/core';
import {GameService} from '../../../services/game.service';
import {BOARD_COLUMNS, BOARD_ROWS, EPacketTypes, IBoardProgress, IJeopardyRound, ITile, pageCount} from '../../../../../../shared/shared';

@Component({
  selector: 'app-board',
  templateUrl: './board.component.html',
  styleUrls: ['./board.component.css'],
  standalone: false
})
export class BoardComponent implements OnChanges {
  @Input() isMaster = false;
  @Input() round: IJeopardyRound;
  @Input() progress: IBoardProgress;
  columns: IJeopardyRound['categories'] = [];
  rows: {tile: ITile, label: string, value: number, used: boolean}[][] = [];
  selected?: {tile: ITile, label: string};
  pages = 1;

  constructor(public game: GameService) {}

  ngOnChanges(): void {
    this.selected = undefined;
    const {boardPage, usedTileIds} = this.progress;
    const {categories, levels, tiles} = this.round;
    this.pages = pageCount(this.round);
    const across = Math.ceil(categories.length / BOARD_COLUMNS);
    const x = (boardPage % across) * BOARD_COLUMNS;
    const y = Math.floor(boardPage / across) * BOARD_ROWS;
    this.columns = categories.slice(x, x + BOARD_COLUMNS);
    const used = new Set(usedTileIds);
    this.rows = levels.slice(y, y + BOARD_ROWS).map(level => this.columns.map(category => {
      const tile = tiles.find(t => t.categoryId === category.id && t.levelId === level.id);
      return {tile, value: level.value, label: category.name + ' ' + level.value, used: used.has(tile.id)};
    }));
  }

  get picker(): string { return this.game.findTeam(this.progress.pickingTeamId)?.name; }

  pick(teamId: string): void {
    this.game.boardCommand({packetType: EPacketTypes.SET_PICKING_TEAM, teamId});
  }

  page(delta: number): void {
    this.game.boardCommand({packetType: EPacketTypes.SET_BOARD_PAGE, page: this.progress.boardPage + delta});
  }

  open(): void {
    if (this.selected) {
      this.game.boardCommand({packetType: EPacketTypes.SELECT_QUESTION, tileId: this.selected.tile.id});
    }
  }
}
