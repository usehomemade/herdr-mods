# Machines on/off for Herdr

An on/off switch for each machine in the Herdr app. Off removes the machine from your sidebar, and its terminals keep running on it. On adds it back with the same settings.

![Machines on/off](preview.png)

## Install

1. Copy `machine-switch/mods/machine-switch` from this repo to `~/.config/herdr-app/mods/`.
2. Press ⌘⇧P and choose "Machines on/off".

The mod runs `hc machine ls`, `hc machine rm` and `hc machine add`. It makes no network calls.

Turning a machine back on needs ssh to log in without a password. If you added the machine by typing a password, add your public key to its `~/.ssh/authorized_keys` first. How it works: [RECIPE.md](RECIPE.md).
