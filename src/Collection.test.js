import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Collection from './Collection.js';
import CollectionWrapper from './CollectionWrapper.js';

describe("Collection.indexOf", () => {
	it("finds the first matching string value when IDs are disabled", () => {
		const collection = new Collection({ idAttribute: null, data: [ '', 'foo', 'foo' ] });

		assert.strictEqual(collection.indexOf(''), 0);
		assert.strictEqual(collection.indexOf('foo'), 1);
		assert.strictEqual(collection.indexOf('missing'), -1);
	});

	it("accepts string IDs and item references when IDs are enabled", () => {
		const item = { id: 'foo' };
		const collection = new Collection({ data: [{ id: 'bar' }, item ] });

		assert.strictEqual(collection.indexOf('foo'), 1);
		assert.strictEqual(collection.indexOf(item), 1);
		assert.strictEqual(collection.indexOf('missing'), -1);
	});
});

describe("Collection.move", () => {
	it("moves in either direction without recreating items or changing their IDs", t => {
		const factory = t.mock.fn(key => ({ key }));
		const collection = new Collection({
			data: [ 10, 20, 30, 40 ],
			modelFactory: factory,
			idAttribute: item => item.key
		});
		const item = collection.get(20);

		assert.strictEqual(collection.move(20, 3), 1);
		assert.deepStrictEqual(collection.toArray().map(m => m.key), [ 10, 30, 40, 20 ]);
		assert.strictEqual(collection.atIndex(3), item);
		assert.strictEqual(collection.move('20', 0), 3);
		assert.deepStrictEqual([ ...collection ].map(m => m.key), [ 20, 10, 30, 40 ]);
		assert.strictEqual(collection.get(20), item);
		assert.strictEqual(factory.mock.callCount(), 4);
		assert.strictEqual(collection.remove(30), 2);
		assert.strictEqual(collection.remove(20), 0);
	});

	it("emits remove, add and move with the original item and final index", t => {
		t.mock.timers.enable({ apis: [ 'setTimeout' ] });
		const collection = new Collection({
			namespace: 'fruit',
			data: [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
		});
		const wrapper = new CollectionWrapper(collection);
		const events = [];
		const record = (data, target, event) => events.push([ event, data ]);
		collection.on('remove add move', record);
		t.after(() => {
			collection.off('remove add move', record);
			wrapper.dispose();
		});

		const item = collection.get('a');
		collection.move('a', 2);
		t.mock.timers.runAll();

		assert.deepStrictEqual(events, [
			[ 'fruit.remove', { item, idx: 0 }],
			[ 'fruit.add', { item, idx: 2 }],
			[ 'fruit.move', { item, oldIdx: 0, idx: 2 }]
		]);
		assert.deepStrictEqual(wrapper.toArray(), collection.toArray());
		assert.strictEqual(wrapper.atIndex(2), item);
	});

	it("leaves the collection unchanged for missing IDs, unchanged positions and invalid indices", t => {
		const data = [{ id: 'a' }, { id: 'b' }];
		const emit = t.mock.fn();
		const collection = new Collection({ data, eventBus: { emit }});
		assert.strictEqual(collection.move('missing', 0), -1);
		assert.strictEqual(collection.move('b', 1), 1);
		for (const idx of [ -1, 2, 0.5, NaN, undefined ]) {
			assert.throws(() => collection.move('a', idx), RangeError);
		}
		assert.deepStrictEqual(collection.toArray(), data);
		assert.strictEqual(emit.mock.callCount(), 0);
	});

	it("rejects moves when ordering is automatic or IDs are disabled", () => {
		const data = [{ id: 1 }, { id: 2 }];
		const sorted = new Collection({ data, compare: (a, b) => a.id - b.id });
		const unkeyed = new Collection({ data, idAttribute: null });
		assert.throws(() => sorted.move(1, 1), /compare/);
		assert.throws(() => unkeyed.move(1, 1), /id attribute/);
		assert.deepStrictEqual(sorted.toArray(), data);
		assert.deepStrictEqual(unkeyed.toArray(), data);
	});
});
