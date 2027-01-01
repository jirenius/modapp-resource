import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Collection from './Collection.js';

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
