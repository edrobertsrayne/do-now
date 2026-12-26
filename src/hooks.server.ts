import type { Handle } from '@sveltejs/kit/hooks';
import { passwordMatches } from '#lib/server/reviewAuth.ts';

/** `/review` is for the bank's maintainer: off unless REVIEW_PASSWORD is set, then password only. */
export const handle: Handle = ({ event, resolve }) => {
	if (event.route.id !== '/review') return resolve(event);
	const password = process.env.REVIEW_PASSWORD;
	if (!password) return new Response('Not found', { status: 404 });
	if (!passwordMatches(event.request.headers.get('authorization'), password)) {
		return new Response('Password required', {
			status: 401,
			headers: { 'www-authenticate': 'Basic realm="Question review", charset="UTF-8"' }
		});
	}
	return resolve(event);
};
