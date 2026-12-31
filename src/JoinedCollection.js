import eventBus from 'modapp-eventbus';

function listen(collection, onAdd, onRemove) {
	if (!collection || typeof collection.on !== 'function') {
		return null;
	}

	// The event bus can deliver queued callbacks after off() is called.
	let active = true;
	const add = ev => { if (active) onAdd(ev); };
	const remove = ev => { if (active) onRemove(ev); };
	collection.on('add', add);
	collection.on('remove', remove);
	return () => {
		active = false;
		collection.off('add', add);
		collection.off('remove', remove);
	};
}

/**
 * Creates a single collection out of an array or collection of arrays or
 * collections, joining them one after the other.
 * Changes to observable collections become visible when their events arrive.
 */
class JoinedCollection {

	/**
	 * Creates a new JoinedCollection instance
	 * @param {Collection.<Collection>} collections Collection of collections.
	 * @param {object} [opt] Optional parameters.
	 * @param {string} [opt.namespace] Event bus namespace. Defaults to 'joinedCollection'.
	 * @param {module:modapp~EventBus} [opt.eventBus] Event bus.
	 */
	constructor(collections, opt) {
		opt = opt || {};
		this._collections = collections;
		this._namespace = opt.namespace || 'joinedCollection';
		this._eventBus = opt.eventBus || eventBus;

		this._subs = [];

		if (this._collections) {
			this._listenMain();
			for (let c of this._collections) {
				this._subs.push(this._addSubListeners(c));
			}
		}
	}

	/**
	 * Length of the joined collection.
	 */
	get length() {
		let l = 0;
		for (let sub of this._subs) {
			l += sub.items.length;
		}
		return l;
	}

	/**
	 * Attach an event handler function for one or more session events.
	 * @param {?string} events One or more space-separated events. Null means any event.
	 * @param {Event~eventCallback} handler A function to execute when the event is emitted.
	 */
	on(events, handler) {
		this._eventBus.on(this, events, handler, this._namespace);
	}

	/**
	 * Remove an event handler.
	 * @param {?string} events One or more space-separated events. Null means any event.
	 * @param {Event~eventCallback} [handler] An option handler function. The handler will only be remove if it is the same handler.
	 */
	off(events, handler) {
		this._eventBus.off(this, events, handler, this._namespace);
	}

	/**
	 * Sets the collection of collections or arrays.
	 * @param {?Collection.<Collection>} collections Collection or array of collections or arrays.
	 * @returns {this}
	 */
	setCollections(collections) {
		collections = collections || null;
		if (collections == this._collections) return this;

		// Send remove events for all items in previous collection.
		if (this._unlisten) this._unlisten();
		this._unlisten = null;
		while (this._subs.length) {
			this._onMainRemove({ idx: 0 });
		}

		this._collections = collections;

		// Send add events for all items in the new collection
		if (this._collections) {
			let i = 0;
			for (let c of this._collections) {
				this._onMainAdd({ item: c, idx: i });
				i++;
			}
			this._listenMain();
		}
		return this;
	}

	/**
	 * Returns the item at a given index, or undefined if the index is out of bounds.
	 * @param {number} idx Zero-based index.
	 * @returns {*} Item located at the given index.
	 */
	atIndex(idx) {
		if (idx >= 0) {
			for (let sub of this._subs) {
				if (idx < sub.items.length) {
					return sub.items[idx];
				}
				idx -= sub.items.length;
			}
		}
		return undefined;
	}

	_listenMain() {
		this._unlisten = listen(this._collections, ev => this._onMainAdd(ev), ev => this._onMainRemove(ev));
	}

	_addSubListeners(c) {
		let sub = { col: c };
		sub.unlisten = listen(c, ev => this._onSubAdd(sub, ev), ev => this._onSubRemove(sub, ev));
		// Live collections can be several queued events ahead of the joined view.
		// Keep plain arrays live since they have no change events.
		sub.items = Array.isArray(c) && !sub.unlisten ? c : Array.from(c || []);
		return sub;
	}

	_onMainAdd(ev) {
		let idx = ev.idx;
		let c = ev.item;

		// Create a new sub and add it to our list.
		let sub = this._addSubListeners(c);
		this._subs.splice(idx, 0, sub);

		// Then we loop over it, emitting a lot of add events.
		if (sub.items.length) {
			let i = this._getIdxStart(idx);
			for (let item of sub.items) {
				this._eventBus.emit(this, this._namespace + '.add', {
					item,
					idx: i
				});
				i++;
			}
		}
	}

	_onMainRemove(ev) {
		let idx = ev.idx;

		// Get the sub, remove it from our list, and stop listening to it.
		let [ sub ] = this._subs.splice(idx, 1);
		if (sub.unlisten) sub.unlisten();

		// Then we loop over it, emitting a lot of remove events.
		if (sub.items.length) {
			let i = this._getIdxStart(idx);
			for (let item of sub.items) {
				this._eventBus.emit(this, this._namespace + '.remove', {
					item,
					idx: i
				});
			}
		}
	}

	_onSubAdd(sub, ev) {
		let i = this._getSubStart(sub);
		sub.items.splice(ev.idx, 0, ev.item);
		this._eventBus.emit(this, this._namespace + '.add', {
			item: ev.item,
			idx: i + ev.idx
		});
	}

	_onSubRemove(sub, ev) {
		let i = this._getSubStart(sub);
		sub.items.splice(ev.idx, 1);
		this._eventBus.emit(this, this._namespace + '.remove', {
			item: ev.item,
			idx: i + ev.idx
		});
	}

	_getIdxStart(idx) {
		let i = 0;
		for (let j = 0; j < idx; j++) {
			let s = this._subs[j];
			i += s.items.length;
		}
		return i;
	}

	_getSubStart(sub) {
		let i = 0;
		for (let s of this._subs) {
			if (s === sub) {
				return i;
			}
			i += s.items.length;
		}
		throw new Error("Collection not found: ", sub.col);
	}


	dispose() {
		if (this._unlisten) this._unlisten();
		this._unlisten = null;
		for (let sub of this._subs) {
			if (sub.unlisten) sub.unlisten();
		}
		this._subs = [];
		this._collections = null;
	}

	[Symbol.iterator]() {
		let done = { done: true };
		if (!this._collections) {
			return {
				next: function() {
					return done;
				}
			};
		}

		let arr = this._subs;
		let i = 0;
		let len = this._subs.length;
		let it = null;
		let r = null;

		return {
			next: function () {
				while (true) {
					// Get next iterator
					while (!it) {
						if (i >= len) return done;
						it = arr[i].items[Symbol.iterator]();
						i++;
					}

					r = it.next();
					if (!r.done) {
						return r;
					}
					// Iterator depleted
					it = null;
				}
			}
		};
	}
}

export default JoinedCollection;
