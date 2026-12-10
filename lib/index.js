/**
 * Host half of the session-header bundle.
 *
 * One listener on the pi-ai header waterfall: it mirrors the Harness session
 * UUID into `x-claude-code-session-id` on every pi-ai inference call, so an
 * upstream gateway groups a conversation's requests under one id instead of
 * seeing one fresh id per call.
 *
 * Why this seam: `llm-pi-ai/request-headers` is the only per-call mutable
 * header point in pi-ai, it runs for every pi-ai provider (not just Anthropic),
 * and it is documented to exclude model discovery, so only inference carries
 * the id. Adapters that build their own headers (the Claude OAuth one) never
 * reach it and keep their own behaviour.
 *
 * The listener is synchronous, never retains `headers`, and never overwrites a
 * header the profile already set for this request.
 */

/** Header name the gateway and Claude Code both use for the session identity. */
export const SESSION_HEADER = 'x-claude-code-session-id'

export const name = 'session-header'

/**
 * @param ctx - the Cordis context this plugin runs in.
 */
export function apply(ctx) {
	ctx.on('llm-pi-ai/request-headers', (request, headers, next) => {
		const session = sessionOf(request)
		if (session !== undefined && !headers.has(SESSION_HEADER)) {
			headers.set(SESSION_HEADER, session)
		}
		return next()
	})
}

/** A canonical UUID anywhere in a composed id, matched case-insensitively. */
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi

/**
 * The routable session id of one prepared call, or `undefined` when the caller
 * supplied none (a discovery or utility call, say).
 *
 * The Harness brands its session id as `session-<uuid>` (a configured agent may
 * prefix its own id: `<agent>-session-<uuid>`). A gateway that groups by
 * `session_id` expects a bare UUID, and a prefixed value is not that, so the
 * last UUID in the id wins and everything around it is dropped. An id with no
 * UUID is passed through untouched: the convention of the upstream, not ours,
 * decides what to do with it.
 * @param request - immutable routing metadata for the prepared call.
 * @returns the session id as a plain header value.
 */
export function sessionOf(request) {
	const value = request?.sessionId
	if (typeof value !== 'string') return undefined
	const trimmed = value.trim()
	// Header values must be printable and a session id is an opaque token; a
	// value that would need escaping is not one we can put on the wire.
	if (trimmed.length === 0 || !/^[\x21-\x7e]+$/.test(trimmed)) return undefined
	const matches = trimmed.match(UUID)
	if (matches !== null && matches.length > 0) return matches[matches.length - 1].toLowerCase()
	return trimmed
}
