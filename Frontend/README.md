# Frontend

Das Glotzenheft-Frontend verwendet Angular 22 und Optimus UI 2. Für den lokalen Build werden Node.js 22 ab 22.22.3, Node.js 24 ab 24.15.0 oder Node.js ab 26 unterstützt.

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 19.1.4.

## Development server

To start a local development server, run:

```bash
ng serve --proxy-config proxy.local.json
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.


## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

Der gebaute Node-Server lässt sich mit `npm run serve:ssr:Frontend` unter `http://localhost:4000` starten. Bei Betrieb unter einem anderen Hostnamen kann dieser über die Umgebungsvariable `NG_ALLOWED_HOSTS` freigegeben werden.

## Running unit tests

The frontend tests run in Chromium using Vitest and Playwright. After running `npm ci`, install the matching Chromium version once and run the test suite.

```bash
npx playwright install chromium
npm test -- --watch=false
```

Run `npm test` to watch for changes or `npm test -- --watch=false --coverage` to generate a coverage report. To use an existing Chromium installation, set `CHROME_BIN` to the path of its executable.

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
