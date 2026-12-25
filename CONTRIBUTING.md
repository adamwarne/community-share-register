# Contributing

Please open an issue with the expected and actual behaviour, plugin version, Obsidian version, OS and steps to reproduce. Use a fictional test vault; never attach personal member information, passwords, backups, exports or a live vault to an issue. Security reports should be made privately rather than as issues containing exploitable details.

Source is the unminified src/main.js and styles.css. The build copies source into the root main.js and dist/ installation assets without transformation. The tests use Node's built-in libraries and simulated Obsidian components; legacy backup codecs in tests/fixtures are retained for backward-compatibility coverage. Run npm ci for the lockfile-controlled, dependency-free setup. Install Node 18+ and Python 3 (`python3` on macOS/Linux; `python` on Windows); run npm run build, npm run check and npm test at the root. Add regression coverage for changes affecting capital, identity, nominations, officer history, redaction, backups or restore. Do not commit generated register records, plugin data.json, exports, or credentials.

Follow existing design: clear, accessible UK-oriented forms, journal-based transactions, portable local data, and minimal complexity for volunteer users. Keep runtime behaviour scoped to the register. Preserve backwards-reading compatibility and document new fields.
