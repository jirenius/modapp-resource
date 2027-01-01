import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import Model from './Model.js';
import Collection from './Collection.js';
import CollectionWrapper from './CollectionWrapper.js';
import eventBus from 'modapp-eventbus';

describe("CollectionWrapper", () => {
	let items;
	let collection;
	let wrapper;
	let idx;
	let getIdx;
	let recordedEvents;
	let recorderAttached;
	const eventRecorder = event => e => recordedEvents.push(Object.assign(e, { event }));

	function assertEvents(expected) {
		assert.strictEqual(recordedEvents.length, expected.length);
		expected.forEach((event, i) => assert.partialDeepStrictEqual(recordedEvents[i], event));
	}

	function attachRecorder() {
		if (!recorderAttached && wrapper) {
			recorderAttached = { add: eventRecorder("add"), remove: eventRecorder("remove") };
			wrapper.on('add', recorderAttached.add);
			wrapper.on('remove', recorderAttached.remove);
		}
	}

	function detachRecorder() {
		if (recorderAttached) {
			wrapper.off('add', recorderAttached.add);
			wrapper.off('remove', recorderAttached.remove);
			recorderAttached = null;
		}
	}

	beforeEach(t => {
		t.mock.timers.enable({ apis: [ 'setTimeout' ] });

		// Clear eventbus listeners
		eventBus._evs = {};

		items = {
			10: { id: 10, fruit: 'banana' },
			20: { id: 20, fruit: 'pineapple' },
			30:	{ id: 30, fruit: 'orange' },
			40:	{ id: 40, fruit: 'apple' },
			50:	{ id: 50, fruit: 'kiwi' }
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

		idx = null;
		recordedEvents = [];
		getIdx = e => idx = e.idx;
	});

	afterEach(() => {
		detachRecorder();
		if (wrapper) {
			wrapper.dispose();
			wrapper = null;
		}
		// Validate we dont have any undisposed listeners
		assert.deepStrictEqual(Object.keys(eventBus._evs), []);
	});

	describe("dispose", () => {
		it("ignores collection events queued before disposal", t => {
			wrapper = new CollectionWrapper(collection);
			attachRecorder();
			const before = wrapper.toArray();
			collection.remove(20);
			collection.add(items[50]);
			wrapper.dispose();
			t.mock.timers.runAll();

			assert.deepStrictEqual(wrapper.toArray(), before);
			assertEvents([]);
		});

		it("ignores queued item changes and detaches listeners only once", t => {
			wrapper = new CollectionWrapper(collection, { filter: m => m.fruit !== 'kiwi' });
			attachRecorder();
			const item = collection.get(10);
			const off = t.mock.method(item, 'off');
			item.set({ fruit: 'kiwi' });
			wrapper.dispose();
			wrapper.dispose();
			t.mock.timers.runAll();

			assert.strictEqual(wrapper.length, 4);
			assert.strictEqual(wrapper.atIndex(0), item);
			assert.strictEqual(off.mock.callCount(), 1);
			assertEvents([]);
		});

		it("cancels pending automatic disposal and stays detached", t => {
			wrapper = new CollectionWrapper(collection, { autoDispose: 100 });
			const dispose = t.mock.method(wrapper, 'dispose');
			wrapper.dispose();
			wrapper.setCollection(new Collection({ data: [ items[50] ] }));
			t.mock.timers.runAll();

			assert.strictEqual(dispose.mock.callCount(), 1);
			assert.strictEqual(wrapper.getCollection(), undefined);
			assert.strictEqual(wrapper.length, 4);
		});
	});

	describe("map", () => {
		it("returns mapped underlying collection without filter", () => {
			wrapper = new CollectionWrapper(collection);
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'banana', 'pineapple', 'orange', 'apple' ]);
		});

		it("adds new model to collection", t => {
			wrapper = new CollectionWrapper(collection);

			const onAdd = t.mock.fn();
			let passionfruit = { id: 50, fruit: 'passionfruit' };
			wrapper.on('add', onAdd);
			collection.add(passionfruit);
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'banana', 'pineapple', 'orange', 'apple', 'passionfruit' ]);
			assert.strictEqual(onAdd.mock.callCount(), 1);
			assert.partialDeepStrictEqual(onAdd.mock.calls[0].arguments[0], { idx: 4, item: passionfruit });
			wrapper.off('add', onAdd);
		});

		it("removes model from collection", t => {
			wrapper = new CollectionWrapper(collection);
			wrapper.on('remove', getIdx);
			collection.remove(20);
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'banana', 'orange', 'apple' ]);
			assert.strictEqual(idx, 1);
			wrapper.off('remove', getIdx);
		});
	});

	describe("filter", () => {
		it("returns filtered item set", () => {
			wrapper = new CollectionWrapper(collection);
			assert.deepStrictEqual(wrapper.filter(m => m.fruit.length <= 6).map(m => m.fruit), [ 'banana', 'orange', 'apple' ]);
		});
	});

	describe("atIndex", () => {
		it("returns the item found at index", () => {
			wrapper = new CollectionWrapper(collection);
			assert.partialDeepStrictEqual(wrapper.atIndex(2), items[30]);
		});

		it("returns undefined when index is out of bounds", () => {
			wrapper = new CollectionWrapper(collection);
			assert.strictEqual(wrapper.atIndex(-1), undefined);
			assert.strictEqual(wrapper.atIndex(collection.length), undefined);
		});

		it("returns undefined when index is out of bounds of sliced collection", () => {
			wrapper = new CollectionWrapper(collection, {
				begin: 1,
				end: -1
			});
			assert.strictEqual(wrapper.atIndex(-1), undefined);
			assert.strictEqual(wrapper.atIndex(collection.length - 2), undefined);
		});

		it("returns the item found at index with filter", () => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			assert.partialDeepStrictEqual(wrapper.atIndex(2), items[40]);
		});
	});

	describe("indexOf", () => {
		it("returns the index of item in collection", () => {
			wrapper = new CollectionWrapper(collection);
			assert.strictEqual(wrapper.indexOf(collection.atIndex(2)), 2);
		});

		it("returns the index of item in sliced collection", () => {
			wrapper = new CollectionWrapper(collection, {
				begin: 1,
				end: -1
			});
			assert.strictEqual(wrapper.indexOf(collection.atIndex(1)), 0);
			assert.strictEqual(wrapper.indexOf(collection.atIndex(2)), 1);
		});

		it("returns -1 when item is not in the collection", () => {
			wrapper = new CollectionWrapper(collection);
			assert.strictEqual(wrapper.indexOf(items[50]), -1);
		});

		it("returns -1 when item is not included in sliced collection", () => {
			wrapper = new CollectionWrapper(collection, {
				begin: 1,
				end: -1
			});
			assert.strictEqual(wrapper.indexOf(collection.atIndex(0)), -1);
			assert.strictEqual(wrapper.indexOf(collection.atIndex(3)), -1);
		});

		it("returns the index of item in filtered collection", () => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			assert.strictEqual(wrapper.indexOf(collection.atIndex(0)), 0);
			assert.strictEqual(wrapper.indexOf(collection.atIndex(2)), 1);
			assert.strictEqual(wrapper.indexOf(collection.atIndex(3)), 2);
		});

		it("returns -1 when item is excluded from filtered collection", () => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			assert.strictEqual(wrapper.indexOf(collection.atIndex(1)), -1);
		});

		it("returns -1 when item is not in a filtered collection", () => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			assert.strictEqual(wrapper.indexOf(items[50]), -1);
		});
	});

	describe("opt.compare", () => {
		it("propagates a sorted collection", () => {
			wrapper = new CollectionWrapper(collection, {
				compare: (a, b) => a.fruit.localeCompare(b.fruit)
			});
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'apple', 'banana', 'orange', 'pineapple' ]);
		});

		it("adds new model in sorted collection", t => {
			wrapper = new CollectionWrapper(collection, {
				compare: (a, b) => a.fruit.localeCompare(b.fruit)
			});
			attachRecorder();
			collection.add({ id: 50, fruit: 'passionfruit' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'apple', 'banana', 'orange', 'passionfruit', 'pineapple' ]);
			assertEvents([{ event: "add", idx: 3 }]);
		});

		it("removes model from sorted collection", t => {
			wrapper = new CollectionWrapper(collection, {
				compare: (a, b) => a.fruit.localeCompare(b.fruit)
			});
			attachRecorder();
			collection.remove(10);
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'apple', 'orange', 'pineapple' ]);
			assertEvents([{ event: "remove", idx: 1 }]);
		});

		it("removes the requested model when two models sort equally", t => {
			wrapper = new CollectionWrapper(collection, {
				compare: (a, b) => a.fruit.length - b.fruit.length
			});
			attachRecorder();
			collection.remove(30);
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'apple', 'banana', 'pineapple' ]);
			assertEvents([{ event: "remove", idx: 2, item: items[30] }]);
		});

		it("reports the filtered index when two models map to the same value", t => {
			wrapper = new CollectionWrapper(collection, {
				map: m => m.fruit.length,
				compare: (a, b) => a - b,
				filter: m => m.id !== 40
			});
			attachRecorder();
			collection.remove(30);
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.toArray(), [ 6, 9 ]);
			assertEvents([{ event: "remove", idx: 1, item: 6 }]);
		});

		it("keeps visible models when a hidden model sorts equally", t => {
			wrapper = new CollectionWrapper(collection, {
				compare: () => 0,
				filter: m => m.id !== 10
			});
			attachRecorder();
			collection.remove(10);
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.id), [ 20, 30, 40 ]);
			assertEvents([]);
		});

		it("removes a model whose sort value changes before the remove event is delivered", t => {
			wrapper = new CollectionWrapper(collection, {
				compare: (a, b) => a.fruit.localeCompare(b.fruit)
			});
			attachRecorder();
			const item = collection.get(40);
			collection.remove(40);
			item.set({ fruit: 'plum' });
			t.mock.timers.runAll();

			assert.deepStrictEqual(wrapper.map(m => m.id), [ 10, 30, 20 ]);
			assertEvents([{ event: 'remove', item, idx: 0 }]);
		});

		it("moves model from sorted collection on model change affecting sorting", t => {
			wrapper = new CollectionWrapper(collection, {
				compare: (a, b) => a.fruit.localeCompare(b.fruit)
			});
			attachRecorder();
			collection.get(10).set({ fruit: 'passionfruit' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'apple', 'orange', 'passionfruit', 'pineapple' ]);
			assertEvents([
				{ event: 'remove', idx: 1 },
				{ event: 'add', idx: 2 }
			]);
		});

		it("emits no event from sorted collection on model change not affecting sorting", t => {
			wrapper = new CollectionWrapper(collection, {
				compare: (a, b) => a.fruit.localeCompare(b.fruit)
			});
			attachRecorder();
			collection.get(10).set({ fruit: 'kiwi' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'apple', 'kiwi', 'orange', 'pineapple' ]);
			assert.strictEqual(recordedEvents.length, 0);
		});

		it("moves newly added model on model change affecting sorting", t => {
			wrapper = new CollectionWrapper(collection, {
				compare: (a, b) => a.fruit.localeCompare(b.fruit)
			});
			attachRecorder();
			collection.add(items[50]);
			t.mock.timers.runAll();
			collection.get(50).set({ fruit: 'passionfruit' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'apple', 'banana', 'orange', 'passionfruit', 'pineapple' ]);
			assertEvents([
				{ event: "add", idx: 2 },
				{ event: "remove", idx: 2 },
				{ event: "add", idx: 3 },
			]);
		});
	});

	describe("opt.filter", () => {
		it("propagates a filtered collection", () => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'banana', 'orange', 'apple' ]);
		});

		it("adds new model in filtered collection", t => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			attachRecorder();
			collection.add(items[50]);
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'banana', 'orange', 'apple', 'kiwi' ]);
			assertEvents([{ event: "add", idx: 3 }]);
		});

		it("removes model from filtered collection", t => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			attachRecorder();
			collection.remove(30);
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'banana', 'apple' ]);
			assertEvents([{ event: "remove", idx: 1 }]);
		});

		it("does not trigger event on adding filtered model to collection", t => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			attachRecorder();
			collection.add({ id: 50, fruit: 'passionfruit' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'banana', 'orange', 'apple' ]);
			assert.strictEqual(recordedEvents.length, 0);
		});

		it("does not trigger event on removing filtered model from collection", t => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			attachRecorder();
			collection.remove(20);
			t.mock.timers.runAll();
			assert.strictEqual(recordedEvents.length, 0);
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'banana', 'orange', 'apple' ]);
		});

		it("adds filtered model on model change making filter true", t => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			attachRecorder();
			let model = collection.get(20);
			model.set({ fruit: 'kiwi' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'banana', 'kiwi', 'orange', 'apple' ]);
			assertEvents([{ event: "add", idx: 1 }]);
		});

		it("removes filtered model on model change making filter false", t => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			attachRecorder();
			collection.get(10).set({ fruit: 'passionfruit' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'orange', 'apple' ]);
			assertEvents([{ event: "remove", idx: 0 }]);
		});

		it("removes newly added model on model change making filter false", t => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			attachRecorder();
			collection.add(items[50]);
			t.mock.timers.runAll();
			collection.get(50).set({ fruit: 'passionfruit' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'banana', 'orange', 'apple' ]);
			assertEvents([
				{ event: "add", idx: 3 },
				{ event: "remove", idx: 3 }
			]);
		});

		it("adds newly added filtered model on model change making filter true", t => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			attachRecorder();
			collection.add({ id: 50, fruit: 'passionfruit' });
			t.mock.timers.runAll();
			collection.get(50).set({ fruit: 'kiwi' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'banana', 'orange', 'apple', 'kiwi' ]);
			assertEvents([
				{ event: "add", idx: 3 }
			]);
		});
	});

	describe("opt.map", () => {
		it("propagates a mapped collection", () => {
			wrapper = new CollectionWrapper(collection, {
				map: m => ({ id: m.id, fruit: m.fruit.toUpperCase() })
			});
			assert.deepStrictEqual(wrapper.map(m => m.fruit), [ 'BANANA', 'PINEAPPLE', 'ORANGE', 'APPLE' ]);
		});

		it("emits the original mapped object on removal without sorting or filtering", t => {
			wrapper = new CollectionWrapper(collection, {
				map: m => ({ name: m.fruit })
			});
			const mapped = wrapper.atIndex(2);
			attachRecorder();
			collection.remove(30);
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.map(m => m.name), [ 'banana', 'pineapple', 'apple' ]);
			assertEvents([{ event: "remove", idx: 2 }]);
			assert.strictEqual(recordedEvents[0].item, mapped);
		});

		it("removes the mapped value at its filtered index without sorting", t => {
			wrapper = new CollectionWrapper(collection, {
				map: m => m.fruit,
				filter: m => m.id !== 20
			});
			attachRecorder();
			collection.remove(30);
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.toArray(), [ 'banana', 'apple' ]);
			assertEvents([{ event: "remove", idx: 1, item: 'orange' }]);
		});

		it("removes the changed model when two models initially map to the same value", t => {
			collection = new Collection({
				modelFactory: data => new Model({ data }),
				data: [{ id: 1, value: 6 }, { id: 2, value: 6 }]
			});
			wrapper = new CollectionWrapper(collection, {
				map: m => m.value,
				compare: (a, b) => a - b
			});
			const second = collection.get(2);
			second.set({ value: 7 });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.toArray(), [ 6, 7 ]);

			attachRecorder();
			collection.remove(2);
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.toArray(), [ 6 ]);
			assertEvents([{ event: 'remove', idx: 1, item: 7 }]);
		});

		it("tracks the filtered index when a duplicate mapped value changes and moves", t => {
			wrapper = new CollectionWrapper(collection, {
				map: m => m.fruit.length,
				compare: (a, b) => a - b,
				filter: m => m.id !== 40
			});
			attachRecorder();
			collection.get(30).set({ fruit: 'passionfruit' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.toArray(), [ 6, 9, 12 ]);
			assertEvents([
				{ event: 'remove', idx: 1, item: 6 },
				{ event: 'add', idx: 2, item: 12 }
			]);
		});

		it("reports the new filtered index when a mapped value moves toward the start", t => {
			wrapper = new CollectionWrapper(collection, {
				map: m => m.fruit,
				compare: (a, b) => a.localeCompare(b),
				filter: m => m.id !== 40
			});
			attachRecorder();
			collection.get(20).set({ fruit: 'kiwi' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.toArray(), [ 'banana', 'kiwi', 'orange' ]);
			assertEvents([
				{ event: 'remove', idx: 2, item: 'pineapple' },
				{ event: 'add', idx: 1, item: 'kiwi' }
			]);
		});

		it("reports the new last item when a mapped value moves out of a filtered slice", t => {
			wrapper = new CollectionWrapper(collection, {
				map: m => m.fruit,
				compare: (a, b) => a.localeCompare(b),
				filter: m => m.id !== 30,
				begin: -1
			});
			attachRecorder();
			collection.get(20).set({ fruit: 'apricot' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.toArray(), [ 'banana' ]);
			assertEvents([
				{ event: 'remove', idx: 0, item: 'pineapple' },
				{ event: 'add', idx: 0, item: 'banana' }
			]);
		});

		it("replaces mapped value on model change", t => {
			wrapper = new CollectionWrapper(collection, {
				map: m => m.fruit
			});
			attachRecorder();
			let model = collection.get(20);
			model.set({ fruit: 'kiwi' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.toArray(), [ 'banana', 'kiwi', 'orange', 'apple' ]);
			assertEvents([
				{ event: 'remove', idx: 1, item: 'pineapple' },
				{ event: 'add', idx: 1, item: 'kiwi' }
			]);
		});

		it("replaces mapped value on newly added model after model changed", t => {
			wrapper = new CollectionWrapper(collection, {
				map: m => m.fruit
			});
			attachRecorder();
			collection.add({ id: 50, fruit: 'passionfruit' });
			t.mock.timers.runAll();
			collection.get(50).set({ fruit: 'kiwi' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.toArray(), [ 'banana', 'pineapple', 'orange', 'apple', 'kiwi' ]);
			assertEvents([
				{ event: 'add', idx: 4, item: 'passionfruit' },
				{ event: 'remove', idx: 4, item: 'passionfruit' },
				{ event: 'add', idx: 4, item: 'kiwi' }
			]);
		});
	});

	describe("opt.begin", () => {
		const cases = [
			[ 0, [ 'banana', 'pineapple', 'orange', 'apple' ]],
			[ 1, [ 'pineapple', 'orange', 'apple' ]],
			[ 3, [ 'apple' ]],
			[ 4, []],
			[ 5, []],
			[ -1, [ 'apple' ]],
			[ -3, [ 'pineapple', 'orange', 'apple' ]],
			[ -4, [ 'banana', 'pineapple', 'orange', 'apple' ]],
			[ -5, [ 'banana', 'pineapple', 'orange', 'apple' ]],
		];

		for (const [ begin, expected ] of cases) {
			it(`begin=${begin} maps to ${inspect(expected)}`, () => {
				wrapper = new CollectionWrapper(collection, {
					begin
				});
				assert.deepStrictEqual(wrapper.map(m => m.fruit), expected);
			});
		}
	});

	describe("opt.end", () => {
		const cases = [
			[ 0, []],
			[ 1, [ 'banana' ]],
			[ 3, [ 'banana', 'pineapple', 'orange' ]],
			[ 4, [ 'banana', 'pineapple', 'orange', 'apple' ]],
			[ 5, [ 'banana', 'pineapple', 'orange', 'apple' ]],
			[ -1, [ 'banana', 'pineapple', 'orange' ]],
			[ -3, [ 'banana' ]],
			[ -4, []],
			[ -5, []],
		];

		for (const [ end, expected ] of cases) {
			it(`end=${end} maps to ${inspect(expected)}`, () => {
				wrapper = new CollectionWrapper(collection, {
					end
				});
				assert.deepStrictEqual(wrapper.map(m => m.fruit), expected);
			});
		}
	});

	describe("opt.begin & opt.end mapping", () => {
		const cases = [
			[ 1, 0, []],
			[ 1, 1, []],
			[ 1, 3, [ 'pineapple', 'orange' ]],
			[ 1, 5, [ 'pineapple', 'orange', 'apple' ]],
			[ 1, -4, []],
			[ 1, -2, [ 'pineapple' ]],
			[ 1, -1, [ 'pineapple', 'orange' ]],
			[ 2, 0, []],
			[ 2, 2, []],
			[ 2, 3, [ 'orange' ]],
			[ 2, -4, []],
			[ 2, -1, [ 'orange' ]],
			[ 4, 0, []],
			[ 4, 5, []],
			[ -4, 0, []],
			[ -4, 1, [ 'banana' ]],
			[ -4, 3, [ 'banana', 'pineapple', 'orange' ]],
			[ -4, 5, [ 'banana', 'pineapple', 'orange', 'apple' ]],
			[ -4, -4, []],
			[ -4, -2, [ 'banana', 'pineapple' ]],
			[ -4, -1, [ 'banana', 'pineapple', 'orange' ]],
			[ -2, 0, []],
			[ -2, 2, []],
			[ -2, 3, [ 'orange' ]],
			[ -2, -4, []],
			[ -2, -1, [ 'orange' ]],
			[ -1, 0, []],
			[ -1, 5, [ 'apple' ]],
		];

		for (const [ begin, end, expected ] of cases) {
			it(`begin=${begin}, end=${end} maps to ${inspect(expected)}`, () => {
				wrapper = new CollectionWrapper(collection, {
					begin,
					end
				});
				assert.deepStrictEqual(wrapper.map(m => m.fruit), expected);
			});
		}
	});

	describe("opt.begin & opt.end iteration", () => {
		const cases = [
			[ 1, 0, []],
			[ 1, 1, []],
			[ 1, 3, [ 'pineapple', 'orange' ]],
			[ 1, 5, [ 'pineapple', 'orange', 'apple' ]],
			[ 1, -4, []],
			[ 1, -2, [ 'pineapple' ]],
			[ 1, -1, [ 'pineapple', 'orange' ]],
			[ 2, 0, []],
			[ 2, 2, []],
			[ 2, 3, [ 'orange' ]],
			[ 2, -4, []],
			[ 2, -1, [ 'orange' ]],
			[ 4, 0, []],
			[ 4, 5, []],
			[ -4, 0, []],
			[ -4, 1, [ 'banana' ]],
			[ -4, 3, [ 'banana', 'pineapple', 'orange' ]],
			[ -4, 5, [ 'banana', 'pineapple', 'orange', 'apple' ]],
			[ -4, -4, []],
			[ -4, -2, [ 'banana', 'pineapple' ]],
			[ -4, -1, [ 'banana', 'pineapple', 'orange' ]],
			[ -2, 0, []],
			[ -2, 2, []],
			[ -2, 3, [ 'orange' ]],
			[ -2, -4, []],
			[ -2, -1, [ 'orange' ]],
			[ -1, 0, []],
			[ -1, 5, [ 'apple' ]],
		];

		for (const [ begin, end, expected ] of cases) {
			it(`begin=${begin}, end=${end} iterates over ${inspect(expected)}`, () => {
				wrapper = new CollectionWrapper(collection, {
					begin,
					end
				});
				assert.deepStrictEqual(wrapper.map(m => m.fruit), expected);
				// Test iterator
				let list = [];
				for (let item of wrapper) {
					list.push(item.fruit);
				}
				assert.deepStrictEqual(list, expected);
			});
		}
	});

	describe("add event on sliced collection", () => {
		const cases = [
			// No slicing
			[ 0, null, 0, [ 'kiwi', 'banana', 'pineapple', 'orange', 'apple' ]],
			// Begin bound to start
			[ 0, null, 2, [ 'banana', 'pineapple', 'kiwi', 'orange', 'apple' ]],
			[ 0, null, 4, [ 'banana', 'pineapple', 'orange', 'apple', 'kiwi' ]],
			[ 1, null, 0, [ 'banana', 'pineapple', 'orange', 'apple' ]],
			[ 1, null, 2, [ 'pineapple', 'kiwi', 'orange', 'apple' ]],
			[ 1, null, 4, [ 'pineapple', 'orange', 'apple', 'kiwi' ]],
			[ 4, null, 0, [ 'apple' ]],
			[ 4, null, 2, [ 'apple' ]],
			[ 4, null, 4, [ 'kiwi' ]],
			[ 5, null, 2, []],
			[ 6, null, 2, []],
			// Begin bound to end
			[ -6, null, 0, [ 'kiwi', 'banana', 'pineapple', 'orange', 'apple' ]],
			[ -6, null, 2, [ 'banana', 'pineapple', 'kiwi', 'orange', 'apple' ]],
			[ -6, null, 4, [ 'banana', 'pineapple', 'orange', 'apple', 'kiwi' ]],
			[ -5, null, 0, [ 'kiwi', 'banana', 'pineapple', 'orange', 'apple' ]],
			[ -5, null, 2, [ 'banana', 'pineapple', 'kiwi', 'orange', 'apple' ]],
			[ -5, null, 4, [ 'banana', 'pineapple', 'orange', 'apple', 'kiwi' ]],
			[ -3, null, 0, [ 'pineapple', 'orange', 'apple' ]],
			[ -3, null, 2, [ 'kiwi', 'orange', 'apple' ]],
			[ -3, null, 4, [ 'orange', 'apple', 'kiwi' ]],
			[ -1, null, 0, [ 'apple' ]],
			[ -1, null, 2, [ 'apple' ]],
			[ -1, null, 4, [ 'kiwi' ]],
			// End bound to start
			[ 0, 0, 0, []],
			[ 0, 0, 2, []],
			[ 0, 0, 4, []],
			[ 0, 1, 0, [ 'kiwi' ]],
			[ 0, 1, 2, [ 'banana' ]],
			[ 0, 1, 4, [ 'banana' ]],
			[ 0, 4, 0, [ 'kiwi', 'banana', 'pineapple', 'orange' ]],
			[ 0, 4, 2, [ 'banana', 'pineapple', 'kiwi', 'orange' ]],
			[ 0, 4, 4, [ 'banana', 'pineapple', 'orange', 'apple' ]],
			[ 0, 5, 0, [ 'kiwi', 'banana', 'pineapple', 'orange', 'apple' ]],
			[ 0, 5, 4, [ 'banana', 'pineapple', 'orange', 'apple', 'kiwi' ]],
			[ 0, 6, 0, [ 'kiwi', 'banana', 'pineapple', 'orange', 'apple' ]],
			[ 0, 6, 4, [ 'banana', 'pineapple', 'orange', 'apple', 'kiwi' ]],
			// End bound to end
			[ 0, -6, 0, []],
			[ 0, -6, 4, []],
			[ 0, -5, 0, []],
			[ 0, -5, 4, []],
			[ 0, -4, 0, [ 'kiwi' ]],
			[ 0, -4, 1, [ 'banana' ]],
			[ 0, -4, 4, [ 'banana' ]],
			[ 0, -3, 0, [ 'kiwi', 'banana' ]],
			[ 0, -3, 1, [ 'banana', 'kiwi' ]],
			[ 0, -3, 2, [ 'banana', 'pineapple' ]],
			[ 0, -3, 4, [ 'banana', 'pineapple' ]],
			[ 0, -1, 0, [ 'kiwi', 'banana', 'pineapple', 'orange' ]],
			[ 0, -1, 2, [ 'banana', 'pineapple', 'kiwi', 'orange' ]],
			[ 0, -1, 4, [ 'banana', 'pineapple', 'orange', 'apple' ]],
			// Begin bound to start and end bound to start
			[ 0, 0, 2, []],
			[ 3, 1, 2, []],
			[ 1, 3, 0, [ 'banana', 'pineapple' ]],
			[ 1, 3, 2, [ 'pineapple', 'kiwi' ]],
			[ 1, 3, 4, [ 'pineapple', 'orange' ]],
			[ 2, 2, 0, []],
			[ 2, 4, 0, [ 'pineapple', 'orange' ]],
			[ 2, 4, 2, [ 'kiwi', 'orange' ]],
			[ 2, 4, 4, [ 'orange', 'apple' ]],
			[ 4, 5, 2, [ 'apple' ]],
			[ 4, 5, 4, [ 'kiwi' ]],
			[ 4, 6, 2, [ 'apple' ]],
			[ 4, 6, 4, [ 'kiwi' ]],
			[ 5, 6, 4, []],
			// Begin bound to end and end bound to start
			[ -6, 1, 0, [ 'kiwi' ]],
			[ -6, 1, 4, [ 'banana' ]],
			[ -6, 6, 2, [ 'banana', 'pineapple', 'kiwi', 'orange', 'apple' ]],
			[ -5, 1, 0, [ 'kiwi' ]],
			[ -5, 1, 1, [ 'banana' ]],
			[ -3, 1, 4, []],
			[ -3, 2, 0, []],
			[ -3, 2, 1, []],
			[ -3, 3, 0, [ 'pineapple' ]],
			[ -3, 3, 2, [ 'kiwi' ]],
			[ -3, 3, 4, [ 'orange' ]],
			[ -2, 5, 0, [ 'orange', 'apple' ]],
			[ -2, 5, 4, [ 'apple', 'kiwi' ]],
			[ -1, 1, 0, []],
			[ -1, 1, 4, []],
			[ -1, 6, 0, [ 'apple' ]],
			[ -1, 6, 4, [ 'kiwi' ]],
			// Begin bound to start and end bound to end
			[ 2, -5, 0, []],
			[ 2, -5, 2, []],
			[ 2, -5, 4, []],
			[ 2, -3, 0, []],
			[ 2, -3, 2, []],
			[ 2, -3, 4, []],
			[ 2, -1, 0, [ 'pineapple', 'orange' ]],
			[ 2, -1, 2, [ 'kiwi', 'orange' ]],
			[ 2, -1, 4, [ 'orange', 'apple' ]],
			[ 4, -1, 0, []],
			[ 4, -1, 4, []],
			[ 5, -1, 4, []],
			// Begin bound to end and end bound to end
			[ -6, -6, 0, []],
			[ -6, -4, 0, [ 'kiwi' ]],
			[ -6, -4, 1, [ 'banana' ]],
			[ -5, -6, 0, []],
			[ -5, -4, 0, [ 'kiwi' ]],
			[ -5, -4, 1, [ 'banana' ]],
			[ -3, -3, 2, []],
			[ -3, -3, 3, []],
			[ -3, -1, 0, [ 'pineapple', 'orange' ]],
			[ -3, -1, 2, [ 'kiwi', 'orange' ]],
			[ -3, -1, 4, [ 'orange', 'apple' ]],
		];

		for (const [ i, [ begin, end, idx, expected ]] of cases.entries()) {
			it(`#${i + 1} adding kiwi at index ${idx} with begin=${begin}, end=${end} yields ${inspect(expected)}`, t => {
				wrapper = new CollectionWrapper(collection, {
					begin,
					end
				});
				attachRecorder();
				let arr = wrapper.toArray();
				let kiwi = { id: 50, fruit: 'kiwi' };
				collection.add(kiwi, idx);
				t.mock.timers.runAll();
				try {
					assert.deepStrictEqual(wrapper.map(m => m.fruit), expected);
					assert.strictEqual(wrapper.length, expected.length);
					for (let e of recordedEvents) {
						switch (e.event) {
							case 'add':
								assert.ok(e.idx >= 0 && e.idx <= arr.length);
								arr.splice(e.idx, 0, e.item);
								break;
							case 'remove':
								assert.ok(e.idx >= 0 && e.idx < arr.length);
								assert.strictEqual(e.item.fruit, arr[e.idx].fruit);
								arr.splice(e.idx, 1);
								break;
						}
					}
					assert.deepStrictEqual(arr.map(m => m.fruit), expected);
				} catch (err) {
					err.message = `${err.message}\n\nevents:\n\t${JSON.stringify(recordedEvents.map(e => ({ event: e.event, idx: e.idx, fruit: e.item.fruit })), null, 2)}`;
					throw err;
				}
			});
		}
	});

	describe("remove event on sliced collection", () => {
		const cases = [
			// No slicing
			[ 0, null, 0, [ 'pineapple', 'orange', 'apple' ]],
			[ 0, null, 2, [ 'banana', 'pineapple', 'apple' ]],
			[ 0, null, 3, [ 'banana', 'pineapple', 'orange' ]],
			// Begin bound to start
			[ 1, null, 0, [ 'orange', 'apple' ]],
			[ 1, null, 2, [ 'pineapple', 'apple' ]],
			[ 1, null, 3, [ 'pineapple', 'orange' ]],
			[ 2, null, 0, [ 'apple' ]],
			[ 2, null, 3, [ 'orange' ]],
			[ 4, null, 3, []],
			// Begin bound to end
			[ -5, null, 0, [ 'pineapple', 'orange', 'apple' ]],
			[ -5, null, 3, [ 'banana', 'pineapple', 'orange' ]],
			[ -4, null, 0, [ 'pineapple', 'orange', 'apple' ]],
			[ -4, null, 3, [ 'banana', 'pineapple', 'orange' ]],
			[ -2, null, 0, [ 'orange', 'apple' ]],
			[ -2, null, 1, [ 'orange', 'apple' ]],
			[ -2, null, 2, [ 'pineapple', 'apple' ]],
			[ -2, null, 3, [ 'pineapple', 'orange' ]],
			[ -1, null, 0, [ 'apple' ]],
			[ -1, null, 3, [ 'orange' ]],
			// End bound to start
			[ 0, 0, 0, []],
			[ 0, 0, 2, []],
			[ 0, 0, 3, []],
			[ 0, 1, 0, [ 'pineapple' ]],
			[ 0, 1, 2, [ 'banana' ]],
			[ 0, 1, 3, [ 'banana' ]],
			[ 0, 3, 0, [ 'pineapple', 'orange', 'apple' ]],
			[ 0, 3, 2, [ 'banana', 'pineapple', 'apple' ]],
			[ 0, 3, 3, [ 'banana', 'pineapple', 'orange' ]],
			[ 0, 4, 2, [ 'banana', 'pineapple', 'apple' ]],
			[ 0, 4, 3, [ 'banana', 'pineapple', 'orange' ]],
			[ 0, 5, 0, [ 'pineapple', 'orange', 'apple' ]],
			[ 0, 6, 3, [ 'banana', 'pineapple', 'orange' ]],
			// End bound to end
			[ 0, -4, 0, []],
			[ 0, -4, 3, []],
			[ 0, -3, 0, []],
			[ 0, -3, 1, []],
			[ 0, -3, 3, []],
			[ 0, -2, 0, [ 'pineapple' ]],
			[ 0, -2, 2, [ 'banana' ]],
			[ 0, -2, 3, [ 'banana' ]],
			[ 0, -1, 0, [ 'pineapple', 'orange' ]],
			[ 0, -1, 1, [ 'banana', 'orange' ]],
			[ 0, -1, 2, [ 'banana', 'pineapple' ]],
			[ 0, -1, 3, [ 'banana', 'pineapple' ]],
			// Begin bound to start and end bound to start
			[ 0, 0, 2, []],
			[ 3, 1, 2, []],
			[ 1, 2, 3, [ 'pineapple' ]],
			[ 1, 3, 0, [ 'orange', 'apple' ]],
			[ 1, 3, 2, [ 'pineapple', 'apple' ]],
			[ 1, 3, 3, [ 'pineapple', 'orange' ]],
			[ 2, 2, 0, []],
			[ 2, 4, 0, [ 'apple' ]],
			[ 2, 4, 2, [ 'apple' ]],
			[ 2, 4, 3, [ 'orange' ]],
			[ 3, 4, 0, []],
			[ 3, 4, 2, []],
			[ 3, 4, 3, []],
			[ 4, 5, 0, []],
			[ 4, 5, 3, []],
			// Begin bound to end and end bound to start
			[ -5, 1, 0, [ 'pineapple' ]],
			[ -5, 1, 1, [ 'banana' ]],
			[ -4, 1, 0, [ 'pineapple' ]],
			[ -4, 1, 1, [ 'banana' ]],
			[ -3, 1, 0, [ 'pineapple' ]],
			[ -3, 1, 1, [ 'banana' ]],
			[ -3, 3, 0, [ 'pineapple', 'orange', 'apple' ]],
			[ -3, 3, 2, [ 'banana', 'pineapple', 'apple' ]],
			[ -3, 3, 3, [ 'banana', 'pineapple', 'orange' ]],
			[ -2, 1, 0, []],
			[ -2, 1, 1, []],
			[ -2, 1, 2, []],
			[ -2, 1, 3, []],
			[ -1, 4, 2, [ 'apple' ]],
			[ -1, 4, 3, [ 'orange' ]],
			[ -1, 5, 2, [ 'apple' ]],
			[ -1, 5, 3, [ 'orange' ]],
			// Begin bound to start and end bound to end
			[ 2, -5, 0, []],
			[ 2, -5, 2, []],
			[ 2, -4, 0, []],
			[ 2, -4, 2, []],
			[ 2, -1, 0, []],
			[ 2, -1, 1, []],
			[ 2, -1, 2, []],
			[ 1, -1, 0, [ 'orange' ]],
			[ 1, -1, 1, [ 'orange' ]],
			[ 1, -1, 2, [ 'pineapple' ]],
			[ 1, -1, 3, [ 'pineapple' ]],
			[ 3, -1, 2, []],
			[ 3, -1, 3, []],
			[ 4, -1, 3, []],
			// Begin bound to end and end bound to end
			[ -5, -5, 0, []],
			[ -4, -3, 0, []],
			[ -3, -3, 0, []],
			[ -3, -2, 0, [ 'pineapple' ]],
			[ -3, -2, 1, [ 'banana' ]],
			[ -3, -2, 3, [ 'banana' ]],
			[ -3, -1, 0, [ 'pineapple', 'orange' ]],
			[ -3, -1, 1, [ 'banana', 'orange' ]],
			[ -3, -1, 2, [ 'banana', 'pineapple' ]],
			[ -3, -1, 3, [ 'banana', 'pineapple' ]],
			[ -2, -3, 2, []],
			[ -2, -2, 2, []],
			[ -2, -2, 3, []],
			[ -2, -1, 0, [ 'orange' ]],
			[ -2, -1, 1, [ 'orange' ]],
			[ -2, -1, 2, [ 'pineapple' ]],
			[ -2, -1, 3, [ 'pineapple' ]],
			[ -1, -1, 0, []],
			[ -1, -1, 3, []],
			[ -1, -3, 1, []],
		];

		for (const [ i, [ begin, end, idx, expected ]] of cases.entries()) {
			it(`#${i + 1} removing index ${idx} with begin=${begin}, end=${end} yields ${inspect(expected)}`, t => {
				wrapper = new CollectionWrapper(collection, {
					begin,
					end
				});
				attachRecorder();
				let arr = wrapper.toArray();
				collection.remove(collection.atIndex(idx).id);
				t.mock.timers.runAll();
				try {
					assert.deepStrictEqual(wrapper.map(m => m.fruit), expected);
					assert.strictEqual(wrapper.length, expected.length);
					for (let e of recordedEvents) {
						switch (e.event) {
							case 'add':
								assert.ok(e.idx >= 0 && e.idx <= arr.length);
								arr.splice(e.idx, 0, e.item);
								break;
							case 'remove':
								assert.ok(e.idx >= 0 && e.idx < arr.length);
								assert.strictEqual(e.item.fruit, arr[e.idx].fruit);
								arr.splice(e.idx, 1);
								break;
						}
					}
					assert.deepStrictEqual(arr.map(m => m.fruit), expected);
				} catch (err) {
					err.message = `${err.message}\n\nevents:\n\t${JSON.stringify(recordedEvents.map(e => ({ event: e.event, idx: e.idx, fruit: e.item.fruit })), null, 2)}`;
					throw err;
				}
			});
		}
	});

	describe("iterator", () => {
		it("iterates over each item in collection", () => {
			wrapper = new CollectionWrapper(collection);
			let arr = wrapper.toArray();
			for (let item of wrapper) {
				let expected = arr.shift();
				assert.strictEqual(item, expected);
			}
			assert.strictEqual(arr.length, 0);
		});

		it("iterates over each item in filtered collection", () => {
			wrapper = new CollectionWrapper(collection, {
				filter: m => m.fruit.length <= 6
			});
			let arr = wrapper.toArray();
			for (let item of wrapper) {
				let expected = arr.shift();
				assert.strictEqual(item, expected);
			}
			assert.strictEqual(arr.length, 0);
		});
	});

	describe("setCollection", () => {
		describe("emits remove and add events", () => {
			const cases = [
				[ // No change
					[ "foo", 42, true ],
					[ "foo", 42, true ],
					0,
				],
				[ // Remove last
					[ "foo", 42, true ],
					[ "foo", 42 ],
					1,
				],
				[ // Remove mid
					[ "foo", 42, true ],
					[ "foo", true ],
					1,
				],
				[ // Remove first
					[ "foo", 42, true ],
					[ 42, true ],
					1,
				],
				[ // Add last
					[ "foo", 42 ],
					[ "foo", 42, true ],
					1,
				],
				[ // Add mid
					[ "foo", true ],
					[ "foo", 42, true ],
					1,
				],
				[ // Add first
					[ 42, true ],
					[ "foo", 42, true ],
					1,
				],
				[ // Replace last
					[ "foo", 42, true ],
					[ "foo", 42, "bar" ],
					2,
				],
				[ // Replace mid
					[ "foo", 42, true ],
					[ "foo", "bar", true ],
					2,
				],
				[ // Replace first
					[ "foo", 42, true ],
					[ "bar", 42, true ],
					2,
				],
			];

			for (const [ firstCollection, secondCollection, expectedEvents ] of cases) {
				it(`changing ${inspect(firstCollection)} to ${inspect(secondCollection)} emits ${expectedEvents} events`, t => {
					wrapper = new CollectionWrapper(firstCollection);
					let arr = wrapper.toArray();
					attachRecorder();
					wrapper.setCollection(secondCollection);
					t.mock.timers.runAll();
					try {
						assert.deepStrictEqual(wrapper.toArray(), secondCollection);
						assert.strictEqual(recordedEvents.length, expectedEvents);
						for (let e of recordedEvents) {
							switch (e.event) {
								case 'add':
									assert.ok(e.idx >= 0 && e.idx <= arr.length);
									arr.splice(e.idx, 0, e.item);
									break;
								case 'remove':
									assert.ok(e.idx >= 0 && e.idx < arr.length);
									assert.strictEqual(e.item, arr[e.idx]);
									arr.splice(e.idx, 1);
									break;
							}
						}
						assert.deepStrictEqual(arr, secondCollection);
					} catch (err) {
						err.message = `${err.message}\n\nevents:\n\t${JSON.stringify(recordedEvents.map(e => ({ event: e.event, idx: e.idx, item: e.item })), null, 2)}`;
						throw err;
					}
				});
			}
		});
	});

});
