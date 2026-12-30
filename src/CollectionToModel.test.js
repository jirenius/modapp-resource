import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Model from './Model.js';
import Collection from './Collection.js';
import CollectionToModel from './CollectionToModel.js';

describe("CollectionToModel", () => {
	let items;
	let collection;
	let wrapper;

	beforeEach(t => {
		t.mock.timers.enable({ apis: [ 'setTimeout' ] });

		items = {
			10: { id: 10, fruit: 'banana' },
			20: { id: 20, fruit: 'pineapple' },
			30:	{ id: 30, fruit: 'orange' },
			40:	{ id: 40, fruit: 'apple' }
		};
		collection = new Collection({
			modelFactory: item => new Model({ data: item }),
			data: [
				items[10],
				items[20],
				items[30],
				items[40]
			]
		});
	});

	afterEach(() => {
		if (wrapper) {
			wrapper.dispose();
			wrapper = null;
		}
	});

	describe("props", () => {
		it("returns items as model properties", () => {
			wrapper = new CollectionToModel(collection, item => item.id);
			assert.partialDeepStrictEqual(wrapper.props, {
				10: { id: 10, fruit: 'banana' },
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'orange' },
				40:	{ id: 40, fruit: 'apple' }
			});
		});
	});

	describe("toJSON", () => {
		it("returns json object", () => {
			wrapper = new CollectionToModel(collection, item => item.id);
			assert.deepStrictEqual(wrapper.toJSON(), {
				10: { id: 10, fruit: 'banana' },
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'orange' },
				40:	{ id: 40, fruit: 'apple' }
			});
		});
	});

	describe("on", () => {
		it("triggers change event on add", t => {
			wrapper = new CollectionToModel(collection, item => item.id);
			const onChange = t.mock.fn();
			let passionfruit = { id: 50, fruit: 'kiwi' };
			wrapper.on('change', onChange);
			collection.add(passionfruit);
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				10: { id: 10, fruit: 'banana' },
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'orange' },
				40:	{ id: 40, fruit: 'apple' },
				50:	{ id: 50, fruit: 'kiwi' }
			});
			assert.strictEqual(onChange.mock.callCount(), 1);
			assert.partialDeepStrictEqual(onChange.mock.calls[0].arguments[0], { 50: undefined });

			wrapper.off('change', onChange);
		});

		it("triggers change event on remove", t => {
			wrapper = new CollectionToModel(collection, item => item.id);
			const onChange = t.mock.fn();
			wrapper.on('change', onChange);
			collection.remove(20);
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				10: { id: 10, fruit: 'banana' },
				30:	{ id: 30, fruit: 'orange' },
				40:	{ id: 40, fruit: 'apple' }
			});
			assert.strictEqual(onChange.mock.callCount(), 1);
			assert.partialDeepStrictEqual(onChange.mock.calls[0].arguments[0], { 20: { id: 20, fruit: 'pineapple' }});

			wrapper.off('change', onChange);
		});

		it("triggers change event on setCollection without previous collection", t => {
			wrapper = new CollectionToModel(null, item => item.id);
			const onChange = t.mock.fn();
			wrapper.on('change', onChange);
			wrapper.setCollection(collection);
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				10: { id: 10, fruit: 'banana' },
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'orange' },
				40:	{ id: 40, fruit: 'apple' },
			});
			assert.strictEqual(onChange.mock.callCount(), 1);
			assert.partialDeepStrictEqual(onChange.mock.calls[0].arguments[0], {
				10: undefined,
				20: undefined,
				30: undefined,
				40: undefined,
			});

			wrapper.off('change', onChange);
		});

		it("triggers change event on setCollection with previous collection", t => {
			wrapper = new CollectionToModel(collection, item => item.id);
			const onChange = t.mock.fn();
			wrapper.on('change', onChange);
			wrapper.setCollection(new Collection({
				modelFactory: item => new Model({ data: item }),
				data: [
					items[20],
					items[30],
					items[40],
					{ id: 50, fruit: 'kiwi' }
				]
			}));
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'orange' },
				40:	{ id: 40, fruit: 'apple' },
				50: { id: 50, fruit: 'kiwi' },
			});
			assert.strictEqual(onChange.mock.callCount(), 1);
			assert.partialDeepStrictEqual(onChange.mock.calls[0].arguments[0], {
				10: { id: 10, fruit: 'banana' },
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'orange' },
				40:	{ id: 40, fruit: 'apple' },
				50: undefined,
			});

			wrapper.off('change', onChange);
		});
	});
});
