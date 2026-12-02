import { NodeApiError } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { resources } from '../nodes/Ameise/resources';
import { apiErrorMessage, toNodeApiError } from '../nodes/Ameise/shared/apiError';
import { findOperation } from '../nodes/Ameise/shared/descriptions';
import { executeOperation } from '../nodes/Ameise/shared/execute';
import { createContext } from './helpers';

const node = {
	id: 'ameise',
	name: 'Ameise',
	type: 'n8n-nodes-ameise.ameise',
	typeVersion: 1,
	position: [0, 0] as [number, number],
	parameters: {},
};

/** Error as thrown by n8n's HTTP helper (axios error with the response body) */
function httpError(status: number, data: unknown) {
	return Object.assign(new Error(`Request failed with status code ${status}`), {
		name: 'AxiosError',
		response: { status, data },
	});
}

describe('API error messages', () => {
	it('builds the message from field errors and the top-level message', () => {
		expect(apiErrorMessage({ field: 'stateId', message: "This state isn't allowed" })).toBe(
			"stateId: This state isn't allowed",
		);
		expect(
			apiErrorMessage({
				message: 'Validation failed',
				errors: [{ field: 'companyName', message: 'This value is too short.' }],
			}),
		).toBe('Validation failed: companyName: This value is too short.');
		expect(apiErrorMessage([{ field: 'lineId', message: 'Unknown line' }])).toBe(
			'lineId: Unknown line',
		);
		expect(apiErrorMessage({ message: 'Access denied' })).toBe('Access denied');
		expect(apiErrorMessage(undefined)).toBeUndefined();
	});

	it('keeps the API response in message and description of the NodeApiError', () => {
		const body = { field: 'stateId', message: "This state isn't allowed for new contract." };
		const error = toNodeApiError(node, httpError(400, body));

		expect(error).toBeInstanceOf(NodeApiError);
		expect(error.message).toBe("stateId: This state isn't allowed for new contract. (HTTP 400)");
		expect(error.description).toContain('"field": "stateId"');
		expect(error.httpCode).toBe('400');
	});

	it('unwraps a NodeApiError created by the HTTP helper and reads JSON string bodies', () => {
		const body = JSON.stringify({
			message: 'Validation failed',
			errors: [{ field: 'companyName', message: 'This value is too short.' }],
		});
		const wrapped = new NodeApiError(node, httpError(422, body) as never);
		const error = toNodeApiError(node, wrapped);

		expect(error).not.toBe(wrapped);
		expect(error.message).toBe(
			'Validation failed: companyName: This value is too short. (HTTP 422)',
		);
		expect(error.description).toContain('This value is too short.');
	});

	it('falls back to the default NodeApiError without a response body', () => {
		const error = toNodeApiError(node, new Error('socket hang up'));
		expect(error).toBeInstanceOf(NodeApiError);
		expect(error.message).toContain('socket hang up');
	});

	it('reports the API error when an operation fails', async () => {
		const found = findOperation(resources, 'stocks', 'stocksContract', 'create');
		if (!found) throw new Error('operation not found');
		const { context } = createContext(
			{
				customerId: 1,
				companyId: 'cmp2',
				lineId: 'L001',
				policyNumber: '123',
				stateId: 'X',
				additionalFields: {},
			},
			() => {
				throw httpError(400, {
					field: 'stateId',
					message: "This state isn't allowed for new contract.",
				});
			},
		);

		await expect(
			executeOperation.call(context, found.resource, found.operation, 0),
		).rejects.toThrow("stateId: This state isn't allowed for new contract.");
	});
});
