import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Model from './Model.js';
import ModelWrapper from './ModelWrapper.js';
import eventBus from 'modapp-eventbus';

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
