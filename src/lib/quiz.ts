import type { Bank, ClassState, Question, Skill } from './types.ts';

/** One card in a whiteboard quiz shuffle: a question with its skill and topic. */
export interface QuizItem {
	skillId: string;
	topic: string;
	/** Skill title. */
	skill: string;
	question: Question;
}

/** Where the quiz is at: question `index` with the answer hidden (`revealed` false) or shown, or exhausted. */
export interface QuizStep {
	index: number;
	revealed: boolean;
	exhausted: boolean;
}

/** Fisher-Yates shuffle into a new array. */
function shuffled<T>(items: readonly T[], rng: () => number): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[out[i], out[j]] = [out[j] as T, out[i] as T];
	}
	return out;
}

/**
 * Taught skills in the chosen topics, in bank order. A topic that is missing or
 * not in the bank simply matches nothing, so bad address parameters never throw.
 */
export function quizSkills(bank: Bank, state: ClassState, topics: readonly string[]): Skill[] {
	const chosen = new Set(topics);
	return bank.skills.filter((s) => Object.hasOwn(state.skills, s.id) && chosen.has(s.topic));
}

/**
 * Order every question of the chosen skills into one open-ended shuffle.
 *
 * Each round contains every skill that still has questions, once, in random
 * order, so every skill comes up once before any skill repeats. Questions are
 * drawn in random order within each skill, and no question repeats within a
 * shuffle. Skills with no questions are skipped. Draft questions are included,
 * as in Do Nows. `rng` returns [0, 1); inject a seeded one for reproducible output.
 */
export function buildQuizDeck(
	skills: readonly Skill[],
	rng: () => number = Math.random
): QuizItem[] {
	const pools = skills
		.filter((s) => s.questions.length > 0)
		.map((skill) => ({ skill, questions: shuffled(skill.questions, rng) }));
	const deck: QuizItem[] = [];
	while (pools.some((p) => p.questions.length > 0)) {
		for (const pool of shuffled(
			pools.filter((p) => p.questions.length > 0),
			rng
		)) {
			const question = pool.questions.shift();
			if (!question) continue;
			deck.push({
				skillId: pool.skill.id,
				topic: pool.skill.topic,
				skill: pool.skill.title,
				question
			});
		}
	}
	return deck;
}

/**
 * Step model for the quiz page: step 2i shows question i, step 2i+1 shows its
 * answer, and step 2*count is the exhausted screen. Space advances one step
 * (reveal, then next question); Back retreats one step.
 */
export function quizStep(step: number, count: number): QuizStep {
	const s = Math.max(0, step);
	if (s >= count * 2) return { index: count, revealed: false, exhausted: true };
	return { index: Math.floor(s / 2), revealed: s % 2 === 1, exhausted: false };
}

export function nextQuizStep(step: number, count: number): number {
	return Math.min(step + 1, count * 2);
}

export function prevQuizStep(step: number): number {
	return Math.max(step - 1, 0);
}
