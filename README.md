# Herdr mods by Homemade

Mods for the [Herdr](https://herdr.dev) app. Each top-level folder is one mod, laid out the way herdr.dev/mods expects: `mods/<name>/` with the files, plus `RECIPE.md` and `preview.png`.

| Mod | What it does |
| --- | --- |
| [homemade](homemade/) | Your Homemade VMs and sandboxes in the sidebar, with SSH tabs, preview links, sleep, wake and a typed-name delete. Runs the `homemade` command-line tool, which must be installed and signed in. |
| [machine-switch](machine-switch/) | An on/off switch for each machine in the sidebar. Runs `hc machine`. |

## Install a mod

Copy `<mod>/mods/<mod>` to `~/.config/herdr-app/mods/`. Herdr loads it at once. Or ask your agent to add it from herdr.dev/mods.

```sh
git clone https://github.com/usehomemade/herdr-mods.git
cp -R herdr-mods/homemade/mods/homemade ~/.config/herdr-app/mods/         # needs the homemade CLI, signed in
cp -R herdr-mods/machine-switch/mods/machine-switch ~/.config/herdr-app/mods/
```

- `homemade`: put it in a layout block with `{ "mod": "homemade" }`, or use its palette entries (⌘⇧P, "Homemade"). Install the CLI first: `brew install usehomemade/tap/homemade`, then `homemade login`. Suggested keys (not bound for you) are in [homemade/RECIPE.md](homemade/RECIPE.md).
- `machine-switch`: press ⌘⇧P and choose "Machines on/off".

MIT license.
