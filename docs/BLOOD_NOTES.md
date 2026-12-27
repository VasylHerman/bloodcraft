# Blood notes

Verified with Blood 0.0.25, Homebrew clang/lld 23.1.8 and Node 26 on macOS arm64, by the M0 spike,
unless marked *(docs)*.

## Toolchain
- Version is pinned by `toolchain:` in `workspace.blood` and `BLOOD_VERSION` in CI.
- `blood` finds Homebrew's `llvm` and `lld` by itself. Elsewhere set `BLOOD_CC` and `BLOOD_WASM_LD`.
- Build: `blood build pkg/wasm --emit cdylib --target wasm32-unknown-unknown -o web/game.wasm`.
- The cache lives outside the checkout, in `~/.cache/blood`.

## Exports
- `@export("name") pub fn name(..)` in a package whose manifest lists the symbol in `ffi.symbols`.
- `[T]` and `mut [T]` cross as `(ptr, len)`, with `len` in elements. JS passes linear-memory addresses.
- Exports cannot return slices or fail. The caller provides the output buffer.
- `u64` is a `BigInt` in JS. `u32` arrives signed, so use `x >>> 0`.
- An unused module needs no imports: `WebAssembly.Module.imports()` is empty.
- The runtime also exports `memory`, `blood_alloc(len, align)`, `blood_free(ptr, len)`,
  `__blood_last_trap_ptr()` and `__wasm_call_ctors()` (call that once).

## State between calls
No mutable globals. State lives in a box behind an opaque `u64` handle:
`std.hot.box_new<T>(v)`, then `try_box_take<T>(h)` and `defer { box_put<T>(h, move s) }` per call.
A stale or made-up handle returns `.None`; it does not trap.

## Memory
- Growth detaches typed arrays: recreate views after any call that may allocate.
- A buffer from `blood_alloc` can be passed as `mut [T]`, so wasm writes directly into upload memory.

## Integers and floats
- `+ - *` and shifts trap on overflow, in release too. `@overflow(wrap)` on a function wraps them.
  `wrapping_add` and friends wrap one operation.
- Integer `to_*()` conversions never trap; they truncate. Float to integer saturates, NaN gives 0.
- `f32`/`f64` have `floor`, `sqrt`, `sin`, `cos` in `std`, with no host imports.

## SIMD
SIMD128 is on by default; `BLOOD_CPU=-mno-simd128` turns it off *(docs)*.

## Traps
- A trap is a wasm `unreachable`, seen in JS as `WebAssembly.RuntimeError`.
- `__blood_last_trap_ptr()` points at `{ kind: u32, expr: u32, fn: u32, fn_len: u32 }`.
  Kinds are listed in `std/test/trap.blood`. Seen: 1 = integer overflow, 4 = bounds check,
  5 = `requires` violated, 9 = assertion failed (a null slice pointer reports this one).
- The instance still answers calls after a trap, but `defer` does not run on a trap, so a boxed state
  taken by the trapping call is lost. The host must stop ticking and keep the last save.
