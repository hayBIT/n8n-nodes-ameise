import { describe, expect, it } from 'vitest';
import { resources } from '../nodes/Ameise/resources';
import { findOperation } from '../nodes/Ameise/shared/descriptions';
import { buildRequest, executeOperation } from '../nodes/Ameise/shared/execute';
import { createContext } from './helpers';

function operation(api: 'panda' | 'stocks' | 'archive', resource: string, op: string) {
	const found = findOperation(resources, api, resource, op);
	if (!found) throw new Error(`${resource}.${op} not found`);
	return found;
}

describe('request building', () => {
	it('fills path parameters, nests body keys and splits comma lists', () => {
		const { operation: createContract } = operation('stocks', 'stocksContract', 'create');
		const { context } = createContext({
			customerId: 42,
			companyId: 'cmp2',
			lineId: 'L001',
			policyNumber: '123',
			stateId: 'A',
			additionalFields: { payment__netAmount: 10.5, payment__intervalId: '1', risk: 'Car' },
		});
		const request = buildRequest.call(context, createContract, 0);
		expect(request.path).toBe('/v1/contracts');
		expect(request.body).toEqual({
			customerId: 42,
			companyId: 'cmp2',
			lineId: 'L001',
			policyNumber: '123',
			stateId: 'A',
			risk: 'Car',
			payment: { netAmount: 10.5, intervalId: '1' },
		});

		const { operation: updateTags } = operation('stocks', 'stocksCustomer', 'updateTags');
		const tags = buildRequest.call(
			createContext({ customerId: 'C 1', tags: 'vip, kfz' }).context,
			updateTags,
			0,
		);
		expect(tags.path).toBe('/v1/customers/C%201/tags');
		expect(tags.body).toEqual({ tags: ['vip', 'kfz'] });
	});

	it('sends cleared update fields as null', () => {
		const { operation: update } = operation('stocks', 'stocksCustomer', 'update');
		const request = buildRequest.call(
			createContext({ customerId: '1', updateFields: { title: '', lastname: 'Doe' } }).context,
			update,
			0,
		);
		expect(request.body).toEqual({ title: null, lastname: 'Doe' });
	});

	it('only sends the name fields of a new customer that are set', () => {
		const { operation: create } = operation('stocks', 'stocksCustomer', 'create');
		const person = buildRequest.call(
			createContext({
				salutationId: '1',
				lastname: 'Muster',
				companyName: '',
				country: 'de',
				additionalFields: {},
			}).context,
			create,
			0,
		);
		expect(person.body).toEqual({ salutationId: '1', lastname: 'Muster', country: 'de' });

		const company = buildRequest.call(
			createContext({
				salutationId: '7',
				lastname: '',
				companyName: 'Muster GmbH',
				country: 'de',
				additionalFields: {},
			}).context,
			create,
			0,
		);
		expect(company.body).toEqual({ salutationId: '7', companyName: 'Muster GmbH', country: 'de' });
	});

	it('shows last name for personal and company name for company customers', () => {
		const { operation: create } = operation('stocks', 'stocksCustomer', 'create');
		const property = (name: string) =>
			create.fields?.find((field) => field.property.name === name)?.property;
		expect(property('lastname')?.displayOptions).toEqual({ hide: { salutationId: ['7'] } });
		expect(property('companyName')?.displayOptions).toEqual({ show: { salutationId: ['7'] } });
		expect(property('companyName')?.required).toBe(true);
	});

	it('sends the contract bank account only for direct debit', async () => {
		const { resource, operation: update } = operation(
			'stocks',
			'stocksContract',
			'updateBankAccount',
		);

		const debit = createContext({
			contractId: '5',
			paymentMethod: 'lastschrift',
			iban: 'DE02120300000000202051',
			deviant: false,
			additionalFields: { bankAccount__firstname: 'Max' },
		});
		await executeOperation.call(debit.context, resource, update, 0);
		expect(debit.requests[0].url).toBe(
			'https://stocks.ameiseapis.com/api/v1/contracts/5/bank-accounts',
		);
		expect(debit.requests[0].body).toEqual({
			paymentMethod: 'lastschrift',
			bankAccount: { iban: 'DE02120300000000202051', deviant: false, firstname: 'Max' },
		});

		const transfer = createContext({ contractId: '5', paymentMethod: 'ueberweisung' });
		await executeOperation.call(transfer.context, resource, update, 0);
		expect(transfer.requests[0].body).toEqual({ paymentMethod: 'ueberweisung', bankAccount: null });
	});

	it('sends the country of a new additional address as country code', () => {
		const { operation: create } = operation('stocks', 'stocksCustomerAddress', 'createAdditional');
		const request = buildRequest.call(
			createContext({ customerId: '1', type: 'firma', nation: 'at', additionalFields: {} }).context,
			create,
			0,
		);
		expect(request.path).toBe('/v1/customers/1/additional-addresses');
		expect(request.body).toEqual({ type: 'firma', countryCode: 'at' });
	});
});

describe('execution', () => {
	const credentials = { archiveBaseUrl: 'https://archive.example.com/api/' };

	it('walks all pages when "Return All" is set', async () => {
		const { resource, operation: getAll } = operation('archive', 'archiveEntry', 'getAll');
		const { context, requests } = createContext(
			{ authentication: 'oAuth2', customerId: '7', returnAll: true, filters: { tags: 'a,b' } },
			(options) => {
				const page = (options.qs as { page: number }).page;
				return { numberOfPages: 2, currentPage: page, items: [{ id: `entry-${page}` }] };
			},
			credentials,
		);

		const result = await executeOperation.call(context, resource, getAll, 0);

		expect(result.map((item) => item.json.id)).toEqual(['entry-1', 'entry-2']);
		expect(requests).toHaveLength(2);
		expect(requests[0].url).toBe('https://archive.example.com/api/customers/7/archive-entries');
		expect(requests[0].qs).toEqual({ tags: ['a', 'b'], page: 1, pageSize: 200 });
		expect(requests[0].arrayFormat).toBe('brackets');
		expect(context.helpers.httpRequestWithAuthentication).toHaveBeenCalledWith(
			'ameiseOAuth2Api',
			expect.anything(),
			{
				preAuthenticationRetryStatusCode: [401, 403],
				skipPreAuthenticationRetryWhileTokenIsFresh: true,
			},
		);
	});

	it('respects the limit', async () => {
		const { resource, operation: getAll } = operation('stocks', 'stocksCustomerNote', 'getAll');
		const { context, requests } = createContext(
			{ authentication: 'accessToken', customerId: '7', returnAll: false, limit: 3 },
			() => ({ numberOfPages: 5, items: [{ id: 1 }, { id: 2 }, { id: 3 }] }),
		);

		const result = await executeOperation.call(context, resource, getAll, 0);

		expect(result).toHaveLength(3);
		expect(requests).toHaveLength(1);
		expect(requests[0].url).toBe('https://stocks.ameiseapis.com/api/v1/customers/7/notes');
		expect(requests[0].qs).toMatchObject({ page: 1, pageSize: 3 });
		expect(context.helpers.httpRequestWithAuthentication).toHaveBeenCalledWith(
			'ameiseApi',
			expect.anything(),
			undefined,
		);
	});

	it('returns downloaded files as binary data', async () => {
		const { resource, operation: download } = operation('panda', 'pandaFile', 'download');
		const { context } = createContext({ id: 'abc', binaryPropertyName: 'file' }, () => ({
			body: Buffer.from('%PDF'),
			headers: {
				'content-type': 'application/pdf',
				'content-disposition': 'attachment; filename="offer.pdf"',
			},
		}));

		const [item] = await executeOperation.call(context, resource, download, 0);

		expect(item.json).toEqual({ fileName: 'offer.pdf', mimeType: 'application/pdf', fileSize: 4 });
		expect(item.binary?.file).toMatchObject({ fileName: 'offer.pdf', mimeType: 'application/pdf' });
	});

	it('uploads binary files as data URIs when creating archive entries', async () => {
		const { resource, operation: create } = operation('archive', 'archiveEntry', 'create');
		const { context, requests } = createContext({
			customerId: '7',
			archiveType: 'document',
			isPublic: false,
			files: { file: [{ binaryPropertyName: 'data', type: 'main', fileName: '', subject: '' }] },
			additionalFields: { metadata: { entry: [{ key: 'source', value: 'n8n' }] } },
		});

		await executeOperation.call(context, resource, create, 0);

		expect(requests[0].body).toEqual({
			archiveType: 'document',
			isPublic: false,
			metadata: [{ key: 'source', value: 'n8n' }],
			files: [
				{
					type: 'main',
					fileName: 'data.pdf',
					subject: 'data.pdf',
					file: `data:application/pdf;base64,${Buffer.from('hello').toString('base64')}`,
				},
			],
		});
	});

	it('calls v1 and unversioned Stocks endpoints, also with an old …/api/v1 base URL', async () => {
		for (const stocksBaseUrl of [
			'https://stocks.example.com/api',
			'https://stocks.example.com/api/v1/',
		]) {
			const tags = operation('stocks', 'stocksCustomer', 'getAllTags');
			const note = operation('stocks', 'stocksCustomerNote', 'create');
			const { context, requests } = createContext(
				{ customerId: '7', type: 'info', text: 'Hi' },
				() => [{ tag: 'vip' }],
				{ stocksBaseUrl },
			);
			const result = await executeOperation.call(context, tags.resource, tags.operation, 0);
			await executeOperation.call(context, note.resource, note.operation, 0);

			expect(result.map((item) => item.json)).toEqual([{ tag: 'vip' }]);
			expect(requests.map((request) => request.url)).toEqual([
				'https://stocks.example.com/api/customer/tags/all',
				'https://stocks.example.com/api/v1/customers/7/notes',
			]);
		}
	});

	it('uploads images from binary data as base64', async () => {
		const { resource, operation: upload } = operation('stocks', 'stocksBroker', 'uploadLogo');
		const { context, requests } = createContext({ brokerId: 'B1', binaryPropertyName: 'data' });

		await executeOperation.call(context, resource, upload, 0);

		expect(requests[0].method).toBe('PUT');
		expect(requests[0].url).toBe('https://stocks.ameiseapis.com/api/brokers/logo-image/B1');
		expect(requests[0].body).toEqual({ base64: Buffer.from('hello').toString('base64') });
	});

	it('only sends the customer notification for public archive entries', async () => {
		const { resource, operation: create } = operation('archive', 'archiveEntry', 'create');
		for (const isPublic of [true, false]) {
			const { context, requests } = createContext({
				customerId: '7',
				archiveType: 'chat',
				isPublic,
				sendNotification: true,
				subject: 'Hinweis',
				files: {},
			});
			await executeOperation.call(context, resource, create, 0);
			expect(requests[0].body).toEqual({
				archiveType: 'chat',
				isPublic,
				subject: 'Hinweis',
				...(isPublic ? { sendNotification: true } : {}),
			});
		}
	});

	it('wraps primitive arrays and reports success for empty responses', async () => {
		const tags = operation('archive', 'archiveTag', 'getCustomerFavourites');
		const result = await executeOperation.call(
			createContext({}, () => ['a', 'b']).context,
			tags.resource,
			tags.operation,
			0,
		);
		expect(result.map((item) => item.json)).toEqual([{ tag: 'a' }, { tag: 'b' }]);

		const remove = operation('stocks', 'stocksCustomerNote', 'delete');
		const deleted = await executeOperation.call(
			createContext({ customerId: '1', noteId: '2' }, () => '').context,
			remove.resource,
			remove.operation,
			0,
		);
		expect(deleted[0].json).toEqual({ success: true });
	});
});

describe('Stocks API update of December 2026', () => {
	const credentials = { stocksBaseUrl: 'https://stocks.example.com/api' };

	it('reads broker names with a GET and the IDs as query list', () => {
		const { operation: getNames } = operation('stocks', 'stocksBroker', 'getNames');
		const request = buildRequest.call(createContext({ brokerIds: 'B1, B2' }).context, getNames, 0);
		expect(request.method).toBe('GET');
		expect(request.path).toBe('/v1/brokers/names');
		expect(request.qs).toEqual({ brokerIds: ['B1', 'B2'] });
		expect(request.body).toEqual({});
	});

	it('returns customer and broker tags as one item per tag', async () => {
		for (const [resource, params, url] of [
			['stocksCustomer', { customerId: '5' }, '/v1/customers/5/tags'],
			['stocksBroker', { brokerId: 'B1' }, '/v1/brokers/B1/tags'],
		] as const) {
			const found = operation('stocks', resource, 'getTags');
			const { context, requests } = createContext(
				params,
				() => ({ tags: ['kfz', 'vip'] }),
				credentials,
			);
			const result = await executeOperation.call(context, found.resource, found.operation, 0);
			expect(requests[0].url).toBe(`https://stocks.example.com/api${url}`);
			expect(result.map((item) => item.json)).toEqual([{ tag: 'kfz' }, { tag: 'vip' }]);
		}
	});

	it('updates single customer fields with PATCH and rejects a salutation', async () => {
		const found = operation('stocks', 'stocksCustomer', 'update');
		const { context, requests } = createContext(
			{ customerId: '5', updateFields: { occupation: '', informally: true } },
			() => '',
			credentials,
		);
		await executeOperation.call(context, found.resource, found.operation, 0);
		expect(requests[0].method).toBe('PATCH');
		expect(requests[0].body).toEqual({ occupation: null, informally: true });

		const withSalutation = createContext(
			{ customerId: '5', updateFields: { salutationId: '7' } },
			() => '',
			credentials,
		);
		await expect(
			executeOperation.call(withSalutation.context, found.resource, found.operation, 0),
		).rejects.toThrow('Replace Basic Data');
		expect(withSalutation.requests).toHaveLength(0);
	});

	it('replaces the customer basic data with PUT including the salutation', () => {
		const { operation: replace } = operation('stocks', 'stocksCustomer', 'replace');
		const request = buildRequest.call(
			createContext({
				customerId: '5',
				additionalFields: { salutationId: '7', companyName: 'Muster GmbH' },
			}).context,
			replace,
			0,
		);
		expect(request.method).toBe('PUT');
		expect(request.body).toEqual({ salutationId: '7', companyName: 'Muster GmbH' });
	});

	it('sets an employee as customer supporter via the v1 endpoint', () => {
		const { operation: setSupporter } = operation('stocks', 'stocksEmployee', 'setSupporter');
		const request = buildRequest.call(createContext({ employeeId: 'E1' }).context, setSupporter, 0);
		expect(request.method).toBe('PUT');
		expect(request.path).toBe('/v1/employees/E1/supporter');
	});
});

describe('Panda customer links', () => {
	it('takes over the answers of a customer link', async () => {
		const found = operation('panda', 'pandaCustomerLink', 'takeAnswers');
		const hash = 'a'.repeat(48);
		const { context, requests } = createContext({ hash }, () => '', {
			pandaBaseUrl: 'https://panda.example.com/public/api/v1',
		});
		const result = await executeOperation.call(context, found.resource, found.operation, 0);
		expect(requests[0].method).toBe('POST');
		expect(requests[0].url).toBe(
			`https://panda.example.com/public/api/v1/customer-links/${hash}/take-answers`,
		);
		expect(requests[0].body).toBeUndefined();
		expect(result[0].json).toEqual({ success: true });
	});
});

describe('Archive ID mapping batch', () => {
	it('sends both ID lists and returns the mapping result', async () => {
		const found = operation('archive', 'archiveEntry', 'mapIds');
		const response = {
			mappings: [{ archiveApiId: '0b0f6c1e-1111-4222-8333-444455556666', legacyId: 'L1' }],
			notFound: ['L2'],
		};
		const { context, requests } = createContext(
			{ legacyIds: 'L1, L2', archiveApiIds: '' },
			() => response,
			{ archiveBaseUrl: 'https://archive.example.com/api/' },
		);
		const result = await executeOperation.call(context, found.resource, found.operation, 0);
		expect(requests[0].method).toBe('POST');
		expect(requests[0].url).toBe('https://archive.example.com/api/archive-entries/id-mapping/batch');
		expect(requests[0].body).toEqual({ legacyIds: ['L1', 'L2'] });
		expect(result[0].json).toEqual(response);
	});
});
