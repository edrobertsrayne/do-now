import { getBank, openClass } from '#lib/server/app.ts';
import { quizOrder, quizQuestions } from '#lib/quiz.ts';
import { withoutMuted } from '#lib/mute.ts';
import { mute } from '#lib/server/mute.ts';

export function load({ params, url }: { params: { code: string }; url: URL }) {
	const { code, doc } = openClass(params.code);
	const bank = getBank(doc.course);
	const questions = quizQuestions(
		withoutMuted(bank, doc.muted),
		doc.state,
		url.searchParams.getAll('topic')
	);
	return { code, questions: quizOrder(questions) };
}

export const actions = { mute };
