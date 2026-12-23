import { getBank, openClass } from '#lib/server/app.ts';
import { topicColours } from '#lib/palette.ts';
import { buildQuizDeck, quizSkills } from '#lib/quiz.ts';

export function load({ params, url }: { params: { code: string }; url: URL }) {
	const { code, doc } = openClass(params.code);
	const bank = getBank(doc.course);
	const topics = url.searchParams.getAll('topics').filter((t) => t.trim() !== '');
	const skills = quizSkills(bank, doc.state, topics);
	const deck = buildQuizDeck(skills);
	const colours = topicColours(bank.skills);
	return {
		code,
		topics,
		items: deck.map((it, i) => {
			const colour = colours.get(it.topic);
			return {
				n: i + 1,
				prompt: it.question.prompt,
				answer: it.question.answer,
				topic: it.topic,
				skill: it.skill,
				dot: colour?.dot ?? '#5B4BC4',
				tint: colour?.tint ?? '#ECE8FB',
				ink: colour?.ink ?? '#3B2F86'
			};
		})
	};
}
