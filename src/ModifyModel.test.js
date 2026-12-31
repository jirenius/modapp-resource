import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Model from './Model.js';
import ModifyModel from './ModifyModel.js';

describe("ModifyModel.toJSON", () => {
	it("serializes current properties and nested models without a definition", t => {
		const child = new Model({ data: { id: 2 }});
		const model = new ModifyModel({ name: 'original', child }, { props: { name: 'edited' }});
		t.after(() => model.dispose());

		const expected = { name: 'edited', child: { id: 2 }, isModified: true };
		assert.deepStrictEqual(model.toJSON(), expected);
		assert.deepStrictEqual(JSON.parse(JSON.stringify(model)), expected);
	});
});
