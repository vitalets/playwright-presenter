# Draft issue for promptfoo: named custom assertion types

To file at promptfoo/promptfoo. Check promptfoo/promptfoo#7823 first; it covers the neighbouring reuse case.

---

**Title:** Register custom assertions under their own `type` name

**Is your feature request related to a problem? Please describe.**

A custom JavaScript assertion used in many test cases repeats the same two lines every time. For example, a check that
the agent created a file in its working dir:

```yaml
assert:
  - type: javascript
    value: file://assertions/file-exists.js
    config:
      path: report.md
```

The type tells the reader "some JavaScript", not what is checked, and the script path is repeated in every test file.

`$ref` removes the duplication: it works from test files loaded with `file://tests/*.yaml`, keeps sibling keys
(`config`, `metric`, even `type: not-javascript`), and can point to a shared file. But the reference is a path plus a
JSON pointer, resolved from the config dir rather than from the test file, and it's still not a name for the check:

```yaml
assert:
  - $ref: "assertions.yaml#/file-exists"
    config:
      path: report.md
```

**Describe the solution you'd like**

Register a script assertion once under a name, then use the name as `type`:

```yaml
# promptfooconfig.yaml
assertionTypes:
  file-exists: file://assertions/file-exists.js

# tests/report.yaml
assert:
  - type: file-exists
    config:
      path: report.md
  - type: not-file-exists # inverse works like for built-ins
    config:
      path: debug.log
```

Behaviour:

- A registered type runs exactly like `type: javascript` / `python` / `ruby` with that `file://` value: same function
  signature, same `config`, `threshold`, `metric`, `weight` and `transform` handling.
- `not-<name>` inverts it, like built-in types.
- A name that clashes with a built-in type is a config error.
- In the Node package, `assertionTypes` could also accept functions.

**Describe alternatives you've considered**

- Repeating `type: javascript` + `value: file://...` in every case (what we do now).
- `$ref` to `assertionTemplates` or to a shared YAML file: works, but reads as a file path, not a check name.
- One `defaultTest.assert` entry: works only for checks that apply to every case with the same config.

**Additional context**

Today the type list is closed: `BaseAssertionTypesSchema` is a `z.enum` in `src/types/index.ts`, and
`ASSERTION_HANDLERS` in `src/assertions/index.ts` throws `Unknown assertion type` for anything else. Supporting this
would mean checking `assertionTypes` names in the schema and resolving them to the script handler before the
`ASSERTION_HANDLERS` lookup.
