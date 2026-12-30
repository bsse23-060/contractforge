# ContractForge

**API contract workbench — inspect exchanges, test negative cases, and catch breaking changes before release.**

A browser-first software quality engineering lab, inspired by API-client workflows (collection navigation, split request/response inspection and test evidence), with an original visual design and implementation. Built with native ES modules, plain JSON, Node.js and CSS. There are no runtime dependencies, API keys, live network requests, or real customer records.

[Live demo](https://bsse23-060.github.io/contractforge/) · [Architecture](docs/architecture.md) · [Example contracts](examples/)

![ContractForge inspector with an intentionally rejected response](docs/inspector.png)

[Candidate regression screenshot](docs/candidate-suite.png) · [Compatibility screenshot](docs/compatibility.png) · [Mobile screenshot](docs/mobile.png)

## What it does

- **Exchange inspector:** select a deterministic warehouse reservation fixture or edit the method, path, request body, response status and body. Check it against the v1 contract, or paste a custom contract into either editor in Compatibility diff and choose **Inspect edited baseline** or **Inspect edited candidate**. This keeps the exchange fields editable and uses the exact chosen contract; fixture selection restores the original baseline.
- **Evidence:** failures include phase (routing/request/response/contract), JSON Pointer, constraint code, and readable explanation.
- **Baseline/candidate regression tests:** select the edited candidate in Collection results to test the original expectations against a proposed release; click Inspect to validate against the exact tested version. Compare expected and actual pass/reject results; a rejected bad exchange is a *successful regression expectation*, not a failed suite test.
- **Compatibility check:** compare two editable contract documents, directionally checking old-valid requests against new acceptance and new-valid responses against old expectations.
- **Release replay:** run your own labeled collection against both edited contracts, filter exchanges whose verdict changed, inspect both sets of validation issues and export the unfiltered evidence.
- **Report export:** JSON evidence includes the complete contract document, local exchange and validation result, labelled fixtures with suite verdicts, or both sides of a compatibility diff. No report is transmitted to a server.
- **CLI and CI:** use the exact browser engine from the CLI and automated tests.

## Verified deterministic results

| Verification | Result |
|---|---|
| Engine unit tests | **30/30 passed** |
| Chromium browser workflow | **Passed** (selection, editing, parse error, compatibility, suite, export, mobile, no external requests) |
| Synthetic regression collection | **12/12 expectations met** · 4 valid exchanges, 8 rejected exchanges |
| Candidate regression run | **3 regressions** against original expectations: CF-01, CF-02, CF-08 |
| Deliberate v1→v2 change | **7 breaking findings**, 1 compatible finding |

The seven findings are deliberately introduced into the mock contract: narrowed quantity policy, new mandatory request property, removed required response property and broadened response state on both the create and list routes, and a new undeclared status. These counts are fixture results, not production coverage, security results, or guarantees of backwards compatibility.

## Local setup

Requires Node.js 20+.

```bash
npm start
# http://127.0.0.1:4174
npm test
npm run demo
# inspect one exchange, with exit 1 on a contract rejection
node scripts/cli.mjs inspect examples/contract-v1.json examples/exchange.json
# regression against an explicitly labelled fixture collection
node scripts/cli.mjs run examples/contract-v1.json examples/exchanges.json
# deliberately returns exit 1 for the breaking v2 changes
node scripts/cli.mjs diff examples/contract-v1.json examples/contract-v2.json
```

CLI exit codes: 0 = successful expectation or no breaking finding, 1 = contract rejection/regression/breaking finding, 2 = invalid configuration, malformed input or command usage. A malformed fixture collection (empty, non-boolean expectation, duplicate ID or missing explicit exchange) cannot silently pass, even for negative fixtures.

No installation is needed for the engine, CLI or local web app. The server binds loopback and exposes only the static app files. The browser smoke test (also executed by CI) uses Python Playwright: `python -m pip install playwright==1.62.0`, `python -m playwright install chromium`, then `python tests/browser-smoke.py`. If installing browser executables is not possible, use an existing Chromium binary via the `CHROMIUM_PATH` environment variable.

## Supported contract subset

`contract = {name:string, operations:[{method, path, request?, responses}]}` where the method and path are exact, literal strings and response keys are exact status codes. A request schema, when present, is mandatory. An absent request schema accepts no body (or a JSON null placeholder). Response bodies are required; use a null schema for null.

Each schema requires one type from object, array, string, number, integer, boolean or null. Supported constraints:

| Type | Keywords |
|---|---|
| Scalar | enum (unique values matching type) |
| Object | properties, required, additionalProperties (boolean) |
| Array | items (single schema), minItems, maxItems |
| String | minLength, maxLength (Unicode code points) |
| Number/integer | minimum, maximum (inclusive) |

Unknown contract/operation keys and unsupported schema keywords are rejected instead of silently ignored. This project uses a **custom, JSON Schema-inspired subset**, not complete JSON Schema or OpenAPI compliance. No references, unions, templates, query parameters, headers, auth, regex, formats, content negotiation, streaming, actual HTTP execution, or external services. The diff does not infer business semantics; it conservatively flags known violations of directional constraints and may report changes even where combined constraints make a value impossible. A no-findings result is not a guarantee of compatibility.

## Design

```mermaid
flowchart LR
  A[Fixture or edited exchange] --> B[Contract check]
  B --> C[Exact operation and status]
  C --> D[Recursive supported schema validation]
  D --> E[Structured issues and verdict]
  E --> F[Browser inspector or CLI]
  G[Baseline and candidate contract] --> H[Directional constraint comparison]
  H --> F
  I[Labelled fixtures] --> J[Regression suite]
  J --> F
```

- `src/engine.mjs` — schema validation, exchange inspection, regression and compatibility engine shared by Node/browser.
- `src/fixtures.mjs` — authored synthetic v1/v2 and twelve labelled fixtures.
- `examples/` — exported contracts/exchanges for CLI experiments (from the fixture data).
- `index.html`, `app.mjs`, `styles.css` — responsive API IDE.
- `tests/` — deterministic unit suite and optional browser smoke.
- `.github/workflows/ci.yml` — runs deterministic unit, fixture and browser tests.

**Limitations:** not a production grader, fuzzing service, vulnerability scanner or API gateway. Browser inputs are processed locally and report exports include the entered data; use synthetic/non-sensitive data. Consider formal schema subsumption, HTTP media types, independent contract testing frameworks and property-based testing before relying on this as a release gate.

Technical background: [Understanding JSON Schema](https://json-schema.org/understanding-json-schema/) and [OpenAPI specification](https://spec.openapis.org/oas/latest.html). This is an original implementation of a deliberately small subset, not reuse of either implementation. Initial project and fixtures created with AI assistance; all reported counts derive from executed scripts.

### Read the evidence correctly
The walkthrough in the live app explains the workflow in three steps. Editing any JSON immediately marks the visible result unvalidated and prevents exporting stale evidence. For validation errors, JSON Pointers follow [RFC 6901](https://www.rfc-editor.org/rfc/rfc6901.html): the empty string identifies the entire value (displayed as (root)), while / identifies a member whose name is empty. Compatibility findings use descriptive operation/schema locations, not literal pointers into the original document.

QA boundary: edited JSON and CLI input are bounded to 524,288 UTF-16 code units, 64 nesting levels and 100,000 values; CLI also checks regular-file size before reading. Non-finite and unsafe integer-valued JavaScript numbers are rejected rather than silently changing during report serialization. Number arithmetic remains IEEE-754 floating point, not arbitrary-precision decimal. See [MDN number representation](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Numbers_and_strings).

Duplicate object-member names in pasted or file-based JSON are rejected, including escaped spellings of the same member. This prevents silently validating only the last value of ambiguous API evidence.
Numerical evidence that mathematically represents a noninteger but rounds to an integer in JavaScript is also rejected (for example, `1.0000000000000001` or `1e-400`). This prevents an integer contract from incorrectly accepting a fractional payload; ordinary representable decimals and exact integer forms such as `100e-2` remain accepted.

### Replay a release with your own examples

1. In **Compatibility diff**, paste the baseline and candidate contracts. The bundled warehouse pair also works without editing.
2. Open **Release replay** and paste the same labeled fixture array the CLI accepts (1–50 cases; 65,536 UTF-16 units per document). Large contract/fixture combinations may need smaller batches. Press **Replay both versions**. The included 12 exchanges produce three new regressions.
3. A *new regression* met its expectation before but no longer does, including a formerly rejected negative example that now passes. *Recovered* means the reverse; *still failing* and *stable* indicate unchanged expectation failures and successes.
4. Choose **Only changed verdicts** to focus the table. **View evidence** shows both validations and the original exchange; **Export report** always saves all cases including both contracts, even when filtered.

This is a fixture-based check, not a proof of compatibility. Two versions can both reject a case for different reasons. Inspect the evidence for details. Imported exchanges remain in this tab only, are never sent to any API, and are cleared by **Reset fixtures** or reloading. Do not include private payloads in shared exports.
