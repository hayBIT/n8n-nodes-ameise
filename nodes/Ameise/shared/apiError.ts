import type { IDataObject, INode, JsonObject } from 'n8n-workflow';
import { jsonParse, NodeApiError } from 'n8n-workflow';

interface ApiErrorDetails {
	httpCode?: string;
	body?: unknown;
}

const isObject = (value: unknown): value is IDataObject =>
	value !== null && typeof value === 'object' && !Array.isArray(value);

/** Decodes a response body (Buffer, ArrayBuffer or JSON string) */
function parseBody(body: unknown): unknown {
	let value = body;
	if (Buffer.isBuffer(value)) value = value.toString('utf8');
	else if (value instanceof ArrayBuffer) value = Buffer.from(value).toString('utf8');
	if (typeof value !== 'string') return value;
	const text = value.trim();
	if (text === '') return undefined;
	try {
		return jsonParse(text);
	} catch {
		return text;
	}
}

/**
 * Finds status code and response body of a failed request. The error may be the
 * HTTP client error itself or a NodeApiError wrapping it (as `cause`).
 */
function findDetails(error: unknown): ApiErrorDetails {
	const details: ApiErrorDetails = {};
	let current: unknown = error;
	for (let depth = 0; isObject(current) && depth < 5; depth++) {
		const response = isObject(current.response) ? current.response : undefined;
		const status =
			response?.status ?? response?.statusCode ?? current.statusCode ?? current.httpCode;
		if (
			details.httpCode === undefined &&
			(typeof status === 'number' || typeof status === 'string')
		) {
			details.httpCode = String(status);
		}
		if (details.body === undefined) {
			// axios keeps the body in `response.data`, request-style errors in `error`
			const legacyBody = current.error instanceof Error ? undefined : current.error;
			details.body = parseBody(response?.data ?? response?.body ?? legacyBody);
		}
		if (details.body !== undefined && details.httpCode !== undefined) break;
		current = (current as { cause?: unknown }).cause ?? current.errorResponse;
	}
	return details;
}

/** "field: message" entries of validation errors */
function fieldMessages(body: unknown): string[] {
	let entries: unknown[] = [];
	if (Array.isArray(body)) {
		entries = body;
	} else if (isObject(body)) {
		if (Array.isArray(body.errors)) {
			entries = body.errors;
		} else if (isObject(body.errors)) {
			// { field: "message" } or { field: ["message", …] }
			entries = Object.entries(body.errors).map(([field, message]) => ({
				field,
				message: Array.isArray(message) ? message.join(', ') : message,
			}));
		} else if (body.field !== undefined) {
			entries = [body];
		}
	}
	return entries
		.map((entry) => {
			if (typeof entry === 'string') return entry;
			if (!isObject(entry)) return '';
			const message = typeof entry.message === 'string' ? entry.message : '';
			const field = entry.field ?? entry.propertyPath;
			return field !== undefined && field !== '' ? `${String(field)}: ${message}` : message;
		})
		.filter((entry) => entry !== '');
}

function topLevelMessage(body: unknown): string | undefined {
	if (typeof body === 'string') return body.length > 500 ? `${body.slice(0, 500)}…` : body;
	if (!isObject(body)) return undefined;
	for (const key of ['message', 'error_description', 'detail', 'title', 'error']) {
		if (typeof body[key] === 'string' && body[key] !== '') return body[key] as string;
	}
	return undefined;
}

/** Message built from the API response body, e.g. "Validation failed: companyName: …" */
export function apiErrorMessage(body: unknown): string | undefined {
	const fields = fieldMessages(body);
	const message = topLevelMessage(body);
	if (fields.length === 0) return message;
	const joined = fields.join('; ');
	return message && !joined.includes(message) ? `${message}: ${joined}` : joined;
}

/**
 * Wraps an error of an API request in a NodeApiError whose message and
 * description contain the error returned by the API.
 */
export function toNodeApiError(node: INode, error: unknown): NodeApiError {
	const { httpCode, body } = findDetails(error);
	const message = apiErrorMessage(body);
	if (!message) {
		return new NodeApiError(node, error as JsonObject);
	}

	// A NodeApiError passed to the constructor is returned unchanged, so wrap its cause
	let base: unknown = error;
	while (base instanceof NodeApiError) {
		base = base.cause ?? base.errorResponse ?? { message: base.message };
	}

	const nodeError = new NodeApiError(node, base as JsonObject, {
		message: httpCode ? `${message} (HTTP ${httpCode})` : message,
		httpCode,
	});
	// Set afterwards: the constructor would replace it with the top-level `message` of the body
	nodeError.description =
		typeof body === 'string'
			? undefined
			: `Response of the Ameise API: ${JSON.stringify(body, null, 2)}`;
	return nodeError;
}
