# ContractForge architecture

## Message model and trust boundary

A contract is a name and a list of exact operations. An exchange is a plain JSON object with method, path, status, optional request, and response. No transport exists: method/status are authored fixture fields, not observations of a real network. The CLI reads files specified by the caller; the browser reads editor inputs. Both call the same pure functions.

## Validation

The schema checker rejects unknown keywords, conflicting bounds, invalid required lists, mismatched enums, missing items, and duplicate operations. Valid structures are subject to recursive type and constraint checks. Booleans are distinct from numbers; integer values are not coerced from strings. Objects are checked by own properties. JSON Pointers escape slash and tilde. A 32-level recursion limit avoids unexpectedly deep structures. String length uses Unicode code points. Each issue identifies phase, pointer, code and description.

A negative fixture expects the engine to reject the exchange. A suite compares these declared expectations with actual verdicts. Unit tests cover boundary and negative cases, nesting, invalid schemas, and directionality. The demo includes 12 fixtures, not representative production data.

## Compatibility direction

For a client written against v1, request compatibility requires that every v1-valid request remains valid in v2 (old accepted input set ⊆ new accepted input set). Response compatibility requires that every v2-valid response remains within the v1 contract (new emitted output set ⊆ old expected output set).

The checker compares known inclusive bounds, scalar enums, object properties/requiredness, additional-properties constraints, and array items recursively. For a request, lowering the maximum narrows acceptance; for a response, increasing the maximum broadens output. Integer→number is a subset relation in the direction of comparison. Removed operations and new response statuses are breaking findings; removed possible response statuses are noted as narrowing, not necessarily safe semantics.

The checker is deliberately conservative, not a theorem prover: interactions among constraints, empty sets, unknown fields on open objects, and behavioral changes can be complex. A compatible finding refers only to the local change; no findings does not guarantee a real migration is safe. Response properties reused by both create and list fixtures demonstrate how a reused shape change affects multiple operations.

## Browser design

The UI is an original lightweight workbench: collection test fixtures on the left, input editors and verdict on the right, compatibility and suite tabs. JSON text is parsed directly and all output inserted with textContent. A restrictive Content Security Policy prevents arbitrary script execution or network connections. No user inputs are persisted. Clicking export makes a local JSON download that can contain entered notes or other private data. No external API calls occur.

The local static server binds loopback and serves an allow-list. The GitHub Pages version is a purely static app. Asset imports use relative paths.

## Testing

Unit tests verify input types, boundaries, nested escapes, invalid contracts, exact status and routes, and compatibility direction. Browser smoke checks the actual UI plus error parsing, fixture selection, diff, suite, export and mobile overflow. CI executes engine and regression tests. All synthetic expected results are authored rather than inferred independently of the contract; these tests demonstrate correctness on the declared examples, not general production correctness.
