import {Component, HostBinding, inject} from '@angular/core';
import {GameService} from '../../../services/game.service';
import {IQuestion, MediaHelper} from '../../../../../../shared/shared';
import {MediaKindHelper} from '../../../helper/media-kind.helper';

/**
 * Master only: a small, read-only view of the question that comes next, like the presenter view of a slide show.
 * It never reaches the screens. Folded, it is one line; unfolded, it also lists the answer options. The choice is
 * remembered on this device.
 */
@Component({
  selector: 'app-next-question-preview',
  templateUrl: './next-question-preview.component.html',
  styleUrls: ['./next-question-preview.component.css'],
  standalone: false
})
export class NextQuestionPreviewComponent {
  public static readonly EXPANDED_STORAGE_KEY = 'buzzerbox.nextQuestionPreview.expanded';

  private readonly game = inject(GameService);
  public expanded = NextQuestionPreviewComponent.readExpanded();

  @HostBinding('class.expanded') get isExpanded(): boolean {
    return this.expanded;
  }

  /**
   * The question after the current one; on the welcome screen the first one; null after the last
   */
  public getNextQuestion(): IQuestion | null {
    const index = this.getNextIndex();
    return index == null ? null : this.game.getQuestions()?.[index] ?? null;
  }

  /**
   * The next question's number, counted from 1
   */
  public getNextNumber(): number {
    return (this.getNextIndex() ?? 0) + 1;
  }

  public getTotal(): number {
    return this.game.getQuestions()?.length ?? 0;
  }

  public getPointsLabel(question: IQuestion): string | null {
    // like the question pane: only shown if some question in the game is not worth the default 1
    if (!this.game.hasCustomQuestionPoints()) {
      return null;
    }
    const points = GameService.getQuestionPoints(question);
    return points === 1 ? '1 Punkt' : `${points} Punkte`;
  }

  /**
   * The image that stands for the question's media: the image itself, a slideshow's first image, or for a video the
   * video (its first frame); null for audio, which only gets its icon
   */
  public getThumbnail(question: IQuestion): {kind: 'image' | 'video', src: string} | null {
    const media = question.mediaDetails;
    if (!media) {
      return null;
    }
    if (MediaHelper.isSlideshow(media)) {
      return {kind: 'image', src: media.slides[0]};
    }
    if (MediaHelper.isVideo(media)) {
      // a moment in, since the very first frame is often black
      return {kind: 'video', src: media.fileSrc + '#t=0.5'};
    }
    return !MediaKindHelper.isAudio(media) && media.fileSrc ? {kind: 'image', src: media.fileSrc} : null;
  }

  public getMediaIcon(question: IQuestion): string {
    return MediaKindHelper.getIcon(question.mediaDetails);
  }

  public getMediaName(question: IQuestion): string {
    return MediaKindHelper.getName(question.mediaDetails);
  }

  public getSlideCount(question: IQuestion): number {
    return question.mediaDetails?.slides?.length ?? 0;
  }

  public getAnswerLetter(index: number): string {
    return String.fromCharCode('A'.charCodeAt(0) + index);
  }

  public toggle(): void {
    this.expanded = !this.expanded;
    try {
      localStorage.setItem(NextQuestionPreviewComponent.EXPANDED_STORAGE_KEY, String(this.expanded));
    } catch {
      // the browser may not allow storage; the preview then starts folded
    }
  }

  private getNextIndex(): number | null {
    const total = this.getTotal();
    const index = this.game.isWelcome() ? 0 : this.game.getCurrentQuestionNumber() + 1;
    return index < total ? index : null;
  }

  private static readExpanded(): boolean {
    try {
      const stored = localStorage.getItem(NextQuestionPreviewComponent.EXPANDED_STORAGE_KEY);
      if (stored != null) {
        return stored === 'true';
      }
    } catch {
      // see toggle()
    }
    // folded until the master opens it
    return false;
  }
}
