# RiktigRefactor.TypeScript

**Safe refactoring, built for AI agents.**

[![Build and test](https://github.com/RiktigRefactor/RiktigRefactor.TypeScript/actions/workflows/build-and-test.yml/badge.svg)](https://github.com/RiktigRefactor/RiktigRefactor.TypeScript/actions/workflows/build-and-test.yml)
![Status: early development](https://img.shields.io/badge/status-early%20development-orange)
[![npm](https://img.shields.io/npm/v/riktig-ts)](https://www.npmjs.com/package/riktig-ts)

*Riktig* means "correct" in Swedish/Norwegian.

RiktigRefactor is a family of refactoring tools that always preserve behavior, including in weird edge cases, in untested code, and in very large and complicated code.<!-- include: https://raw.githubusercontent.com/RiktigRefactor/.github/main/profile/about.include.md -->
The bar: select an arbitrary chunk in the middle of a 10,000-line method, extract a new method, and ship to production without worry.

When a tool cannot prove a transformation is safe, it refuses with a clear reason instead of guessing.<!-- endInclude -->

This is the TypeScript implementation of the [RiktigRefactor specification](https://github.com/RiktigRefactor/riktigrefactor.spec).

<!-- toc -->
## Contents

* [Install](#install)
* [What it can do](#what-it-can-do)
  * [Rename](#rename)
  * [Extract Non-capturing Lambda / IIFE](#extract-non-capturing-lambda--iife)
  * [Make method static](#make-method-static)
  * [Move static member](#move-static-member)
* [Using it](#using-it)
* [Reporting issues](#reporting-issues)
* [Building and testing](#building-and-testing)<!-- endToc -->

## Install

It needs Node.js 22 or later.

```shell
npm install -g riktig-ts
riktig-ts install
```

`riktig-ts install` prints instructions for your AI agent to install a `riktig-ts` skill, so it knows to use the tool; give them to your agent.
The skill runs `riktig-ts skill`, which prints the instructions for AI agents (`SKILL.md`) that match the installed version.

Every change to `main` is published as a prerelease; to try the latest, run `npm install -g riktig-ts@next`.

When npm has a newer version, `riktig-ts` says so on stderr after it runs; it checks at most once a day.
Set `RIKTIG_NO_UPDATE_CHECK=1` to turn that off.

## What it can do

The tool has these refactorings:

| Refactoring | Status |
| --- | :-: |
| Rename | 🟡 |
| Extract Non-capturing Lambda / IIFE | 🟡 |
| [Extract Method](docs/extract-method.md) | 🟡 |
| Make method static | 🟡 |
| Move static member | 🟡 |
| [Extract variable](docs/extract-variable.md) | 🟡 |
| [Extract constant](docs/extract-constant.md) | 🟡 |
| [Inline variable](docs/inline-variable.md) | 🟡 |
| [Remove unused import](docs/remove-unused-import.md) | 🟡 |
| [Convert to instance method](docs/convert-to-instance-method.md) | 🟡 |
| [Extract object from arguments](docs/extract-object-from-arguments.md) | 🟡 |
| [Replace duplicate method](docs/replace-duplicate-method.md) | 🟡 |
| [Replace parameter with value](docs/replace-parameter-with-value.md) | 🟡 |
| [Return from each branch](docs/return-from-each-branch.md) | 🟡 |
| [Unroll loop](docs/unroll-loop.md) | 🟡 |
| [Inline function](docs/inline-function.md) | 🟡 |
| [Move to module level](docs/move-to-module-level.md) | 🟡 |
| [Remove dead assignment](docs/remove-dead-assignment.md) | 🟡 |
| [Introduce guard clause](docs/introduce-guard-clause.md) | 🟡 |
| Extract generator | N/A: TypeScript generators can't be split by delegating with `yield*` without changing `return` values and `next(value)` flow |
| [Move to module](docs/move-to-module.md) | 🟡 |

✅ available · 🚧 in development · 🟡 prototype: may change behavior of your program · ❌ not yet · N/A not applicable to TypeScript

### Rename

Rename renames a symbol and every reference to it across the workspace, keeping implicit keys such as `{ total }` intact.

#### Before

```ts
class Order {
  qty = 0;
  total() { return this.qty * 2; }
}
```

#### After

```ts
class Order {
  quantity = 0;
  total() { return this.quantity * 2; }
}
```

See more details in [docs/rename.md](docs/rename.md).

### Extract Non-capturing Lambda / IIFE

Extract Non-capturing Lambda / IIFE wraps a selected expression, or whole statements of one block, in an immediately-invoked arrow function.

#### Before

```ts
const total = price * qty;
```

#### After

```ts
const total = ((price: number, qty: number): number => price * qty)(price, qty);
```

See more details in [docs/extract-iife.md](docs/extract-iife.md).

### Make method static

Make method static turns an instance method into a static method of its class, with the receiver as its first parameter.

#### Before

```ts
total(qty: number) { return this.price * qty; }
const t = order.total(3);
```

#### After

```ts
static total(order: Order, qty: number) { return order.price * qty; }
const t = Order.total(order, 3);
```

See more details in [docs/make-method-static.md](docs/make-method-static.md).

### Move static member

Move static member moves a static method or field of a class to another class, and rewrites every reference.

#### Before

```ts
class Order {
  static rate() { return 0.2; }
}
const r = Order.rate();
```

#### After

```ts
class Pricing {
  static rate() { return 0.2; }
}
const r = Pricing.rate();
```

See more details in [docs/move-static-member.md](docs/move-static-member.md).

## Using it

After [installing it](#install), for example:

```shell
riktig-ts rename --workspace tsconfig.json --file src/order.ts --at 12:5 --new-name count
```

See [the command line](docs/command-line.md) for the options and exit codes, and [the library](docs/library.md) for using it from code.

## Reporting issues

File issues at <https://github.com/RiktigRefactor/RiktigRefactor.TypeScript/issues/new/choose>.
`riktig-ts report-issue` prints a draft issue to fill in; it sends nothing, so you decide what to file.
`riktig-ts doctor --workspace tsconfig.json` checks that the tool can work in your workspace; it changes nothing.

## Building and testing

```shell
./build-and-test
```

For more information, see [CONTRIBUTING.md](CONTRIBUTING.md).
