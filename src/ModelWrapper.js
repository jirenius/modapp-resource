import eventBus from 'modapp-eventbus';
import Model from './Model.js';
import { getProps } from './utils.js';

/**
 * A wrapper for a {@link module:modapp~Model}, exposing the underlaying data
 * but can provide mapping of items, or filtering of items. It will
 * transparently propagate emitted change events.
 * @implements {module:modapp~Model}
 */
class ModelWrapper extends Model {

	/**
	 * Creates an ModelWrapper instance.
	 * @param {object?} model Model object to wrap.
	 * @param {object} [opt] Optional parameters.
	 * @param {function} [opt.map] Model map callback. If not provided, item objects will be stored as is.
	 * @param {function} [opt.keyMap] Key map callback. If not provided, original key will be used.
	 * @param {function} [opt.filter] Model filter callback. Parameter is a item of the underlying model.
	 * @param {function} [opt.dispose] Dispose callback called when a mapped item removed.
	 * @param {string} [opt.namespace] Event bus namespace. Defaults to 'modelWrapper'.
	 * @param {module:modapp~EventBus} [opt.eventBus] Event bus.
	 */
	constructor(model, opt = {}) {
		super(Object.assign({ namespace: 'modelWrapper', eventBus: eventBus }));

		this._map = opt.map || null;
		this._keyMap = opt.keyMap || null;
		this._filter = opt.filter || null;
		this._dispose = opt.dispose || null;

		// Bind callbacks
		this._onChange = this._onChange.bind(this);

		if (this._filter || this._map || this._keyMap) {
			this._items = {};
		}

		this.setModel(model, true);
	}

	/**
	 * Model properties.
	 * @returns {object} Anonymous object with all model properties.
	 */
	get props() {
		return this._props;
	}

	/**
	 * Sets model properties on the underlying model.
	 * @param {object} props Properties to set
	 * @returns {Promise} Promise to the setting of the properties.
	 */
	set(props) {
		if (!this._model || typeof this._model.set != 'function') {
			throw new Error("No set method on underlying model.");
		}

		return this._model.set(props);
	}

	/**
	 * Get wrapped model.
	 * @returns {object|Model} Model
	 */
	getModel() {
		return this._model;
	}

	/**
	 * Sets the wrapped model.
	 * @param {?object} model Model or object to set.
	 * @param {boolean} noEvents Flag telling if no model change event should be triggered during set.
	 * @returns {Promise} Promise to the setting of the model.
	 */
	setModel(model, noEvents) {
		model = model || null;
		if (model === this._model) return Promise.resolve({});

		let om = this._model;
		this._removeItems();
		this._listen(false);
		this._model = model || null;
		this._listen(true);

		let p = getProps(this._model);

		let o = {};
		if (p) {
			for (let k in p) {
				let v = p[k];
				this._prep(o, k, v);
			}
		}

		return Promise.resolve(super._update(o, !noEvents, !!om));
	}

	/**
	 * Refreshes the model, or a single property of the model.
	 * @param {string} [key] Optional key to refresh. All keys are refreshed if omitted.
	 */
	refresh(key) {
		if (!this._model) return;

		let p = getProps(this._model);
		let o = {};
		// Track removals by source key, which can differ from the exposed key.
		let previous = this._items || this._props;
		if (key) {
			if (Object.prototype.hasOwnProperty.call(p, key)) {
				this._prep(o, key, p[key]);
			} else if (Object.prototype.hasOwnProperty.call(previous, key)) {
				this._prep(o, key);
			}
		} else {
			for (let k in p) {
				let v = p[k];
				this._prep(o, k, v);
			}
			for (let k in previous) {
				if (!Object.prototype.hasOwnProperty.call(p, k)) {
					this._prep(o, k);
				}
			}
		}
		this._applyChanges(o);
	}

	_listen(on) {
		let cb = on ? 'on' : 'off';
		if (this._model && this._model[cb]) {
			this._model[cb]('change', this._onChange);
		}
	}

	_prep(o, k, v) {
		let isDefined = typeof v !== 'undefined';
		let mk = this._keyMap
			? isDefined && this._keyMap(k, v)
			: k;
		if (typeof mk != 'string') {
			mk = null;
		}
		let mv = v;
		let c = this._items && this._items[k];

		if (isDefined && mk && (!this._filter || this._filter(k, v))) {
			if (this._map) {
				// If we map to a disposable value, we do not create a new map
				// value, but assume the disposable value will update itself.
				mv = this._dispose && c && c.value === v
					? c.mvalue
					: this._map(k, v);
			}
			o[mk] = mv;
		} else if (this._keyMap) {
			// A filtered item does not own its mapped key.
			mk = null;
		} else {
			o[k] = undefined;
		}

		// Clear the old key before replacing the item, unless this update reused it.
		if (c && c.mkey && c.mkey !== mk && !Object.prototype.hasOwnProperty.call(o, c.mkey)) {
			o[c.mkey] = undefined;
		}
		this._upsertItem(c, k, v, mk, mv);
		return o;
	}

	_applyChanges(o) {
		if (this._keyMap) {
			// Resolve shared keys after all replacements in the batch are known.
			const removed = new Set(Object.keys(o).filter(k => o[k] === undefined));
			if (removed.size) {
				for (let k in this._items) {
					const c = this._items[k];
					if (!removed.has(c.mkey)) continue;
					o[c.mkey] = c.mvalue;
					// Prefer the displayed value if a remaining item still supplies it.
					if (c.mvalue === this._props[c.mkey]) {
						removed.delete(c.mkey);
						if (!removed.size) break;
					}
				}
			}
		}
		super.set(o);
	}

	_upsertItem(c, k, v, mk, mv) {
		if (!this._items) return;

		// Check if item already exists.
		if (c) {
			if (c.value === v) {
				c.mkey = mk;
				if (!this._dispose) c.mvalue = mv;
				return;
			}
			// Unlisten to old value
			this._removeItem(c.key);
		}

		if (typeof v == 'undefined') {
			return;
		}

		c = { key: k, value: v, mkey: mk, mvalue: mv };
		// Listen to model values
		if (typeof v === 'object' && v !== null && typeof v.on == 'function') {
			c.cb = () => {
				// Ensure the model still has this property
				let p = getProps(this._model);
				let k = c.key;
				if (p && p.hasOwnProperty(k)) {
					this._onItemChange(c);
				}
			};
			v.on('change', c.cb);
		}
		this._items[k] = c;
	}

	_removeItem(k) {
		// Unlisten to old value
		let c = this._items[k];
		if (c) {
			if (c.cb) {
				c.value.off('change', c.cb);
			}
			if (this._dispose) {
				this._dispose(k, c.mvalue);
			}
			delete this._items[k];
		}
	}

	_onChange(change, m) {
		if (m !== this._model) return;

		let p = getProps(m);
		let o = {};
		for (let k in change) {
			let v = p[k];
			this._prep(o, k, v);
		}

		this._applyChanges(o);
	}

	_onItemChange(c) {
		let p = getProps(this._model);
		// Ensure the item is still the same
		if (!p || p[c.key] !== c.value) return;

		this._applyChanges(this._prep({}, c.key, c.value));
	}

	_removeItems() {
		if (this._items) {
			for (let k in this._items) {
				this._removeItem(k);
			}
		}
	}

	dispose() {
		this._removeItems();
		this._listen(false);
		this._model = null;
	}
}

export default ModelWrapper;
