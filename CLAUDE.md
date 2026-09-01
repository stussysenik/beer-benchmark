# CLAUDE.md — Work Discipline & Code Ethics

## Philosophy

Every character matters. Code is a communication medium between humans — the compiler is just a side effect. Write for the reader, not the writer.

## Principles (Casey Muratori Discipline)

1. **Data First** — Think about the data before the code. What does it look like? How does it flow? The structure of the data determines the structure of the program.

2. **No Over-Engineering** — Solve the problem at hand. Don't build frameworks. Don't add abstractions for hypothetical future needs. The best code is the code you don't write.

3. **Information Density** — Every line should communicate. If a line exists solely to satisfy a compiler or framework, it's waste. Prefer dense, readable interfaces over scattered, "clean" abstractions.

4. **Performance is a Feature** — Cache-friendly, minimal allocations, no unnecessary indirection. Understand what your code actually does at the machine level.

5. **Simplicity** — The simplest solution that works is the best solution. Complexity is a liability, not a feature.

## Code Style

- **Interfaces over classes** — Data shapes, not behavior inheritance
- **Explicit over implicit** — No magic, no hidden state, no surprises
- **Flat over nested** — If you need more than 2 levels of indentation, restructure
- **Types are documentation** — Every type should tell you something about the domain
- **No `any`** — If you can't name it, you don't understand it
- **Functions do one thing** — If you need "and" to describe a function, split it

## Project Structure

```
server/
  data.ts      — Static data substrate (beers, bars, seasons)
  db.ts        — Dynamic data (likes via Vercel KV)
  events.ts    — SSE broadcast bus
  api/         — REST endpoints (thin, no logic)
app/
  pages/       — Vue components (colocated template + style + logic)
```

## Naming

- **Be specific** — `toggleLike` not `handleClick`, `getTop10` not `getData`
- **No abbreviations** — `season` not `szn`, `brewery` not `brwry`
- **Domain language** — Use Czech beer terminology where it adds clarity (ležák, tmavé, světlé)

## Anti-Patterns (Slop)

- ❌ Chained type assertions (`as Foo as Bar`)
- ❌ `any` or `unknown` without a type guard
- ❌ Object parameters with optional fields (use named interfaces)
- ❌ Shape-in-symbol-names (`userDataShape`, `beerListArray`)
- ❌ Conditional empty object spreads (`{...(cond && {x: 1})}`)
- ❌ Runtime `typeof` checks instead of proper type narrowing
- ❌ Functions that return different types based on conditions
- ❌ Comments that explain what the code does (the code should explain itself)

## Design (Refactoring UI)

- **Visual hierarchy** — Primary action stands out, secondary recedes
- **Typography scale** — Hand-crafted sizes (11, 13, 14, 16, 20, 24), two weights (400, 700)
- **Spacing system** — 4, 8, 12, 16, 24, 32, 48, 64. More space around groups than within.
- **Color** — Explicit hex, no rgba. 10 greys, 8 primary shades. Light theme default.
- **Shadows** — Subtle, functional. Small on cards, none on static elements.
- **Whitespace over borders** — Use space to separate, not lines.

## Git

- **Commit messages** — Imperative mood, specific scope, why not what
- **One concern per commit** — Don't mix refactors with features
- **No WIP commits** — If it's not ready, don't commit

## Testing

- **Manual first** — If you can't use it, it doesn't work
- **Edge cases matter** — Empty states, loading states, error states
- **Real data** — Test with production-like data, not mocks
