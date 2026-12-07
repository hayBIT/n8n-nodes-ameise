import type { INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	additionalFields,
	bodyField,
	booleanOption,
	filters,
	pathParam,
	queryField,
	stringOption,
	updateFields,
} from '../../shared/fields';
import type { AmeiseResource, FieldTransform } from '../../shared/types';
import {
	brokerId,
	COMPANY_SALUTATION_ID,
	customerId,
	dateHint,
	legalFormOption,
	nationOption,
	salutationDescription,
	salutationOption,
	STOCKS_MAX_PAGE_SIZE,
} from './common';

const listFilters: INodeProperties[] = [
	stringOption('birthdateOrFoundDateMax', 'Birthdate or Found Date Max', dateHint),
	stringOption('birthdateOrFoundDateMin', 'Birthdate or Found Date Min', dateHint),
	stringOption('city', 'City'),
	stringOption('customerIds', 'Customer IDs', 'Comma-separated list of customer IDs'),
	stringOption('nameOrId', 'Name or ID', 'Search by name or customer ID'),
	{
		displayName: 'Order',
		name: 'order',
		type: 'options',
		options: [
			{ name: 'Ascending', value: 'ASC' },
			{ name: 'Descending', value: 'DESC' },
		],
		default: 'ASC',
	},
	stringOption('phoneNumber', 'Phone Number'),
	stringOption('street', 'Street'),
	stringOption('zip', 'Zip'),
];

const noteId = pathParam('noteId', 'Note ID', 'ID of the note');

const listTransforms: Record<string, FieldTransform> = { customerIds: 'commaList' };

const logModules = [
	'addresses',
	'communication',
	'details',
	'insiders',
	'logins',
	'notes',
	'notifications',
	'parent',
	'password',
	'profession',
	'relations',
	'risks',
	'sessions',
	'status',
	'tags',
];

/** Basic data of a customer, shared by Update (PATCH) and Replace Basic Data (PUT) */
const basicDataOptions: INodeProperties[] = [
	stringOption('birthdate', 'Birthdate', `Personal customers only. ${dateHint}.`),
	stringOption('companyName', 'Company Name', 'Company customers only'),
	stringOption('contactPerson', 'Contact Person', 'Company customers only'),
	stringOption('firstname', 'First Name', 'Personal customers only'),
	stringOption('foundDate', 'Found Date', `Company customers only. ${dateHint}.`),
	booleanOption(
		'informally',
		'Informal Address',
		'Whether the customer is addressed informally ("Du")',
	),
	stringOption('lastname', 'Last Name', 'Personal customers only'),
	legalFormOption(),
	nationOption('nationality', 'Nationality', false),
	stringOption('occupation', 'Occupation', 'Personal customers only'),
	stringOption('operationMode', 'Operation Mode', 'Company customers only, e.g. B2B'),
	stringOption('specialization', 'Specialization'),
	stringOption('title', 'Title', 'Personal customers only, e.g. Dr.'),
];

export const stocksCustomer: AmeiseResource = {
	api: 'stocks',
	value: 'stocksCustomer',
	name: 'Customer',
	operations: [
		{
			value: 'getAllTags',
			name: 'Get All Tags',
			action: 'Get all customer tags',
			description:
				'Retrieve all unique tags assigned to any customer in scope of the logged-in user',
			method: 'GET',
			path: '/customer/tags/all',
		},
		{
			value: 'getState',
			name: 'Get State',
			action: 'Get the state of a customer',
			description: 'Retrieve block status, alive status and broker mandate termination date',
			method: 'GET',
			path: '/customer/state/{customerId}',
			fields: [customerId],
		},
		{
			value: 'getTags',
			name: 'Get Tags',
			action: 'Get the tags of a customer',
			description: 'Retrieve the tags assigned to a customer',
			method: 'GET',
			path: '/v1/customers/{customerId}/tags',
			fields: [customerId],
			itemsKey: 'tags',
			wrapPrimitivesAs: 'tag',
		},
		{
			value: 'getFormality',
			name: 'Get Formality',
			action: 'Get whether a customer is addressed informally',
			description: 'Retrieve whether a customer is addressed informally ("Du")',
			method: 'GET',
			path: '/v1/customers/{customerId}/formality',
			fields: [customerId],
		},
		{
			value: 'create',
			name: 'Create',
			action: 'Create a customer',
			description: 'Create a customer with personal, address and contact data',
			method: 'POST',
			path: '/v1/customers',
			fields: [
				bodyField({ ...salutationOption('salutationId', true), hint: salutationDescription }),
				// Empty values are not sent: the API rejects "" (minimum length) but accepts a missing field
				bodyField({
					displayName: 'Last Name',
					name: 'lastname',
					type: 'string',
					required: true,
					default: '',
					description: 'Last name of a personal customer',
					displayOptions: { hide: { salutationId: [COMPANY_SALUTATION_ID] } },
				}),
				bodyField({
					displayName: 'Company Name',
					name: 'companyName',
					type: 'string',
					required: true,
					default: '',
					description: 'Name of a company customer',
					displayOptions: { show: { salutationId: [COMPANY_SALUTATION_ID] } },
				}),
				bodyField({ ...nationOption('country', 'Country', true), default: 'de' }),
				additionalFields([
					stringOption('birthdate', 'Birthdate', dateHint),
					stringOption('brokerId', 'Broker ID', 'Defaults to the logged-in broker'),
					stringOption('city', 'City'),
					stringOption('contactPerson', 'Contact Person'),
					stringOption('email', 'Email', undefined, { placeholder: 'name@email.com' }),
					stringOption('firstname', 'First Name'),
					stringOption('foundDate', 'Found Date', dateHint),
					booleanOption(
						'informally',
						'Informal Address',
						'Whether the customer is addressed informally ("Du")',
					),
					legalFormOption(),
					stringOption('mobile', 'Mobile'),
					nationOption('nationality', 'Nationality'),
					stringOption('phone', 'Phone'),
					booleanOption(
						'sendLoginData',
						'Send Login Data',
						'Whether to send login data to the customer',
					),
					booleanOption(
						'sendPasswordReset',
						'Send Password Reset',
						'Whether to send a password reset to the customer',
					),
					stringOption('street', 'Street'),
					stringOption('title', 'Title'),
					stringOption('zip', 'Zip'),
				]),
			],
		},
		{
			value: 'get',
			name: 'Get',
			action: 'Get a customer',
			description: 'Retrieve the profile of a customer',
			method: 'GET',
			path: '/v1/customers/{customerId}',
			fields: [customerId],
		},
		{
			value: 'getAll',
			name: 'Get Many',
			action: 'Get many customers',
			description: 'Retrieve customers accessible to the logged-in broker',
			method: 'GET',
			path: '/v1/customers',
			pagination: { maxPageSize: STOCKS_MAX_PAGE_SIZE },
			fields: [filters(listFilters, listTransforms)],
		},
		{
			value: 'getAllForBroker',
			name: 'Get Many for Broker',
			action: 'Get many customers of a broker',
			description: 'Retrieve customers assigned to a broker',
			method: 'GET',
			path: '/v1/brokers/{brokerId}/customers',
			pagination: { maxPageSize: STOCKS_MAX_PAGE_SIZE },
			fields: [
				brokerId,
				queryField({
					displayName: 'Include Sub-Brokers',
					name: 'includeSubBrokers',
					type: 'boolean',
					default: false,
					description: 'Whether to include customers of all sub-brokers',
				}),
				filters(listFilters, listTransforms),
			],
		},
		{
			value: 'getLogs',
			name: 'Get Logs',
			action: 'Get the change logs of a customer',
			description: 'Retrieve the change logs of a customer',
			method: 'GET',
			path: '/v1/customers/{customerId}/logs',
			pagination: { maxPageSize: STOCKS_MAX_PAGE_SIZE },
			fields: [
				customerId,
				filters([
					{
						displayName: 'Module',
						name: 'module',
						type: 'options',
						options: logModules.map((module) => ({ name: module, value: module })),
						default: 'details',
					},
				]),
			],
		},
		{
			value: 'getNames',
			name: 'Get Names',
			action: 'Get customer names',
			description: 'Retrieve the display names of a set of customers',
			method: 'GET',
			path: '/v1/customers/names',
			fields: [
				queryField(
					{
						displayName: 'Customer IDs',
						name: 'customerIds',
						type: 'string',
						required: true,
						default: '',
						description: 'Comma-separated list of customer IDs',
					},
					{ transform: 'commaList' },
				),
				filters([stringOption('nameOrId', 'Name or ID', 'Filter the result by name or ID')]),
			],
		},
		{
			value: 'sendNotification',
			name: 'Send Notification',
			action: 'Send a notification to a customer',
			description: 'Send login data, a password reset or initial information to a customer',
			method: 'POST',
			path: '/v1/customers/{customerId}/notifications',
			fields: [
				customerId,
				bodyField({
					displayName: 'Notification Type',
					name: 'notificationType',
					type: 'options',
					options: [
						{ name: 'Initial Info', value: 'initial-info' },
						{ name: 'Login Data', value: 'login-data' },
						{ name: 'Password Reset Data', value: 'password-reset-data' },
					],
					required: true,
					default: 'login-data',
				}),
			],
		},
		{
			value: 'replace',
			name: 'Replace Basic Data',
			action: 'Replace the basic data of a customer',
			description:
				'Send the complete basic data of a customer including the salutation. Use Update to change single fields.',
			method: 'PUT',
			path: '/v1/customers/{customerId}',
			fields: [
				customerId,
				additionalFields([salutationOption('salutationId'), ...basicDataOptions]),
			],
		},
		{
			value: 'update',
			name: 'Update',
			action: 'Update a customer',
			description:
				'Update single fields of the basic data of a customer. Fields of the other customer type are ignored.',
			method: 'PATCH',
			path: '/v1/customers/{customerId}',
			fields: [customerId, updateFields(basicDataOptions)],
			async preSend(itemIndex, request) {
				// Older workflows may still hold the salutation, which PATCH does not accept
				if (request.body.salutationId !== undefined) {
					throw new NodeOperationError(
						this.getNode(),
						'The salutation cannot be changed with "Update", use "Replace Basic Data" instead',
						{ itemIndex },
					);
				}
			},
		},
		{
			value: 'updateBlockType',
			name: 'Update Block Type',
			action: 'Update the block type of a customer',
			description: 'Update the block type of a customer (Mandant brokers only)',
			method: 'PUT',
			path: '/v1/customers/{customerId}/block-type',
			fields: [
				customerId,
				bodyField(
					{
						displayName: 'Block Type Name or ID',
						name: 'type',
						type: 'options',
						typeOptions: { loadOptionsMethod: 'getStocksBlockedReasons' },
						default: '',
						description:
							'Leave empty to unblock the customer. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
					},
					{ sendEmpty: true, transform: 'nullIfEmpty' },
				),
			],
		},
		{
			value: 'updateBroker',
			name: 'Update Broker',
			action: 'Update the broker of a customer',
			description: 'Assign a customer to another broker',
			method: 'PUT',
			path: '/v1/customers/{customerId}/broker',
			fields: [
				customerId,
				bodyField({
					displayName: 'Broker ID',
					name: 'brokerId',
					type: 'string',
					required: true,
					default: '',
				}),
				bodyField({
					displayName: 'Update All Contracts',
					name: 'updateAllContracts',
					type: 'boolean',
					default: false,
					description: 'Whether to move all contracts of the customer to the new broker as well',
				}),
			],
		},
		{
			value: 'updateState',
			name: 'Update State',
			action: 'Update the state of a customer',
			description: 'Update the alive status and broker mandate termination date of a customer',
			method: 'PUT',
			path: '/v1/customers/{customerId}/state',
			fields: [
				customerId,
				bodyField({
					displayName: 'Is Alive',
					name: 'isAlive',
					type: 'boolean',
					required: true,
					default: true,
					description: 'Whether the customer is active',
				}),
				additionalFields([
					stringOption('brokerMandateTerminationDate', 'Broker Mandate Termination Date', dateHint),
				]),
			],
		},
		{
			value: 'updateTags',
			name: 'Update Tags',
			action: 'Replace the tags of a customer',
			description: 'Overwrite the full set of tags assigned to a customer',
			method: 'PUT',
			path: '/v1/customers/{customerId}/tags',
			fields: [
				customerId,
				bodyField(
					{
						displayName: 'Tags',
						name: 'tags',
						type: 'string',
						default: '',
						description: 'Comma-separated list of tags. Leave empty to remove all tags.',
					},
					{ transform: 'commaList', sendEmpty: true },
				),
			],
		},
	],
};

export const stocksCustomerNote: AmeiseResource = {
	api: 'stocks',
	value: 'stocksCustomerNote',
	name: 'Customer Note',
	operations: [
		{
			value: 'create',
			name: 'Create',
			action: 'Create a customer note',
			description: 'Create a note for a customer',
			method: 'POST',
			path: '/v1/customers/{customerId}/notes',
			fields: [customerId, ...noteFields()],
		},
		{
			value: 'delete',
			name: 'Delete',
			action: 'Delete a customer note',
			description: 'Delete a note of a customer',
			method: 'DELETE',
			path: '/v1/customers/{customerId}/notes/{noteId}',
			fields: [customerId, noteId],
		},
		{
			value: 'getAll',
			name: 'Get Many',
			action: 'Get many customer notes',
			description: 'Retrieve the notes of a customer',
			method: 'GET',
			path: '/v1/customers/{customerId}/notes',
			pagination: { maxPageSize: STOCKS_MAX_PAGE_SIZE },
			fields: [customerId],
		},
		{
			value: 'update',
			name: 'Update',
			action: 'Update a customer note',
			description: 'Update a note of a customer',
			method: 'PUT',
			path: '/v1/customers/{customerId}/notes/{noteId}',
			fields: [customerId, noteId, ...noteFields()],
		},
	],
};

function noteFields() {
	return [
		bodyField({
			displayName: 'Type',
			name: 'type',
			type: 'options',
			options: [
				{ name: 'Default', value: 'default' },
				{ name: 'Info', value: 'info' },
				{ name: 'Warning', value: 'warning' },
			],
			required: true,
			default: 'default',
		}),
		bodyField({
			displayName: 'Text',
			name: 'text',
			type: 'string',
			typeOptions: { rows: 4 },
			required: true,
			default: '',
		}),
	];
}
