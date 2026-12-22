import {IScoring, TDoubleAnswerScoring, TWrongAnswerScoring} from '../interfaces/IScoring';
import {EGradeResults} from '../enums/EGradeResults';

export class ScoringHelper {
    public static readonly DOUBLE_ANSWER_SCORINGS: TDoubleAnswerScoring[] = ['none', 'plusOne', 'double'];
    public static readonly WRONG_ANSWER_SCORINGS: TWrongAnswerScoring[] = ['questionPoints', 'one', 'none'];
    /**
     * How a game made in the editor starts: no double grade and no deduction. Games saved without a scoring keep the
     * one from before, see complete().
     */
    public static readonly NEW_GAME_SCORING: IScoring = {doubleAnswer: 'none', wrongAnswer: 'none', lockAfterWrongAnswer: false};

    private constructor() {
    }

    /**
     * Fills in the settings a game lacks, e.g. one saved before they existed, with the scoring from before
     */
    public static complete(scoring: Partial<IScoring> | undefined): IScoring {
        return {
            doubleAnswer: scoring?.doubleAnswer ?? 'double',
            wrongAnswer: scoring?.wrongAnswer ?? 'questionPoints',
            lockAfterWrongAnswer: scoring?.lockAfterWrongAnswer === true
        };
    }

    /**
     * Whether it only has known settings, e.g. when a game version is saved
     */
    public static isValid(scoring: unknown): scoring is Partial<IScoring> {
        if (typeof scoring !== 'object' || scoring == null || Array.isArray(scoring)) {
            return false;
        }
        const {doubleAnswer, wrongAnswer, lockAfterWrongAnswer, ...rest} = scoring as Record<string, unknown>;
        return Object.keys(rest).length === 0
            && (doubleAnswer === undefined || this.DOUBLE_ANSWER_SCORINGS.includes(doubleAnswer as TDoubleAnswerScoring))
            && (lockAfterWrongAnswer === undefined || typeof lockAfterWrongAnswer === 'boolean')
            && (wrongAnswer === undefined || this.WRONG_ANSWER_SCORINGS.includes(wrongAnswer as TWrongAnswerScoring));
    }

    /**
     * Whether both score the same, filling in missing settings as complete() does
     */
    public static isSame(a: Partial<IScoring> | undefined, b: Partial<IScoring> | undefined): boolean {
        const completeA = this.complete(a);
        const completeB = this.complete(b);
        return completeA.doubleAnswer === completeB.doubleAnswer && completeA.wrongAnswer === completeB.wrongAnswer
            && completeA.lockAfterWrongAnswer === completeB.lockAfterWrongAnswer;
    }

    public static isAllowed(result: EGradeResults, scoring: Partial<IScoring> | undefined): boolean {
        return result !== EGradeResults.DOUBLE || this.complete(scoring).doubleAnswer !== 'none';
    }

    /**
     * What a grade adds to the team's points, for a question worth questionPoints; negative for a wrong answer that
     * costs points
     */
    public static getPointsChange(result: EGradeResults, questionPoints: number, scoring: Partial<IScoring> | undefined): number {
        const complete = this.complete(scoring);
        switch (result) {
            case EGradeResults.DOUBLE:
                return complete.doubleAnswer === 'plusOne' ? questionPoints + 1 : 2 * questionPoints;
            case EGradeResults.WRONG:
                switch (complete.wrongAnswer) {
                    case 'none':
                        return 0;
                    case 'one':
                        return -1;
                    default:
                        return -questionPoints;
                }
            default:
                return questionPoints;
        }
    }
}
