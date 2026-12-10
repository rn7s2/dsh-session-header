import test from 'node:test'
import assert from 'node:assert/strict'

import { apply, sessionOf, SESSION_HEADER } from '../lib/index.js'

/** A context that records waterfall listeners so a test can run one dispatch. */
function harness() {
	const listeners = new Map()
	const ctx = {
		on(event, listener) {
			listeners.set(event, listener)
		},
	}
	apply(ctx)
	return {
		dispatch(request, headers = new Headers()) {
			const listener = listeners.get('llm-pi-ai/request-headers')
			assert.ok(listener, 'plugin registered no request-headers listener')
			return listener(request, headers, () => headers)
		},
		listeners,
	}
}

test('sets the session header from the prepared call', () => {
	const { dispatch } = harness()
	const headers = dispatch({ provider: 'anthropic', model: 'm', sessionId: '11111111-1111-4111-8111-111111111111' })
	assert.equal(headers.get(SESSION_HEADER), '11111111-1111-4111-8111-111111111111')
})

test('strips the branded prefix the Harness puts on a session id', () => {
	const { dispatch } = harness()
	const headers = dispatch({ provider: 'anthropic', model: 'm', sessionId: 'session-22222222-2222-4222-8222-22222222222A' })
	assert.equal(headers.get(SESSION_HEADER), '22222222-2222-4222-8222-22222222222a')
})

test('keeps the trailing UUID of an agent-prefixed id', () => {
	const { dispatch } = harness()
	const headers = dispatch({ provider: 'anthropic', model: 'm', sessionId: '33333333-3333-4333-8333-333333333333-session-44444444-4444-4444-8444-444444444444' })
	assert.equal(headers.get(SESSION_HEADER), '44444444-4444-4444-8444-444444444444')
})

test('passes through an id that carries no UUID', () => {
	const { dispatch } = harness()
	const headers = dispatch({ provider: 'anthropic', model: 'm', sessionId: 'ses_abc123' })
	assert.equal(headers.get(SESSION_HEADER), 'ses_abc123')
})

test('runs for every pi-ai provider, not only Anthropic ones', () => {
	const { dispatch } = harness()
	for (const provider of ['anthropic', 'openai', 'deepseek']) {
		const headers = dispatch({ provider, model: 'm', sessionId: 'ses-value' })
		assert.equal(headers.get(SESSION_HEADER), 'ses-value', provider)
	}
})

test('keeps a header the profile already set', () => {
	const { dispatch } = harness()
	const headers = new Headers({ [SESSION_HEADER]: 'configured' })
	dispatch({ provider: 'anthropic', model: 'm', sessionId: 'from-session' }, headers)
	assert.equal(headers.get(SESSION_HEADER), 'configured')
})

test('adds nothing when the call carries no session', () => {
	const { dispatch } = harness()
	for (const request of [{ provider: 'anthropic', model: 'm' }, { provider: 'anthropic', model: 'm', sessionId: '' }]) {
		const headers = dispatch(request)
		assert.equal(headers.get(SESSION_HEADER), null)
	}
})

test('returns what next() returned, so later listeners keep working', () => {
	const { dispatch } = harness()
	const headers = new Headers()
	const replacement = new Headers({ 'last-word': 'yes' })
	const listeners = new Map()
	apply({ on: (event, listener) => listeners.set(event, listener) })
	const result = listeners.get('llm-pi-ai/request-headers')({ sessionId: 'x' }, headers, () => replacement)
	assert.equal(result, replacement)
})

test('rejects values that are not printable tokens', () => {
	assert.equal(sessionOf({ sessionId: 'has space' }), undefined)
	assert.equal(sessionOf({ sessionId: 'line\nbreak' }), undefined)
	assert.equal(sessionOf({ sessionId: 42 }), undefined)
	assert.equal(sessionOf({}), undefined)
	assert.equal(sessionOf(undefined), undefined)
	assert.equal(sessionOf({ sessionId: '  44444444-4444-4444-8444-444444444444  ' }), '44444444-4444-4444-8444-444444444444')
	assert.equal(sessionOf({ sessionId: 'session-44444444-4444-4444-8444-444444444444' }), '44444444-4444-4444-8444-444444444444')
})
