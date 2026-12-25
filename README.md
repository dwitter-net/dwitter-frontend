A React front end for [dwitter](https://github.com/lionleaf/dwitter), built with [Vite](https://vite.dev).

## Local setup

### `yarn install`

Install the dependencies. Node 22.12 or newer is required.

### Configure

Edit .env and make sure it points to a valid api url. By default it targets a local instance of [dwitter](github.com/lionleaf/dwitter).

If you want to talk directly to the live backend you can change it to (note: *https*):
```
REACT_APP_API_BASE_URL=https://www.dwitter.net/apiv2beta/
REACT_APP_API_EMBED_BASE_URL=https://dweet.dwitter.net/
```


## Available Scripts

In the project directory, you can run:

### `yarn start`

Runs the app in the development mode.<br />
Open [http://localhost:3000](http://localhost:3000) to view it in the browser.

The page will reload if you make edits.

### `yarn test`

Runs the tests once with [Vitest](https://vitest.dev).

### `yarn build`

Type-checks the code and builds the app for production to the `build` folder,
using the settings in `.env.production`.

The build is minified and the filenames include the hashes.

### `yarn preview`

Serves the `build` folder locally on port 3000, to check a production build.

## Configuration

The variables in `.env` and `.env.production` keep their `REACT_APP_` prefix
and are read in the code as `import.meta.env.REACT_APP_...`.
