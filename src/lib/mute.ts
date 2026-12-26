import { DEFAULT_CONFIG, removeItem, replaceItem } from './scheduler.ts';
import type { Bank, ClassDoc, Question, Skill } from './types.ts';

/** The bank as one class sees it: muted questions removed, every skill kept. */
export function withoutMuted(bank: Bank, muted: string[] = []): Bank {
	if (muted.length === 0) return bank;
	const hidden = new Set(muted);
	return {
		skills: bank.skills.map((s) => ({
			...s,
			questions: s.questions.filter((q) => !hidden.has(q.id))
		}))
	};
}

export function findQuestion(
	bank: Bank,
	id: string
): { skill: Skill; question: Question } | undefined {
	for (const skill of bank.skills) {
		const question = skill.questions.find((q) => q.id === id);
		if (question) return { skill, question };
	}
	return undefined;
}

/**
 * Mute a question for a class. If it is in the current Do Now it is swapped for
 * another, or dropped when there is nothing to swap in.
 */
export function muteQuestion(bank: Bank, doc: ClassDoc, questionId: string): ClassDoc {
	const muted = [...new Set([...(doc.muted ?? []), questionId])];
	const { doNow, state } = doc;
	const index = doNow?.items.findIndex((it) => it.question.id === questionId) ?? -1;
	if (!doNow || index < 0) return { ...doc, muted };
	const config = { ...DEFAULT_CONFIG, size: doc.size };
	const result =
		replaceItem(withoutMuted(bank, muted), state, doNow, index, config) ??
		removeItem(state, doNow, index);
	return { ...doc, ...result, muted };
}

export function unmuteQuestion(doc: ClassDoc, questionId: string): ClassDoc {
	return { ...doc, muted: (doc.muted ?? []).filter((id) => id !== questionId) };
}
