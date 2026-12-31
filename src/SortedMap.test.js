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
