# Third-party notices

Engineer Learning OS is distributed under `AGPL-3.0-only` (see `LICENSE` and `NOTICE`). The third-party components below keep their own licenses. The full inventory of production dependencies is in [docs/legal/DEPENDENCY_LICENSES.md](docs/legal/DEPENDENCY_LICENSES.md); each package's license text ships in its `node_modules/<package>/` directory.

## Code incorporated into this repository

None as of 2026-11-29. Any file copied or adapted from another project must be listed here with:

| File(s) in this repo | Origin (repository, commit) | License | Modified? |
|---|---|---|---|
| — | — | — | — |

## Components needing specific attention

| Component | License | Why it matters |
|---|---|---|
| `@img/sharp-libvips-*` (via `sharp`) | LGPL-3.0-or-later | Prebuilt libvips binary, dynamically loaded. Compatible with the AGPL; whoever redistributes a build must let recipients replace the library and include its license. |
| `caniuse-lite` | CC-BY-4.0 | Browser-support data; requires attribution: "Data from caniuse.com by Alexis Deveria, licensed CC-BY-4.0". |
| `argparse` | Python-2.0 | Permissive, GPL-compatible. |
| `@reactuses/core` | Unlicense | Public-domain dedication. |

## Removed for license reasons

- `@mdxeditor/editor` (unused) was removed on 2026-11-29. It pulled in `@codesandbox/nodebox`, licensed under the *Sustainable Use License*, which restricts commercial use and is incompatible with redistribution under the AGPL.
