# RiktigRefactor.TypeScript

**Safe refactoring, built for AI agents.**

[![Build and test](https://github.com/RiktigRefactor/RiktigRefactor.TypeScript/actions/workflows/build-and-test.yml/badge.svg)](https://github.com/RiktigRefactor/RiktigRefactor.TypeScript/actions/workflows/build-and-test.yml)
![Status: early development](https://img.shields.io/badge/status-early%20development-orange)
[![npm](https://img.shields.io/npm/v/riktig-ts)](https://www.npmjs.com/package/riktig-ts)

*Riktig* means "correct" in Swedish/Norwegian.

RiktigRefactor is a family of refactoring tools that always preserve behavior, including in weird edge cases, in untested code, and in very large and complicated code.<!-- include: https://raw.githubusercontent.com/RiktigRefactor/.github/main/profile/about.include.md -->
The bar: select an arbitrary chunk in the middle of a 10,000-line method, extract a new method, and ship to production without worry.

When Riktig cannot prove a transformation is safe, it refuses with a clear reason instead of guessing.<!-- endInclude -->

This is the TypeScript implementation of the [RiktigRefactor specification](https://github.com/RiktigRefactor/riktigrefactor.spec).

<!-- toc -->
## Contents

* [Install](#install)
* [What it can do](#what-it-can-do)
  * [Rename](#rename)
  * [Extract Non-capturing Lambda / IIFE](#extract-non-capturing-lambda--iife)
  * [Make Method Static](#make-method-static)
  * [Move Static Member](#move-static-member)
* [Using it](#using-it)
* [MCP server](#mcp-server)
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

To try the latest prerelease, run `npm install -g riktig-ts@next`.

When npm has a newer version, `riktig-ts` says so on stderr after it runs; it checks at most once a day.
Set `RIKTIG_NO_UPDATE_CHECK=1` to turn that off.

## What it can do

The tool has these refactorings:

| Refactoring | Status |
| --- | :-: |
| Rename | 🟡 |
| Extract Non-capturing Lambda / IIFE | 🟡 |
| [Extract Method](docs/extract-method.md) | 🟡 |
| Make Method Static | 🟡 |
| Move Static Member | 🟡 |
| [Extract Variable](docs/extract-variable.md) | 🟡 |
| [Extract Constant](docs/extract-constant.md) | 🟡 |
| [Inline Variable](docs/inline-variable.md) | 🟡 |
| [Remove Unused Import](docs/remove-unused-import.md) | 🟡 |
| [Convert to Instance Method](docs/convert-to-instance-method.md) | 🟡 |
| [Extract Object from Arguments](docs/extract-object-from-arguments.md) | 🟡 |
| [Replace Duplicate Method](docs/replace-duplicate-method.md) | 🟡 |
| [Replace Parameter with Value](docs/replace-parameter-with-value.md) | 🟡 |
| [Return from Each Branch](docs/return-from-each-branch.md) | 🟡 |
| [Unroll Loop](docs/unroll-loop.md) | 🟡 |
| [Inline Function](docs/inline-function.md) | 🟡 |
| [Move to Module Level](docs/move-to-module-level.md) | 🟡 |
| [Remove Dead Assignment](docs/remove-dead-assignment.md) | 🟡 |
| [Introduce Guard Clause](docs/introduce-guard-clause.md) | 🟡 |
| [Change Comment](docs/change-comment.md) | 🟡 |
| [Remove Comment](docs/change-comment.md) | 🟡 |
| Extract Generator | ❌ |
| [Move to Module](docs/move-to-module.md) | 🟡 |

✅ available · 🚧 in development · 🟡 experimental: may change behavior of your program · ❌ not yet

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

### Make Method Static

Make Method Static turns an instance method into a static method of its class, with the receiver as its first parameter.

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

### Move Static Member

Move Static Member moves a static method or field of a class to another class, and rewrites every reference.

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
riktig-ts rename --experimental --workspace tsconfig.json --file src/order.ts --at 12:5 --new-name count
```

See [the command line](docs/command-line.md) for the options and exit codes, and [the library](docs/library.md) for using it from code.

## MCP server

`riktig-ts mcp` is an [MCP](https://modelcontextprotocol.io/) server on stdin and stdout, for protocol versions 2025-11-25 and 2026-07-28.
It has a tool for each refactoring, such as `extract_method`, and `explain_refusal` and `list_refactorings`.
To add it to Claude Code:

```shell
claude mcp add riktig-ts -- riktig-ts mcp
```

For other clients, the usual configuration is:

```json
{ "mcpServers": { "riktig-ts": { "command": "riktig-ts", "args": ["mcp"] } } }
```

A call gives `workspace` (the absolute path of a `tsconfig.json`), `location` (`file` and `selectionPattern`), `options` (with `"experimental": true`), and `apply` (by default `false`, which writes nothing).

## Reporting issues

File issues at <https://github.com/RiktigRefactor/RiktigRefactor.TypeScript/issues/new/choose>.
`riktig-ts report-issue` prints a draft issue to fill in; it sends nothing, so you decide what to file.
`riktig-ts doctor --workspace tsconfig.json` checks that the tool can work in your workspace; it changes nothing.

## Building and testing

```shell
./build-and-test
```

For more information, see [CONTRIBUTING.md](CONTRIBUTING.md).
