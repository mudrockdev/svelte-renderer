# svelte-renderer — Roadmap

A library that lets **React, Next.js, Preact, Vue, Nuxt and Solid** projects use
Svelte 5 components as native components, built on Svelte's **custom renderer**
API (`svelte/renderer`, `experimental.customRenderer`, svelte ≥ 5.59).

```tsx
// app/page.tsx
import Counter from "./Counter.svelte";

export default function Page() {
  return <Counter start={5} onchange={(n) => console.log(n)} />;
}
```

```svelte
<!-- Counter.svelte -->
<svelte:options customRenderer="@mudrock/svelte-renderer/react" /> <!-- optional, see 1.3 -->
<script lang="ts">
  let { start = 0, onchange } = $props();
  let count = $state(start);
</script>

<button onclick={() => onchange?.(++count)}>{count}</button>
```

---

## 1. Architecture

### 1.1 Svelte builds a tree, the host framework renders it

```
 Svelte component ──(compiled with customRenderer)──► svelte-renderer tree renderer
      reactivity, {#if}, {#each}, snippets              plain JS node tree + versions
                                                                │ notify(changed node)
                                                                ▼
                                    host adapter: tree ──► React / Preact / Vue / Solid elements
                                                                │
                                                                ▼
                                            host framework owns the real DOM (or RN, Ink, r3f …)
```

- **One renderer for every host.** The renderer only builds a framework-agnostic
  tree (`{ id, name, attrs, listeners, children, version }`). A component compiled
  once works in React and Vue alike.
- **Host adapters** turn that tree into host elements and re-render the changed
  path when the renderer notifies them.
- Because the host owns the output, the same bridge works for **non-DOM React
  renderers** (React Native, Ink, react-three-fiber). That's what sets it apart
  from the usual "`mount()` into a `<div>`" wrappers.

### 1.2 Package exports

| Export | Contents |
| --- | --- |
| `@mudrock/svelte-renderer/renderer` | `default`: the tree renderer (`createRenderer(...)`). Tree types and `subscribe` API. |
| `@mudrock/svelte-renderer/react` | `default`: **same renderer** re-exported. Named: `toReact()`, `<SvelteComponent>`. |
| `@mudrock/svelte-renderer/preact` | same pattern, `toPreact()` |
| `@mudrock/svelte-renderer/vue` | same pattern, `toVue()` |
| `@mudrock/svelte-renderer/solid` | same pattern, `toSolid()` |
| `@mudrock/svelte-renderer/vite` | Vite preset (wraps `@sveltejs/vite-plugin-svelte`) |
| `@mudrock/svelte-renderer/next` | `withSvelte(nextConfig)` (webpack + Turbopack) |
| `@mudrock/svelte-renderer/nuxt` | Nuxt module |

Each host entry re-exports the shared renderer as its `default`. That makes
`<svelte:options customRenderer="@mudrock/svelte-renderer/react" />` valid, because a
renderer module must default-export a `createRenderer` object. This is the
"in-component" API from the original idea, but it isn't tied to one host.

Peer deps: `svelte` (pinned `~5.59 || ~5.60` while the API is experimental),
and **optional** `react`, `preact`, `vue`, `solid-js`, `vite`,
`@sveltejs/vite-plugin-svelte`, `next`, `nuxt`.

### 1.3 Which files use the renderer

The preset sets `compilerOptions.experimental.customRenderer`:

- **Default:** a function that returns `"@mudrock/svelte-renderer/renderer"` for project
  files and `null` for `node_modules`.
- **Opt-in mode:** `customRenderer: true` lets components choose per file with
  `<svelte:options customRenderer="@mudrock/svelte-renderer/react" />`.
- Components the renderer can't compile (they use transitions, `bind:value`,
  `{@html}` and so on) can stay on the DOM (`null`). The renderer's `host()` hook
  embeds them as a **DOM island** (see Phase 5).

### 1.4 Importing `.svelte` from host files

`import X from "./X.svelte"` normally returns a Svelte component function. The
plugin wraps it when the **importer is not a `.svelte` file**:

```ts
import Svelte from "./Counter.svelte?raw-svelte";
import { toReact } from "@mudrock/svelte-renderer/react";
export default toReact(Svelte);
export { default as Counter };          // named export from the file name
```

The host is chosen by preset config (`target: "react"`), a `?vue`/`?react`
override on the import, or auto-detected when the importer is a `.vue` file.
`.svelte` → `.svelte` imports stay untouched.

---

## 2. Facts verified against svelte 5.60.0 source

| Topic | Behaviour | Consequence |
| --- | --- | --- |
| Element `bind:` (except `bind:this`) | compile error `incompatible_with_custom_renderer` | `bind:value` on `<input>` doesn't work. Use `value` + `oninput`. **Component** `bind:prop` still works. |
| `on:`, transitions, `animate:`, `{@html}`, `<svelte:head/window/document/body>` | compile error | document them; DOM-island fallback for third-party components |
| `createRawSnippet` | runtime error `invalid_snippet_in_custom_renderer` | host children can't be passed as raw snippets (see Phase 2) |
| `textContent`, `innerHTML`, `cloneNode`, `importNode`, `dispatchEvent` | runtime `custom_renderer_unsupported_operation` | – |
| CSS | `css: 'injected'` is an error. CSS is returned as external. | vite-plugin-svelte `emitCss` should load it; verify for webpack/Next |
| `generate: 'server'` | compiled to an **empty no-op** component | don't use Svelte's server build (see SSR below) |
| `svelte/renderer` on the server | throws `custom_renderer_unavailable_on_server` unless the **`svelte-custom-renderer`** resolve condition is set | **with that condition, the client runtime runs in Node**. Tree rendering doesn't need a DOM, so this makes real SSR possible. |
| Crossing renderers | `embed()` / `host()` hooks on the renderer | DOM islands, nesting |

**SSR strategy (main design bet):** on the server, resolve `svelte` with
`svelte-custom-renderer` and compile `.svelte` with `generate: 'client'`. The
bridge mounts synchronously during the host render, calls `flushSync()`, and
converts the tree, so React/Vue SSR emits real HTML. On the client, the bridge
builds the same tree before the first render, and the host hydrates it like any
of its own components. There's no Svelte hydration step at all.

---

## 3. Phases

### Phase 0 — Spike ✅
- [x] Tree renderer (`src/lib/renderer`): linked-list nodes with a stable `id` and a `version` bumped up to the root on every change, plus subscriptions batched per microtask.
- [x] Minimal `toReact` (`src/lib/react`): `useSyncExternalStore` + recursive `createElement`, with output memoized per node `version`.
- [x] Vite + React playground (`playground/react`): uses the built package through the Vite preset. Client build and Vite SSR both work.
- [x] **Spike A, children: solved.** `src/lib/core/Slot.svelte` exports a compiled `{#snippet slot(name, args)}` that renders a `<svelte-renderer-slot>` placeholder. A wrapper closure binds the name and copies the snippet's `__renderer` tag, which Svelte checks. The React side renders a `SlotOutlet` that reads the content from context, so new children never re-create the Svelte snippet and memoized subtrees still update.
- [x] **Spike B, SSR: solved.** The client build runs in Node with the `svelte-custom-renderer` condition, and `react-dom/server` renders real HTML. `mount` builds the template synchronously, so **don't call `flushSync` after mount**: that would run `onMount`/`$effect` during render and on the server. Async components are still open (Phase 4).
- [x] **Spike C, first render: solved.** The instance is created during render, an uncommitted instance is destroyed after 10s, and release is deferred by a microtask so StrictMode's effect remount keeps the instance. Hydration of server HTML reports no mismatches.

**Findings that changed the plan**
- **Events are native listeners, not React props.** A stable ref callback per node attaches Svelte's listeners with `addEventListener`, so handlers get real DOM events (`onchange` keeps native semantics, unlike React's `onChange`). Phase 7 needs a props-based variant for non-DOM renderers.
- **`value`/`checked` on form elements are applied imperatively** (only when they differ, so the caret doesn't jump) and rendered as `defaultValue`/`defaultChecked` for SSR. React treats the inputs as uncontrolled, so there are no controlled-input warnings and no reset fights.
- **Props use a `SvelteMap` behind a `Proxy`, not `$state`.** That avoids deep-proxying React elements, needs no `.svelte.ts` compilation in the library, and the `set` trap is ready for `$bindable` writes.
- **The preset must not wrap the library's own `.svelte` imports,** and its virtual wrapper id must not end in `.svelte`.

### Phase 1 — Renderer + React adapter (client)
- [x] `@mudrock/svelte-renderer/renderer`: tree, change notifications batched per microtask, `subscribe(root, cb)`.
- [x] Attribute mapping: `class` → `className`, style string → object (cached), `for` → `htmlFor`, renamed HTML attributes, kebab SVG attributes → camelCase, custom elements passed through.
- [x] Events: native listeners through ref callbacks (see findings).
- [x] Props: reactive props, diffed on every React render, with no remount.
- [x] Performance: output memoized by node `version`, keyed by node `id`.
- [x] Component exports through the React `ref`.
- [x] Form values (see findings).
- [x] Tests: Vitest + @testing-library/react (`tests/react.dom.test.ts`), plus Node SSR (`tests/react.ssr.test.ts`).
- [ ] `bind:this` inside Svelte returns a tree node: decide whether to expose the DOM element (`node.host`).
- [x] `$bindable` props: every prop gets an accessor, so Svelte calls its setter, which calls `on<Prop>Change`. Controlled and uncontrolled usage both work, and a child's write survives unrelated parent re-renders.
- [x] `className` → `class`, style objects → CSS strings (with `px` for numbers, as in React).
- [x] **Build-time analysis** (`src/lib/compiler/analyze.ts`): snippet props (from `{@render}` and `Snippet` types), `$bindable` props and exports, read from Svelte's AST. Plain render functions work without `snippet()`.
- [ ] Boolean/enumerated attribute edge cases (`false` on non-boolean attributes, `!important` in styles).
- [ ] Svelte `setContext` from React: `context` option on `toReact`.

### Phase 2 — Children and snippets
- [x] Compiled snippet helper (Spike A).
- [x] `children` → default snippet, React element props → named snippets, `snippet(fn)` render props → snippets with arguments.
- [x] Children forwarded through nested Svelte components.
- [x] Typed render-prop arguments end to end (generated types).
- [ ] Document unsupported cases.

### Phase 3 — Build integration
- [x] `@mudrock/svelte-renderer/vite`: preset wrapping vite-plugin-svelte, with the `customRenderer` function from 1.3, the wrapper transform from 1.4 (default and named exports), `generate: 'client'` everywhere, and the `svelte-custom-renderer` condition for SSR. React only so far.
- [ ] Vite preset: HMR check in dev, `?react`/`?vue` overrides, `.svelte.ts` modules on the server.
- [ ] `@mudrock/svelte-renderer/next`: `withSvelte()` for webpack **and** `turbopack.rules`. Compile with `generate: 'client'` in every layer, add `resolve.conditionNames: ['svelte-custom-renderer', …]` on the server, and inject `"use client"` into wrappers. CSS extraction.
- [ ] Examples: `vite-react`, `next-app-router`, `next-pages-router`.

**Exit:** the snippet at the top of this file works in Vite+React and Next (client).

### Phase 4 — SSR
- [ ] React/Next: synchronous tree build during render (from Spike C), plus SSR in App Router (client components rendered on the server) and Pages Router. No hydration warnings.
- [ ] `<svelte:head>` is unavailable, so offer a `head` export convention mapped to React 19 metadata hoisting / Next metadata.
- [ ] Async components (`await` in templates): wait for settle on the server, or use Suspense integration.
- [ ] RSC-only static mode (`?static`): render the tree to elements in a Server Component with zero client JS.

### Phase 5 — Other hosts
All of them reuse the renderer. Only the tree → element conversion and lifecycle differ.
- [ ] **Preact:** near-copy of React using `h` + signals or `useSyncExternalStore` (compat).
- [ ] **Vue/Nuxt:** a `shallowRef` version per root, `h()` conversion, slots → snippets, `v-model` ↔ component `$bindable` (`modelValue` / `update:modelValue`), and a Nuxt module with SSR through the same condition trick.
- [ ] **Solid/SolidStart:** fine-grained mapping. One signal per node, `<Dynamic>` for elements, `<For>` keyed by node id. No virtual DOM diffing needed.
- [ ] **DOM islands:** implement the renderer's `host({ guest: null })` so DOM-compiled Svelte (third-party libs, transitions, `bind:value`) renders into a real element the host provides.
- [ ] Examples: `vite-preact`, `vite-vue`, `nuxt`, `vite-solid`, `solid-start`.

### Phase 6 — TypeScript (React done)
- [x] Per-component types: `svelte2tsx`'s `emitDts` writes Svelte declarations, and a framework declaration per component goes in `.svelte-renderer/types` (tsconfig `rootDirs`). The Vite plugin regenerates them on start and whenever a `.svelte` file changes, and `svelte-renderer types [--watch]` does the same for CI. Snippets → `ReactNode` / typed render functions, `Bindings` → `on<Prop>Change`, `class`/`style` → `className`/`CSSProperties`. Verified with `@ts-expect-error` cases in `playground/react/src/type-checks.tsx`.
- [ ] Same for Vue (`DefineComponent`), Preact and Solid.
- [ ] Optional TS plugin so no generated files are needed.

### Phase 7 — React Native (in progress) and other non-DOM React renderers
- [x] `@mudrock/svelte-renderer/react-native`: same bridge as React DOM (`src/lib/react/bridge.ts`) with a native converter:
  - native and HTML element names (`<view>`, `<scroll-view>`, `<div>` → `View`, `<span>` → `Text`, `<button>` → `Pressable`), plus `registerComponents()` for custom ones
  - listeners as props (`onpress`/`onclick` → `onPress`, `onchangetext` → `onChangeText`)
  - style strings → style objects (`8px` → `8`); objects and arrays pass through
  - text outside `<Text>` is wrapped, whitespace between elements is dropped
- [x] `toReactNative()` returns a function that is a React component when React calls it and the original Svelte component when Svelte calls it (tree nodes are branded). Metro has no virtual modules, so every importer of a `.svelte` file gets the same module.
- [x] `@mudrock/svelte-renderer/metro`: `withSvelte(config)` adds `.svelte`, the `svelte-custom-renderer` condition and a transformer that compiles with `compileNative()` and hands the output to the project's Babel transformer. Works with `require()` from CommonJS Metro configs.
- [x] Generated types: `svelte-renderer types --target react-native`.
- [x] Tests: adapter with React Native stand-ins (`tests/mocks/react-native.ts`), Metro config and transformer, compiled components including a Svelte parent statically importing a compiled child.
- [x] Bundler plugins hide `element_invalid_self_closing_tag` for renderer components (`<view />` is fine).
- [x] **Verified on real Metro + Hermes**: `playground/react-native` (Expo SDK 58, React Native 0.88.1) bundles for iOS and Android with `expo export`, Hermes compiles both bundles to bytecode, and the bundles contain Svelte's client runtime (no server build). `tsc` passes with generated types.
- [ ] Run on a device or simulator (not possible in this environment).
- [ ] `.svelte.ts` rune modules under Metro.
- [ ] Lists: `FlatList`-style virtualization for long `{#each}`.
- [ ] Ink, react-three-fiber.

**Known limitation (all React hosts):** `on<Prop>Change` only fires when `<prop>` is passed too. Without it, Svelte keeps a `$bindable` prop local, and passing `undefined` to give it a setter is a Svelte error when the prop has a fallback. In development, a one-time warning explains this.

### Phase 8 — Release
- [ ] HMR: re-mount the tree on `.svelte` change while host state survives.
- [ ] Playwright matrix: every example × dev / build / SSR.
- [ ] CI against `svelte@latest` to catch renderer API changes early. Widen the peer range per tested minor.
- [ ] Docs + limitations page, changesets, `publint`, `are-the-types-wrong`.
- [ ] `0.x` while `experimental.customRenderer` is experimental. `1.0` after Svelte stabilizes it.

---

## 4. Risks

| Risk | Mitigation |
| --- | --- |
| Experimental API changes in a Svelte minor | tight peer range, CI against latest, thin renderer layer |
| Building the tree during React render (side effect in render) | Spike C. Fallback: client-only mount in `useLayoutEffect` with an SSR placeholder |
| Children/snippets without `createRawSnippet` | Spike A. Compiled helper snippet. |
| Element `bind:` and transitions unavailable | documented. DOM-island fallback. |
| Re-render cost for large trees | version-memoized subtrees, keyed by node id. Solid/Vue use fine-grained updates. |
| CSS in webpack/Turbopack | loader emits a CSS module import. Test both bundlers. |

---

## 5. Repo layout

```
src/lib/
  renderer/      tree.ts, renderer.ts, notify.ts
  core/          props.svelte.ts, bridge.ts (mount/update/unmount/flush)
  snippets/      Slot.svelte (compiled helper), slots.ts
  react/  preact/  vue/  solid/      adapters (createElement / h, no JSX)
  plugin/        shared transform   vite/  next/  nuxt/  webpack/
playground/      Bun workspaces: vite-react, next-app, vite-vue, nuxt, vite-solid, …
tests/           vitest (unit) + playwright (e2e)
```
