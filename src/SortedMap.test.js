import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import SortedMap from './SortedMap.js';

describe("SortedMap", () => {
	function createMap() {
		const map = new SortedMap((a, b) => a.rank - b.rank);
		for (const [ id, rank ] of [[ 'a', 1 ], [ 'b', 2 ], [ 'c', 2 ], [ 'd', 2 ], [ 'e', 3 ]]) {
			map.add(id, { id, rank });
		}
		return map;
	}

	it("treats inherited property names as ordinary keys", () => {
		const map = new SortedMap();
		for (const key of [ 'constructor', 'toString', 'hasOwnProperty', '__proto__' ]) {
			const item = { key };
			assert.strictEqual(map.get(key), undefined);
			assert.strictEqual(map.indexOfKey(key), -1);
			map.add(key, item);
			assert.strictEqual(map.get(key), item);
			assert.throws(() => map.add(key, {}), /already exists/);
			assert.strictEqual(map.remove(key), 0);
			assert.strictEqual(map.get(key), undefined);
		}
	});

	it("rejects duplicate keys for falsy values until the key is removed", () => {
		for (const map of [ new SortedMap(), new SortedMap(() => 0) ]) {
			for (const value of [ 0, false, '', null, undefined, NaN ]) {
				map.add('key', value);
				assert.throws(() => map.add('key', 'replacement'), /already exists/);
				assert.strictEqual(map.get('key'), value);
				assert.strictEqual(map.indexOfKey('key'), 0);
				assert.strictEqual(map.indexOfKey('missing'), -1);
				assert.strictEqual(map.remove('key'), 0);
				assert.strictEqual(map.length, 0);
			}
		}
	});

	it("removes the requested occurrence when different keys share a value", () => {
		for (const value of [ undefined, NaN, false, 0, null, '', {}]) {
			const map = new SortedMap();
			map.add('first', value);
			map.add('middle', 1);
			map.add('last', value);

			assert.strictEqual(map.indexOfKey('last'), 2);
			assert.strictEqual(map.remove('last'), 2);
			assert.deepStrictEqual(map.slice(), [ value, 1 ]);
			assert.strictEqual(map.indexOfKey('first'), 0);
			assert.strictEqual(map.indexOfKey('middle'), 1);
		}
	});

	it("keeps sorted positions distinct for identical values and numeric keys", () => {
		const map = new SortedMap(() => 0);
		map.add(10, false);
		const idx = map.add(20, false);
		assert.strictEqual(map.indexOfKey('20'), idx);
		assert.strictEqual(map.indexOfKey('10'), 1 - idx);
		assert.strictEqual(map.remove('10'), 1 - idx);
		assert.strictEqual(map.indexOfKey(20), 0);
	});

	it("moves the requested key when several keys share a value", () => {
		const map = new SortedMap();
		map.add('first', false);
		map.add('middle', true);
		map.add('last', false);

		assert.strictEqual(map.move('last', 0), 2);
		assert.deepStrictEqual(map.slice(), [ false, false, true ]);
		assert.strictEqual(map.indexOfKey('last'), 0);
		assert.strictEqual(map.indexOfKey('first'), 1);
		assert.strictEqual(map.remove('middle'), 2);
	});

	it("allows retrying a key after the comparator rejects an insertion", () => {
		const map = new SortedMap((a, b) => {
			if (b === null) throw new Error("Missing value");
			return a - b;
		});
		map.add('first', 1);
		assert.throws(() => map.add('second', null), /Missing value/);
		assert.strictEqual(map.get('second'), undefined);
		assert.strictEqual(map.add('second', 0), 0);
		assert.deepStrictEqual(map.slice(), [ 0, 1 ]);
	});

	it("finds the exact index of each item with the same rank", () => {
		const map = createMap();
		map.forEach((item, idx) => assert.strictEqual(map.indexOfKey(item.id), idx));
	});

	it("removes only the requested item when several items have the same rank", () => {
		const map = createMap();
		const expected = map.slice();
		const [ removed ] = expected.splice(1, 1);

		assert.strictEqual(map.remove(removed.id), 1);
		assert.deepStrictEqual(map.slice(), expected);
		assert.strictEqual(map.get(removed.id), undefined);
		assert.strictEqual(map.indexOfKey(removed.id), -1);
		assert.strictEqual(map.remove(removed.id), -1);
		expected.forEach((item, idx) => {
			assert.strictEqual(map.get(item.id), item);
			assert.strictEqual(map.indexOfKey(item.id), idx);
		});
	});
});
