import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (text: string) => createHash('sha256').update(text).digest();

/** True when an HTTP Basic `Authorization` header carries the password; any username will do. */
export function passwordMatches(header: string | null, password: string): boolean {
	const encoded = /^Basic (.+)$/i.exec(header ?? '')?.[1];
	if (!encoded) return false;
	const decoded = Buffer.from(encoded, 'base64').toString('utf8');
	const colon = decoded.indexOf(':');
	return colon >= 0 && timingSafeEqual(digest(decoded.slice(colon + 1)), digest(password));
}
