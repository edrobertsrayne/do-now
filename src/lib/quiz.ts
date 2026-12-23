import { topicColour, topicColours } from './palette.ts';
import { shuffled } from './scheduler.ts';
import type { Bank, ClassState } from './types.ts';

/** A question ready for the Whiteboard Quiz, with the labels and colours the card needs. */
export interface QuizQuestion {
	id: string;
	skillId: string;
	prompt: string;
	answer: string;
	topic: string;
	/** Skill title. */
	skill: string;
	dot: string;
	tint: string;
	ink: string;
}

/**
 * Questions for the chosen topics among a class's taught skills, in bank order.
 * Drafts are included, matching Do Now behaviour. Taught skills are the keys of
 * `state.skills`, checked against the bank so stale ids drop out; topics match
 * exactly and case-sensitively.
 */
export function quizQuestions(bank: Bank, state: ClassState, topics: string[]): QuizQuestion[] {
	const chosen = new Set(topics);
	const colours = topicColours(bank.skills);
	const questions: QuizQuestion[] = [];
	for (const skill of bank.skills) {
		if (!Object.hasOwn(state.skills, skill.id)) continue;
		if (!chosen.has(skill.topic)) continue;
		const colour = colours.get(skill.topic) ?? topicColour(0);
		for (const question of skill.questions) {
			questions.push({
				id: question.id,
				skillId: skill.id,
				prompt: question.prompt,
				answer: question.answer,
				topic: skill.topic,
				skill: skill.title,
				dot: colour.dot,
				tint: colour.tint,
				ink: colour.ink
			});
		}
	}
	return questions;
}

/**
 * Shuffle questions so every skill with unused questions appears once in a round
 * before any skill repeats. Rounds continue with the skills that still have
 * questions left, so uneven banks finish with the longest skill. Each question
 * appears exactly once and the input is not mutated. Call again on the same
 * questions for a fresh shuffle; reaching the end of the returned array means
 * every question has been used.
 */
export function quizOrder<T extends { skillId: string }>(
	questions: T[],
	rng: () => number = Math.random
): T[] {
	const groups = new Map<string, T[]>();
	for (const question of questions) {
		const group = groups.get(question.skillId);
		if (group) group.push(question);
		else groups.set(question.skillId, [question]);
	}
	const pools = [...groups.values()].map((group) => shuffled(group, rng));
	const longest = pools.reduce((max, pool) => Math.max(max, pool.length), 0);
	const ordered: T[] = [];
	for (let round = 0; round < longest; round++) {
		const active = pools.filter((pool) => pool.length > round);
		for (const pool of shuffled(active, rng)) {
			const question = pool[round];
			if (question !== undefined) ordered.push(question);
		}
	}
	return ordered;
}
