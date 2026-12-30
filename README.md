[![view on npm](http://img.shields.io/npm/v/modapp-l10n.svg)](https://www.npmjs.org/package/modapp-resource)

# ModApp Resource
Utility classes implementing modapp's resource interfaces for Models and Collections.

## Installation

With npm:
```sh
npm install modapp-resource
```

With yarn:
```sh
yarn add modapp-resource
```

## Usage

```javascript
import { Model } from 'modapp-resource';

// Creating generic model
let model = new Model({
	data: {
		id: 12,
		foo: "bar"
	}
});

let onChange = changed => alert("Foo is now ", model.foo);

// Adding a model listener
model.on('change', onChange);

// Setting the property foo, triggering a change event
model.set({foo: "baz"});

// Removing model listener
model.off('change', onChange);

```

## Development

Use Node.js 24 or newer for development. Run `npm install` in the repository root to install dependencies.

- `npm test` runs ESLint and the unit tests.
- `npm run test:unit` runs the unit tests with the built-in Node.js test runner.
- `npm run coverage` runs the same tests and prints a coverage report.

Both test commands use Babel to compile the source and tests to CommonJS in `.test-lib/`. This keeps extensionless imports and CommonJS dependencies working as they do in the library build.
