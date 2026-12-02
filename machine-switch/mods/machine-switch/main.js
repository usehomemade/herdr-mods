// Machines on/off: one switch per saved machine.
// Off saves how the machine was added, then runs `hc machine rm`
// (its terminals and spaces keep running there). On runs `hc machine add`
// again with the saved settings. Opened as a dialog from the command
// palette (Machines on/off) or with `mod.open machine-switch`.

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { hc, theme, checking, notify } from "herdr";

const KEY = "machine-switch.off";

function loadOff() {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {}; } catch { return {}; }
}
function saveOff(off) { localStorage.setItem(KEY, JSON.stringify(off)); }

function errorText(r) {
  try { return JSON.parse(r.stdout || r.stderr).error?.message ?? "it didn't work"; }
  catch { return (r.stderr || r.stdout || "it didn't work").trim(); }
}

export default class MachineSwitch extends View {
  init(_props, cx) {
    this.on = [];      // machines hc knows now
    this.busy = {};    // name -> true while switching
    this.error = {};   // name -> last error
    this.loaded = false;
    if (checking()) { this.loaded = true; return; }
    cx.spawn(async (cx) => { await this.refresh(); cx.notify(); });
  }

  async refresh() {
    const r = await hc(["machine", "ls", "--json"]).catch(() => null);
    try { this.on = r?.code === 0 ? (JSON.parse(r.stdout).machines ?? []) : []; } catch { this.on = []; }
    this.loaded = true;
  }

  rows() {
    const off = loadOff();
    const rows = this.on.map((m) => ({ name: m.name, on: true, state: m.state, m }));
    for (const [name, m] of Object.entries(off)) {
      if (!rows.some((r) => r.name === name)) rows.push({ name, on: false, state: "off", m });
    }
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  }

  toggle(row, cx) {
    if (this.busy[row.name]) return;
    this.busy[row.name] = true;
    delete this.error[row.name];
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        if (row.on) await this.turnOff(row.m);
        else await this.turnOn(row.name, row.m);
      } catch (e) {
        this.error[row.name] = String(e?.message ?? e);
      }
      delete this.busy[row.name];
      await this.refresh();
      cx.notify();
    });
  }

  async turnOff(m) {
    const off = loadOff();
    off[m.name] = { name: m.name, target: m.target, session: m.session ?? null, via: Boolean(m.via), temporary: Boolean(m.temporary) };
    saveOff(off); // save first, so a failed rm never loses how to add it back
    const r = await hc(["machine", "rm", m.name, "--json"]);
    if (r.code !== 0) {
      delete off[m.name];
      saveOff(off);
      throw new Error(errorText(r));
    }
    notify({ title: `${m.name} is off`, body: "Its terminals keep running there.", timeout: 3000 });
  }

  async turnOn(name, m) {
    const args = ["machine", "add"];
    if (m.via) args.push("--via", m.target); else args.push(m.target);
    args.push("--name", name);
    if (m.session) args.push("--session", m.session);
    if (m.temporary) args.push("--temp");
    args.push("--json");
    const r = await hc(args);
    if (r.code !== 0) {
      const target = /^[a-z0-9_@%+=:,./-]+$/i.test(m.target) ? m.target : "'" + m.target.replace(/'/g, "'\\''") + "'";
      throw new Error(`${errorText(r)} Run \`hc machine add ${target} --name ${name}\` in a terminal if it needs an answer.`);
    }
    const off = loadOff();
    delete off[name];
    saveOff(off);
    notify({ title: `${name} is on`, timeout: 3000 });
  }

  pill(t, row) {
    const on = row.on, busy = this.busy[row.name];
    return div().id(`ms-switch-${row.name}`).flex_none().w(34).h(20).rounded(10).p(2)
      .bg(on ? t.accent : t.input).opacity(busy ? 0.5 : 1)
      .cursor_pointer()
      .on_click((_e, cx) => { cx.stop_propagation(); this.toggle(row, cx); })
      .child(h_flex().size_full().when(on, (el) => el.justify_end())
        .child(div().w(16).h(16).rounded(8).bg(on ? t.accent_foreground : t.surface)));
  }

  render(cx) {
    const t = theme();
    const rows = this.rows();
    const body = !this.loaded
      ? div().text_color(t.muted).child("Loading…")
      : !rows.length
        ? div().text_color(t.muted).child("No machines added yet.")
        : v_flex().gap(2).children(rows.map((row) =>
            v_flex().id(`ms-row-${row.name}`).px(8).py(6).rounded(6).hover((s) => s.bg(t.hover))
              .child(h_flex().gap(10).items_center()
                .child(v_flex().flex_1().min_w(0)
                  .child(div().text_color(t.foreground).truncate().child(row.name))
                  .child(div().text_size(11.5).text_color(this.error[row.name] ? t.blocked : t.dim)
                    .child(this.busy[row.name] ? (row.on ? "Turning off…" : "Turning on…") : (row.state ?? "offline").replace(/_/g, " "))))
                .child(this.pill(t, row)))
              .when(Boolean(this.error[row.name]), (el) => el.child(
                div().pt(4).text_size(11.5).text_color(t.blocked).child(this.error[row.name])))));
    return v_flex().id("root").size_full().bg(t.popover).p(12).gap(10).text_size(13)
      .child(div().font_semibold().text_color(t.foreground).child("Machines"))
      .child(body)
      .child(div().text_size(11.5).text_color(t.dim).child("Off hides a machine here. Its terminals keep running on it."));
  }
}
