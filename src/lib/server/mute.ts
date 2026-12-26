import { fail } from '@sveltejs/kit';
import { findQuestion, muteQuestion, unmuteQuestion } from '../mute.ts';
import { getBank, getStore, openClass } from './app.ts';
import { formString } from './form.ts';

type Event = { params: { code: string }; request: Request };

/** Mute a question for this class and flag it for review. */
export async function mute({ params, request }: Event) {
	const id = formString(await request.formData(), 'question');
	const { code, doc } = openClass(params.code);
	const bank = getBank(doc.course);
	if (!findQuestion(bank, id)) return fail(400, { message: 'There is no such question to mute.' });
	getStore().save(code, muteQuestion(bank, doc, id));
	getStore().flag({ course: doc.course, questionId: id, classCode: code });
}

/** Undo a mute, withdrawing this class's flag. */
export async function unmute({ params, request }: Event) {
	const id = formString(await request.formData(), 'question');
	const { code, doc } = openClass(params.code);
	getStore().save(code, unmuteQuestion(doc, id));
	getStore().unflag({ course: doc.course, questionId: id, classCode: code });
}
