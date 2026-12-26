/** Where the Whiteboard Quiz is: the current question and how far answers have been shown. */
export interface QuizFlow {
	/** Index of the current question; equal to the question count on the end screen. */
	pos: number;
	/** How many questions have had their answers revealed. */
	shown: number;
}

export const START: QuizFlow = { pos: 0, shown: 0 };

export const isDone = (f: QuizFlow, count: number) => f.pos >= count;

/** True when the current question's answer has been revealed. */
export const isRevealed = (f: QuizFlow) => f.pos < f.shown;

/**
 * Reveal the answer when hidden, otherwise move to the next question. Does
 * nothing once every question has been used.
 */
export function advance(f: QuizFlow, count: number): QuizFlow {
	if (isDone(f, count)) return f;
	if (isRevealed(f)) return { pos: f.pos + 1, shown: f.shown };
	return { pos: f.pos, shown: f.pos + 1 };
}

/**
 * Step back one question, never before the first. Going back does not unshow
 * answers, so an earlier question reopens with its answer visible; going
 * forward again returns to the furthest question reached, still hidden if its
 * answer was not revealed. From the end screen this reopens the last question.
 */
export function back(f: QuizFlow): QuizFlow {
	return { pos: Math.max(0, f.pos - 1), shown: f.shown };
}

/** Adjust for the question at `index` being taken out of the quiz. */
export function drop(f: QuizFlow, index: number): QuizFlow {
	return {
		pos: index < f.pos ? f.pos - 1 : f.pos,
		shown: index < f.shown ? f.shown - 1 : f.shown
	};
}

/** Keyboard shortcuts for the quiz. */
export function quizKey(key: string): 'next' | 'back' | 'fullscreen' | null {
	if (key === ' ' || key === 'ArrowRight' || key === 'PageDown') return 'next';
	if (key === 'ArrowLeft' || key === 'Backspace' || key === 'PageUp') return 'back';
	if (key === 'f' || key === 'F') return 'fullscreen';
	return null;
}
