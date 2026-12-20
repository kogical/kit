# @kogical/kit

Kogical's brand tokens, animated ASCII hero wordmark, interactive prompts, and streaming log viewport for Bun CLIs ([kogical.com](https://kogical.com)).

## Usage

```ts
import {
  confirm,
  createHero,
  isCancel,
  multiselect,
  runWithLogViewport,
  select,
} from "@kogical/kit";

const hero = createHero({ subtitle: "fluctus wizard", indent: "  " });
const breath = await hero.mount({ reserveBelow: 12 });

try {
  await breath.ready;
  const action = await select({
    message: "What do you want to do?",
    options: [
      { value: "install", label: "Install", hint: "build and install" },
      { value: "status", label: "Status" },
    ],
  });
  if (isCancel(action)) process.exit(130);
} finally {
  breath.stop();
}

await runWithLogViewport({
  command: ["just", "doctor"],
  collapseOnSuccess: false,
});
```

## Development

```bash
bun install
bun run examples/demo.ts --wizard
just fmt && just ci
```

Run `just` to list all available recipes. Documentation starts at [docs/README.md](docs/README.md); agents read [AGENTS.md](AGENTS.md) first.
