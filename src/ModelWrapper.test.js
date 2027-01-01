import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Model from './Model.js';
import ModelWrapper from './ModelWrapper.js';
import eventBus, { EventBus } from 'modapp-eventbus';

describe("ModelWrapper", () => {
	let items;
	let models;
	let model;
	let nestedModel;
	let wrapper;
	let recordedEvents;
	let recorderAttached;
	const eventRecorder = event => e => recordedEvents.push(Object.assign(e, { event }));

	function attachRecorder() {
		if (!recorderAttached && wrapper) {
			recorderAttached = { change: eventRecorder('change') };
			wrapper.on('change', recorderAttached.change);
		}
	}

	function detachRecorder() {
		if (recorderAttached) {
			wrapper.off('change', recorderAttached.change);
			recorderAttached = null;
		}
	}

	beforeEach(t => {
		t.mock.timers.enable({ apis: [ 'setTimeout' ] });

		// Clear eventbus listeners
		eventBus._evs = {};

		items = {
			10: { id: 10, fruit: 'banana', hidden: true },
			20: { id: 20, fruit: 'pineapple' },
			30:	{ id: 30, fruit: 'orange', hidden: true },
			40:	{ id: 40, fruit: 'apple' },
			50:	{ id: 50, fruit: 'kiwi' }
		};
		models = {
			10: new Model({ data: items[10] }),
			20: new Model({ data: items[20] }),
			30: new Model({ data: items[30] }),
			40: new Model({ data: items[40] }),
			50: new Model({ data: items[50] }),
		};
		model = new Model({ data: {
			40: items[40],
			30: items[30],
			20: items[20],
			10: items[10],
		}});
		nestedModel = new Model({ data: {
			10: models[10],
			20: models[20],
			30: models[30],
			40: models[40],
		}});

		recordedEvents = [];
	});

	afterEach(() => {
		detachRecorder();
		if (wrapper) {
			wrapper.dispose();
			wrapper = null;
		}
		// Validate we dont have any undisposed listeners
		assert.deepStrictEqual(eventBus._evs, {});
	});

	describe("event options", () => {
		it("uses the configured namespace on the default bus", t => {
			wrapper = new ModelWrapper(model, { namespace: 'fruit' });
			const onChange = t.mock.fn();
			eventBus.on(wrapper, 'fruit.change', onChange);
			model.set({ 10: items[50] });
			t.mock.timers.runAll();
			eventBus.off(wrapper, 'fruit.change', onChange);

			assert.strictEqual(onChange.mock.callCount(), 1);
			assert.deepStrictEqual(onChange.mock.calls[0].arguments[0], { 10: items[10] });
		});

		it("uses the configured bus for change events and listener registration", t => {
			const bus = new EventBus();
			wrapper = new ModelWrapper(model, { eventBus: bus });
			const onChange = t.mock.fn();
			const onBusChange = t.mock.fn();
			bus.on(wrapper, 'modelWrapper.change', onBusChange);
			wrapper.on('change', onChange);
			model.set({ 10: items[50] });
			t.mock.timers.runAll();
			wrapper.off('change', onChange);
			model.set({ 10: items[10] });
			t.mock.timers.runAll();
			bus.off(wrapper, 'modelWrapper.change', onBusChange);

			assert.strictEqual(onBusChange.mock.callCount(), 2);
			assert.strictEqual(onChange.mock.callCount(), 1);
			assert.strictEqual(onChange.mock.calls[0].arguments[1], wrapper);
		});
	});

	describe("props", () => {
		it("returns items as model properties", () => {
			wrapper = new ModelWrapper(model);
			assert.partialDeepStrictEqual(wrapper.props, {
				10: { id: 10, fruit: 'banana' },
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'orange' },
				40:	{ id: 40, fruit: 'apple' }
			});
		});

		it("returns filtered items as model properties", () => {
			wrapper = new ModelWrapper(model, { filter: (k, v) => !v.hidden });
			assert.partialDeepStrictEqual(wrapper.props, {
				20: { id: 20, fruit: 'pineapple' },
				40:	{ id: 40, fruit: 'apple' }
			});
		});

		it("returns mapped items as model properties", () => {
			wrapper = new ModelWrapper(model, { map: (k, v) => v.fruit });
			assert.partialDeepStrictEqual(wrapper.props, {
				10: 'banana',
				20: 'pineapple',
				30:	'orange',
				40:	'apple'
			});
		});

		it("returns mapped and filtered items as model properties", () => {
			wrapper = new ModelWrapper(model, { filter: (k, v) => !v.hidden, map: (k, v) => v.fruit });
			assert.partialDeepStrictEqual(wrapper.props, {
				20: 'pineapple',
				40:	'apple'
			});
		});
	});

	describe("toJSON", () => {
		it("returns json object", () => {
			wrapper = new ModelWrapper(model);
			assert.deepStrictEqual(wrapper.toJSON(), {
				10: { id: 10, fruit: 'banana', hidden: true },
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'orange', hidden: true },
				40:	{ id: 40, fruit: 'apple' }
			});
		});

		it("returns filtered json object", () => {
			wrapper = new ModelWrapper(model, { filter: (k, v) => !v.hidden });
			assert.deepStrictEqual(wrapper.toJSON(), {
				20: { id: 20, fruit: 'pineapple' },
				40:	{ id: 40, fruit: 'apple' }
			});
		});

		it("returns mapped json object", () => {
			wrapper = new ModelWrapper(model, { map: (k, v) => v.fruit });
			assert.deepStrictEqual(wrapper.toJSON(), {
				10: 'banana',
				20: 'pineapple',
				30:	'orange',
				40:	'apple'
			});
		});

		it("returns filtered and mapped json object", () => {
			wrapper = new ModelWrapper(model, { filter: (k, v) => !v.hidden, map: (k, v) => v.fruit });
			assert.deepStrictEqual(wrapper.toJSON(), {
				20: 'pineapple',
				40:	'apple'
			});
		});
	});

	describe("setModel", () => {
		it("emits change event and returns items as model properties when model is set", t => {
			wrapper = new ModelWrapper(null);
			attachRecorder();

			wrapper.setModel(model);
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				10: { id: 10, fruit: 'banana' },
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'orange' },
				40:	{ id: 40, fruit: 'apple' }
			});

			assert.strictEqual(recordedEvents.length, 1);
			assert.deepStrictEqual(recordedEvents[0], {
				event: 'change',
				10: undefined,
				20: undefined,
				30: undefined,
				40: undefined
			});
		});

		it("emits change event and returns items as model properties when model is set with filter", t => {
			wrapper = new ModelWrapper(null, { filter: (k, v) => !v.hidden });
			attachRecorder();

			wrapper.setModel(model);
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				20: { id: 20, fruit: 'pineapple' },
				40:	{ id: 40, fruit: 'apple' }
			});

			assert.strictEqual(recordedEvents.length, 1);
			assert.deepStrictEqual(recordedEvents[0], {
				event: 'change',
				20: undefined,
				40: undefined
			});
		});

		it("emits change event and returns items as model properties when model is set with map", t => {
			wrapper = new ModelWrapper(null, { map: (k, v) => v.fruit });
			attachRecorder();

			wrapper.setModel(model);
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				10: 'banana',
				20: 'pineapple',
				30:	'orange',
				40:	'apple'
			});

			assert.strictEqual(recordedEvents.length, 1);
			assert.deepStrictEqual(recordedEvents[0], {
				event: 'change',
				10: undefined,
				20: undefined,
				30: undefined,
				40: undefined
			});
		});

		it("emits change event and returns items as model properties when model is unset", t => {
			wrapper = new ModelWrapper(model);
			attachRecorder();

			wrapper.setModel(null);
			t.mock.timers.runAll();

			assert.deepStrictEqual(wrapper.props, {});

			assert.strictEqual(recordedEvents.length, 1);
			assert.deepStrictEqual(recordedEvents[0], {
				event: 'change',
				10: { id: 10, fruit: 'banana', hidden: true },
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'orange', hidden: true },
				40:	{ id: 40, fruit: 'apple' }
			});
		});

		it("emits change event and returns items as model properties when model is unset with filter", t => {
			wrapper = new ModelWrapper(model, { filter: (k, v) => !v.hidden });
			attachRecorder();

			wrapper.setModel(null);
			t.mock.timers.runAll();

			assert.deepStrictEqual(wrapper.props, {});

			assert.strictEqual(recordedEvents.length, 1);
			assert.deepStrictEqual(recordedEvents[0], {
				event: 'change',
				20: { id: 20, fruit: 'pineapple' },
				40:	{ id: 40, fruit: 'apple' }
			});
		});

		it("emits change event and returns items as model properties when model is unset with map", t => {
			wrapper = new ModelWrapper(model, { map: (k, v) => v.fruit });
			attachRecorder();

			wrapper.setModel(null);
			t.mock.timers.runAll();

			assert.deepStrictEqual(wrapper.props, {});

			assert.strictEqual(recordedEvents.length, 1);
			assert.deepStrictEqual(recordedEvents[0], {
				event: 'change',
				10: 'banana',
				20: 'pineapple',
				30:	'orange',
				40:	'apple'
			});
		});

		it("emits no event and when model is set with same keys and values", t => {
			wrapper = new ModelWrapper(model);
			attachRecorder();

			wrapper.setModel(model.props);
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				10: { id: 10, fruit: 'banana' },
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'orange' },
				40:	{ id: 40, fruit: 'apple' }
			});

			assert.strictEqual(recordedEvents.length, 0);
		});

		it("emits no event and when unset model is changed", t => {
			wrapper = new ModelWrapper(model);
			attachRecorder();

			wrapper.setModel(model.props);

			model.set({
				10: undefined,
				30: { id: 30, fruit: 'pear' },
				50: { id: 50, fruit: 'kiwi' }
			});
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				10: { id: 10, fruit: 'banana' },
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'orange' },
				40:	{ id: 40, fruit: 'apple' }
			});

			assert.strictEqual(recordedEvents.length, 0);
		});
	});

	describe("set", () => {
		it("emits change event and returns items as model properties when underlying model is set", t => {
			wrapper = new ModelWrapper(model);
			attachRecorder();

			wrapper.set({
				10: undefined,
				30: { id: 30, fruit: 'pear' },
				50: { id: 50, fruit: 'kiwi' }
			});
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'pear' },
				40:	{ id: 40, fruit: 'apple' },
				50:	{ id: 50, fruit: 'kiwi' }
			});

			assert.strictEqual(recordedEvents.length, 1);
			assert.deepStrictEqual(recordedEvents[0], {
				event: 'change',
				10: items[10],
				30: items[30],
				50: undefined
			});
		});

		it("emits change event and returns items as model properties when underlying model is set when filtered", t => {
			wrapper = new ModelWrapper(model, { filter: (k, v) => !v.hidden });
			attachRecorder();

			wrapper.set({
				10: undefined,
				30: { id: 30, fruit: 'pear' },
				50: { id: 50, fruit: 'kiwi' }
			});
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'pear' },
				40:	{ id: 40, fruit: 'apple' },
				50:	{ id: 50, fruit: 'kiwi' }
			});

			assert.strictEqual(recordedEvents.length, 1);
			assert.deepStrictEqual(recordedEvents[0], {
				event: 'change',
				30: undefined,
				50: undefined
			});
		});

		it("emits change event and returns items as model properties when underlying model is set when mapped", t => {
			wrapper = new ModelWrapper(model, { map: (k, v) => v.fruit });
			attachRecorder();

			wrapper.set({
				10: undefined,
				30: { id: 30, fruit: 'pear' },
				50: { id: 50, fruit: 'kiwi' }
			});
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				20: 'pineapple',
				30:	'pear',
				40:	'apple',
				50:	'kiwi'
			});

			assert.strictEqual(recordedEvents.length, 1);
			assert.deepStrictEqual(recordedEvents[0], {
				event: 'change',
				10: items[10].fruit,
				30: items[30].fruit,
				50: undefined
			});
		});
	});

	describe("keyMap", () => {
		it("removes the previous mapped key when a value is replaced", t => {
			model = new Model({ data: { fruit: 'banana' }});
			wrapper = new ModelWrapper(model, { keyMap: (k, v) => v });
			attachRecorder();

			model.set({ fruit: 'pear' });
			t.mock.timers.runAll();

			assert.deepStrictEqual(wrapper.props, { pear: 'pear' });
			assert.strictEqual(wrapper.banana, undefined);
			assert.strictEqual(wrapper.pear, 'pear');
			assert.deepStrictEqual(recordedEvents, [{ event: 'change', banana: 'banana', pear: undefined }]);
		});

		it("keeps a mapped key reassigned to another property in the same update", t => {
			model = new Model({ data: { first: 'a', second: 'b' }});
			wrapper = new ModelWrapper(model, { keyMap: (k, v) => v, map: k => k });

			model.set({ first: 'b', second: 'c' });
			t.mock.timers.runAll();

			assert.deepStrictEqual(wrapper.props, { b: 'first', c: 'second' });
		});

		it("keeps a mapped key reassigned in an earlier update", t => {
			model = new Model({ data: { first: 'a', second: 'b' }});
			wrapper = new ModelWrapper(model, { keyMap: (k, v) => v, map: k => k });

			model.set({ first: 'b' });
			t.mock.timers.runAll();
			model.set({ second: 'c' });
			t.mock.timers.runAll();

			assert.deepStrictEqual(wrapper.props, { b: 'first', c: 'second' });
		});

		it("preserves the displayed value when a different source leaves a shared key", t => {
			model = new Model({ data: { 10: 'a', 20: 'b', 30: 'b' }});
			wrapper = new ModelWrapper(model, { keyMap: (k, v) => v, map: k => k });
			model.set({ 10: 'b' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.props, { b: '10' });
			attachRecorder();

			model.set({ 30: 'c' });
			t.mock.timers.runAll();

			assert.deepStrictEqual(wrapper.props, { b: '10', c: '30' });
			assert.deepStrictEqual(recordedEvents, [{ event: 'change', c: undefined }]);
		});

		it("keeps visible keys when a hidden property changes its mapped key", t => {
			model = new Model({ data: {
				first: { key: 'a' },
				second: { key: 'b' },
				hidden: { key: 'a', hidden: true }
			}});
			wrapper = new ModelWrapper(model, {
				keyMap: (k, v) => v.key,
				filter: (k, v) => !v.hidden,
				map: k => k
			});
			attachRecorder();

			model.set({ hidden: { key: 'b', hidden: true }});
			t.mock.timers.runAll();

			assert.deepStrictEqual(wrapper.props, { a: 'first', b: 'second' });
			assert.deepStrictEqual(recordedEvents, []);
		});

		it("restores the remaining value when a shared mapped key is vacated", t => {
			model = new Model({ data: { first: 'a', second: 'a' }});
			wrapper = new ModelWrapper(model, { keyMap: (k, v) => v, map: k => k });
			attachRecorder();

			model.set({ second: 'b' });
			t.mock.timers.runAll();

			assert.deepStrictEqual(wrapper.props, { a: 'first', b: 'second' });
			assert.deepStrictEqual(recordedEvents, [{ event: 'change', a: 'second', b: undefined }]);
		});

		it("does not restore deleted source properties when refreshing shared keys", () => {
			const source = { first: 'a', second: 'a' };
			wrapper = new ModelWrapper(source, { keyMap: (k, v) => v, map: k => k });

			delete source.first;
			source.second = 'b';
			wrapper.refresh();
			assert.deepStrictEqual(wrapper.props, { b: 'second' });

			delete source.second;
			wrapper.refresh('second');
			assert.deepStrictEqual(wrapper.props, {});
		});

		it("clears the latest mapped key when a renamed nested model is removed", t => {
			model = new Model({ data: { fruit: models[10] }});
			wrapper = new ModelWrapper(model, { keyMap: (k, v) => v.fruit });

			models[10].set({ fruit: 'pear' });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.props, { pear: models[10] });

			model.set({ fruit: undefined });
			t.mock.timers.runAll();
			assert.deepStrictEqual(wrapper.props, {});
		});
	});

	describe("set nested model", () => {
		it("emits no change event", t => {
			wrapper = new ModelWrapper(nestedModel);
			attachRecorder();

			models[10].set({ fruit: 'pear' });
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				10: { id: 10, fruit: 'pear' },
				20: { id: 20, fruit: 'pineapple' },
				30:	{ id: 30, fruit: 'orange' },
				40:	{ id: 40, fruit: 'apple' }
			});

			assert.strictEqual(recordedEvents.length, 0);
		});

		it("emits change event on filter change adds item", t => {
			wrapper = new ModelWrapper(nestedModel, { filter: (k, v) => !v.hidden });
			attachRecorder();

			models[10].set({ hidden: false });
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				10: { id: 10, fruit: 'banana' },
				20: { id: 20, fruit: 'pineapple' },
				40:	{ id: 40, fruit: 'apple' }
			});

			assert.strictEqual(recordedEvents.length, 1);
			assert.deepStrictEqual(recordedEvents[0], {
				event: 'change',
				10: undefined
			});
		});

		it("emits change event on filter change removes item", t => {
			wrapper = new ModelWrapper(nestedModel, { filter: (k, v) => !v.hidden });
			attachRecorder();

			models[20].set({ hidden: true });
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				40:	{ id: 40, fruit: 'apple' }
			});

			assert.strictEqual(recordedEvents.length, 1);
			assert.partialDeepStrictEqual(recordedEvents[0], {
				event: 'change',
				20: { id: 20, fruit: 'pineapple', hidden: true },
			});
		});

		it("emits change event on model change when mapped", t => {
			wrapper = new ModelWrapper(nestedModel, { map: (k, v) => v.fruit });
			attachRecorder();

			models[10].set({ fruit: 'pear' });
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				10: 'pear',
				20: 'pineapple',
				30: 'orange',
				40:	'apple'
			});

			assert.strictEqual(recordedEvents.length, 1);
			assert.partialDeepStrictEqual(recordedEvents[0], {
				event: 'change',
				10: 'banana',
			});
		});
	});

	describe("set model with nested models", () => {

		it("emits no change event when using filter and removing hidden model", t => {
			wrapper = new ModelWrapper(nestedModel, { filter: (k, v) => !v.hidden });
			attachRecorder();

			wrapper.set({ 10: undefined });
			t.mock.timers.runAll();

			assert.partialDeepStrictEqual(wrapper.props, {
				20:	{ id: 20, fruit: 'pineapple' },
				40:	{ id: 40, fruit: 'apple' }
			});

			assert.strictEqual(recordedEvents.length, 0);
		});

		// it("emits no change event when using map and replacing model with non-model", t => {
		// 	wrapper = new ModelWrapper(nestedModel, { map: (k, v) => v.fruit });
		// 	attachRecorder();

		// 	wrapper.set({ 10: { fruit: 'banana' }});
		// 	t.mock.timers.runAll();

		// 	assert.partialDeepStrictEqual(wrapper.props, {
		// 		10: 'banana',
		// 		20: 'pineapple',
		// 		30: 'orange',
		// 		40:	'apple'
		// 	});

		// 	assert.strictEqual(recordedEvents.length, 0);
		// });
	});
});
