import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import eventBus from 'modapp-eventbus';
import Collection from './Collection.js';
import CollectionWrapper from './CollectionWrapper.js';
import JoinedCollection from './JoinedCollection.js';

describe("JoinedCollection", () => {
	let joined;
	let events;
	const collection = (...data) => new Collection({ data, idAttribute: null });
	const onAdd = e => events.push([ 'add', e.item, e.idx ]);
	const onRemove = e => events.push([ 'remove', e.item, e.idx ]);

	function observe(collections) {
		joined = new JoinedCollection(collections);
		joined.on('add', onAdd);
		joined.on('remove', onRemove);
	}

	beforeEach(t => {
		t.mock.timers.enable({ apis: [ 'setTimeout' ] });
		events = [];
	});

	afterEach(() => {
		if (joined) {
			joined.off('add', onAdd);
			joined.off('remove', onRemove);
			joined.dispose();
			joined = null;
		}
		assert.deepStrictEqual(eventBus._evs, {});
	});

	it("joins arrays and forwards child changes at their joined indices", t => {
		const child = collection('b', 'd');
		observe([[ 'a' ], [], child, [ 'e' ]]);
		assert.strictEqual(joined.length, 4);
		assert.strictEqual(joined.atIndex(2), 'd');

		child.add('c', 1);
		child.removeAtIndex(0);
		t.mock.timers.runAll();
		assert.deepStrictEqual(events, [[ 'add', 'c', 2 ], [ 'remove', 'b', 1 ]]);
		assert.deepStrictEqual([ ...joined ], [ 'a', 'c', 'd', 'e' ]);
	});

	it("subscribes to inserted collections and detaches removed collections", t => {
		const outer = collection(collection('a'), collection('e'));
		const child = collection('b', 'c');
		observe(outer);
		outer.add(child, 1);
		t.mock.timers.runAll();
		assert.deepStrictEqual([ ...joined ], [ 'a', 'b', 'c', 'e' ]);
		child.add('d');
		t.mock.timers.runAll();
		outer.removeAtIndex(1);
		t.mock.timers.runAll();
		child.add('ignored');
		t.mock.timers.runAll();
		assert.deepStrictEqual([ ...joined ], [ 'a', 'e' ]);
		assert.deepStrictEqual(events, [
			[ 'add', 'b', 1 ], [ 'add', 'c', 2 ], [ 'add', 'd', 3 ],
			[ 'remove', 'b', 1 ], [ 'remove', 'c', 1 ], [ 'remove', 'd', 1 ]
		]);
	});

	it("replaces the sources even when the previous outer collection has pending events", t => {
		const child = collection('a');
		const outer = collection(child);
		observe(outer);
		outer.add(collection('pending'));
		const next = collection('b');
		joined.setCollections([ next ]);
		child.add('ignored');
		outer.add(collection('ignored'));
		next.add('c');
		t.mock.timers.runAll();
		assert.deepStrictEqual([ ...joined ], [ 'b', 'c' ]);
		assert.deepStrictEqual(events, [[ 'remove', 'a', 0 ], [ 'add', 'b', 0 ], [ 'add', 'c', 1 ]]);
	});

	it("uses the preceding child's length at the time of each event", t => {
		const left = collection('a');
		const right = collection('b', 'c');
		const outer = collection(left, right);
		observe(outer);
		right.removeAtIndex(0);
		outer.add([ 'd' ], 1);
		left.add('x');
		t.mock.timers.runAll();
		assert.deepStrictEqual(events, [[ 'remove', 'b', 1 ], [ 'add', 'd', 1 ], [ 'add', 'x', 1 ]]);
		assert.deepStrictEqual([ ...joined ], [ 'a', 'x', 'd', 'c' ]);
	});

	it("removes only previously reported items when a detached child changes", t => {
		const child = collection('a');
		const outer = collection(child, [ 'b' ]);
		observe(outer);
		outer.removeAtIndex(0);
		child.add('ignored');
		t.mock.timers.runAll();
		assert.deepStrictEqual(events, [[ 'remove', 'a', 0 ]]);
		assert.deepStrictEqual([ ...joined ], [ 'b' ]);
	});

	it("removes all previous items when a child removal is still queued", t => {
		const child = collection('a');
		observe([ child, [ 'b' ]]);
		child.removeAtIndex(0);
		joined.setCollections([[ 'x' ]]);
		t.mock.timers.runAll();
		assert.deepStrictEqual(events, [[ 'remove', 'a', 0 ], [ 'remove', 'b', 0 ], [ 'add', 'x', 0 ]]);
		assert.deepStrictEqual([ ...joined ], [ 'x' ]);
	});

	it("delivers a queued addition only once to a new wrapper", t => {
		const child = collection('a');
		observe([ child ]);
		child.add('b');
		const wrapper = new CollectionWrapper(joined);
		try {
			assert.strictEqual(joined.length, 1);
			assert.strictEqual(joined.atIndex(1), undefined);
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.toArray(), [ 'a', 'b' ]);
			assert.strictEqual(joined.length, 2);
			assert.strictEqual(joined.atIndex(1), 'b');
		} finally {
			wrapper.dispose();
		}
	});

	it("ignores queued changes after disposal", t => {
		const child = collection('a');
		const outer = collection(child);
		observe(outer);
		child.add('b');
		outer.add(collection('c'));
		joined.dispose();
		t.mock.timers.runAll();
		assert.strictEqual(joined.length, 0);
		assert.deepStrictEqual(events, []);
	});
});
