import { array } from 'modapp-utils';
import { sortedIndexOf } from './utils.js';

function propertyKey(key) {
	return typeof key === 'symbol' ? key : String(key);
}

/**
 * A map is an ordered list for key-value items. The map also allows for value lookup
 * by key name through the get() method.
 * @constructor
 * @alias module:class/SortedMap
 * @param {function} [compare] Sort compare function. Defaults to sort by order they are added.
 */
export default function(compare) {
	/** @lends module:class/SortedMap.prototype */
	var list = [];

	var map = Object.create(null);
	// Keep keys in list order so identical values can be removed independently.
	var keys = [];

	/**
	 * Adds a value to the map
	 * @param {string} key Key of value to add
	 * @param {*} value Value to add
	 * @param {number} [idx] Index of position to insert value. Default is at the end. Ignored if a §ompare function is used
	 * @returns {number} Index of insert position
	 */
	list.add = function(key, value, idx) {
		key = propertyKey(key);
		if (key in map) throw "Map key [" + key + "] already exists";

		if (compare) {
			idx = array.binaryInsert(list, value, compare, true);
		} else {
			if (typeof idx != 'number' || idx >= list.length) {
				idx = list.length;
				list.push(value);
			} else if (idx <= 0) {
				idx = 0;
				list.unshift(value);
			} else {
				list.splice(idx, 0, value);
			}
		}

		if (idx === keys.length) {
			keys.push(key);
		} else {
			keys.splice(idx, 0, key);
		}
		map[key] = value;
		return idx;
	};

	/**
	 * Removes a value item from the map
	 * @param {string} key Key of value to remove
	 * @returns {number} Index of value position before removal. -1 if key doesn't exist
	 */
	list.remove = function(key) {
		var idx = list.indexOfKey(key);
		if (idx >= 0) {
			delete map[keys[idx]];
			keys.splice(idx, 1);
			list.splice(idx, 1);
		}

		return idx;
	};

	/**
	 * Moves a key and its value together without changing the lookup table.
	 * @param {string|number} key Key of the item to move.
	 * @param {number} idx Final zero-based index.
	 * @returns {number} Previous index, or -1 if the key is missing.
	 */
	list.move = function(key, idx) {
		if (compare) throw new Error("Cannot move items in a list with a compare function.");

		const oldIdx = list.indexOfKey(key);
		if (oldIdx < 0 || oldIdx === idx) return oldIdx;
		if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) {
			throw new RangeError("Index out of bounds.");
		}

		const [ storedKey ] = keys.splice(oldIdx, 1);
		const [ value ] = list.splice(oldIdx, 1);
		keys.splice(idx, 0, storedKey);
		list.splice(idx, 0, value);
		return oldIdx;
	};

	/**
	 * Gets a value from the map by key
	 * @param {string} key Key of value to get
	 * @returns {*} Stored value. Undefined if key doesn't exist
	 */
	list.get = function(key) {
		return map[key];
	};

	/**
	 * Retrieves the order index of a value in the map
	 * @param {string} key Key of value to get index for
	 * @returns {number} Index of value position. -1 if key doesn't exist
	 */
	list.indexOfKey = function(key) {
		key = propertyKey(key);
		if (!(key in map)) {
			return -1;
		}
		// Search values directly and use the key to distinguish equal matches.
		return compare
			? sortedIndexOf(list, map[key], compare, (a, b, idx) => keys[idx] === key)
			: keys.indexOf(key);
	};

	return list;
};
