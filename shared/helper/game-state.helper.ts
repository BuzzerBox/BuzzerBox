import {IAnswer, IAnswerSetStatePacket, IGameState, IGradeAnswerPacket, IMarkTeamPacket, IQuestion, ISetupPacket} from "../interfaces";
import {EGradeResults} from "../enums/EGradeResults";
import {EAnswerStates} from "../enums/EAnswerStates";
import {ScoringHelper} from "./scoring.helper";

/**
 * Keeps the progress within the current question (marked teams, logged in and activated answers) in the game state, so
 * screens and masters that (re)connect can show it again.
 */
export class GameStateHelper {
    private constructor() {
        // hide public constructor
    }

    /**
     * Answers travel as JSON, so they are compared by content, not by reference
     */
    public static isSameAnswer(a: IAnswer, b: IAnswer): boolean {
        return a.text === b.text && a.isCorrect === b.isCorrect;
    }

    /**
     * What a game's setup adds to its state, the same on the server and the master: the theme, the scoring of the
     * game's version (a continued state keeps its own if the setup has none), the welcome screen of a new play (a
     * continued one is where it was) and the game's name
     */
    public static applySetup(gameState: IGameState,
                             setup: Pick<ISetupPacket, 'currentGameState' | 'isNewState' | 'storage' | 'themeId' | 'customTheme' | 'scoring'>): void {
        if (setup.themeId) {
            gameState.themeId = setup.themeId;
            if (setup.customTheme) {
                gameState.customTheme = setup.customTheme;
            } else {
                delete gameState.customTheme;
            }
        }
        gameState.scoring = ScoringHelper.complete(setup.scoring ?? gameState.scoring);
        const board = gameState.roundProgress?.find(r => r.roundId === gameState.currentRoundId)?.mode === 'jeopardy';
        gameState.lockedOutTeamIds = (board ? gameState.oneTryPerTile : gameState.scoring.lockAfterWrongAnswer) && Array.isArray(gameState.lockedOutTeamIds)
            ? [...new Set(gameState.lockedOutTeamIds)] : [];
        if (setup.isNewState && setup.currentGameState == null) {
            gameState.welcome = true;
        }
        if (setup.storage?.gameName) {
            gameState.gameName = setup.storage.gameName;
        }
    }

    /**
     * Marking or unmarking a team ends the graded answer, see IGameState.gradedTeamId
     */
    public static applyMarkTeam(gameState: IGameState, packet: IMarkTeamPacket): void {
        delete gameState.gradedTeamId;
        const marked = (gameState.markedTeamIds ?? []).filter(id => id !== packet.teamId);
        if (packet.unmarkAll) {
            gameState.markedTeamIds = [];
        } else {
            gameState.markedTeamIds = packet.mark ? [...marked, packet.teamId] : marked;
        }
    }

    public static applyAnswerState(gameState: IGameState, packet: IAnswerSetStatePacket): void {
        const loggedAnswers = (gameState.loggedAnswers ?? []).filter(a => !this.isSameAnswer(a, packet.answer));
        const activatedAnswers = gameState.activatedAnswers ?? [];
        if (packet.state === EAnswerStates.LOG_IN) {
            loggedAnswers.push(packet.answer);
        } else if (packet.state === EAnswerStates.ACTIVATE && !activatedAnswers.some(a => this.isSameAnswer(a, packet.answer))) {
            gameState.activatedAnswers = [...activatedAnswers, packet.answer];
        }
        gameState.loggedAnswers = loggedAnswers;
    }

    /**
     * A correct or double answer of a marked team is graded; a wrong one unmarks the team anyway
     */
    public static applyGrade(gameState: IGameState, packet: IGradeAnswerPacket): void {
        if (packet.result !== EGradeResults.WRONG && (gameState.markedTeamIds ?? []).includes(packet.teamId)) {
            gameState.gradedTeamId = packet.teamId;
        } else {
            delete gameState.gradedTeamId;
        }
    }

    public static isAnswerGraded(gameState: IGameState | null | undefined, teamId: string): boolean {
        return gameState?.gradedTeamId != null && gameState.gradedTeamId === teamId;
    }

    /**
     * Forgets the progress within the question, e.g. when switching to another one
     */
    public static resetQuestionProgress(gameState: IGameState): void {
        gameState.lockedOutTeamIds = [];
        gameState.markedTeamIds = [];
        gameState.loggedAnswers = [];
        gameState.activatedAnswers = [];
        delete gameState.gradedTeamId;
    }

    /**
     * The correct answer options of a question that shows them; one without answer options has none
     */
    public static getCorrectAnswers(question: IQuestion | null | undefined): IAnswer[] {
        return question?.show ? (question.answers ?? []).filter(a => a.isCorrect) : [];
    }

    /**
     * A question with several correct answer options goes on after a correct answer whose option the master picked,
     * until all of them are found
     */
    public static isMultiAnswerQuestion(question: IQuestion | null | undefined): boolean {
        return this.getCorrectAnswers(question).length > 1;
    }

    /**
     * How many of the question's correct answers were revealed
     */
    public static countFoundCorrectAnswers(gameState: IGameState, question: IQuestion | null | undefined): number {
        return this.getCorrectAnswers(question)
            .filter(c => (gameState?.activatedAnswers ?? []).some(a => this.isSameAnswer(a, c))).length;
    }

    public static areAllCorrectAnswersActivated(gameState: IGameState, question: IQuestion): boolean {
        const correctAnswers = (question?.answers ?? []).filter(a => a.isCorrect);
        return correctAnswers.length > 0
            && correctAnswers.every(c => (gameState.activatedAnswers ?? []).some(a => this.isSameAnswer(a, c)));
    }
}
