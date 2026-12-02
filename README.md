# Machines on/off for Herdr

An on/off switch for each machine in the Herdr app. Off removes the machine from your sidebar, and its terminals keep running on it. On adds it back with the same settings.

![Machines on/off](preview.png)

## Install

1. Copy `mods/machine-switch` to `~/.config/herdr-app/mods/`.
2. Press ⌘⇧P and choose "Machines on/off".

The mod runs `hc machine ls`, `hc machine rm` and `hc machine add`. It makes no network calls. How it works: [RECIPE.md](RECIPE.md).
