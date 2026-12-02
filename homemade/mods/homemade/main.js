// Homemade: your VMs and sandboxes in Herdr's sidebar.
// One mod, several views picked by props: the panel (no props), the status bar counts ({ status }),
// and the popups the panel opens ({ menu }, { confirm }, { details }, { newMenu }).
// Data comes from ./store.js (shared cached list), calls go through ./cli.js, what a row can do is in ./actions.js.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { run, theme, shared, props, checking, nextCommand, openOverlay, closeOverlay, notify } from "herdr";
import { settingsFrom } from "./cli.js";
import { list, poll, expectSignIn, RETRY_MS } from "./store.js";
import { groups, stateKind, STATE_TEXT, timeLeft, clock, countsText, previews, findRow, host, plural } from "./rows.js";
import { VmPane, openVmPane } from "./pane.js";
import { endedRows, REASON_TEXT } from "./ended.js";
import { warnExpiring, minutesLeft, WARN_MIN } from "./expiry.js";
import { expiryView } from "./expiry-view.js";
import { pending, drain, menuItems, extendItems, menuHeight, connected, connectedTerminals, canSsh, sshTab, sshSplit, openUrl, enqueue } from "./actions.js";
import { openNewVm as newVm, openNewSandbox as newSandbox, initNew, newDialog, testCreate } from "./newdialog.js";
import { initPicker, pickerView, testPick } from "./picker.js";
import { drainCreates, watchCreated, enqueueCreate } from "./creating.js";
import { handleCommand } from "./commands.js";

const INSTALL = [
  { id: "brew", text: "brew install usehomemade/tap/homemade" },
  { id: "curl", text: "curl -fsSL https://homemade.dev/install.sh | bash" },
];

const icon = (name) => `mods/homemade/${name}.svg`;
const glyph = (name, t, size = 14, color = t.muted) => (name === "terminal" || name === "panel-right" || name === "plus" || name === "chevron-right" || name === "chevron-left" ? svg(`mods/workspace-chrome/${name}.svg`) : svg(icon(name))).size(size).flex_none().text_color(color);

export default class Homemade extends View {
  init(_p, cx) {
    this.settings = settingsFrom(shared, props);
    this.showHow = Boolean(props()?.showHow); // the prop is a test hook
    this.copied = null;
    this.hov = null; // key of the row under the pointer
    this.sel = null; // key of the row the keyboard is on
    this.order = []; // keys in the order they are drawn, for the arrow keys
    this.at = 0; // menu: highlighted entry
    this.sub = null; // menu: "open" | "copy" while a port list shows
    const p = props() ?? {};
    this.handle = cx.focus_handle();
    if (p.confirm) { this.initConfirm(cx, p.confirm); return; }
    if (p.newVm || p.newSandbox) { initNew(this, cx, p); return; }
    if (p.pick) { initPicker(this, cx, p); return; }
    if (p.menu || p.details || p.newMenu || p.expiry) {
      this.handle.focus();
      // The warning keeps its minutes fresh and closes itself once the sandbox is gone or was extended past the warning.
      if (p.expiry) cx.timer.every(5000, (cx) => { const r = findRow(list(), p.expiry.key); if (!r || minutesLeft(r.expiresAt, Date.now()) > WARN_MIN) closeOverlay(p.overlay); else cx.notify(); });
      return;
    }
    if (p.vm) { this.vmPane = new VmPane(this); this.vmPane.init(cx); return; } // the VM pane (./pane.js)
    if (checking()) return;
    poll(cx, this.settings);
    // The panel and the status bar copy each check once a second. poll() decides whether a fetch is due and
    // does nothing while the window is hidden; drain() runs what the menus queued. Only an error countdown
    // redraws on its own (every 5 s).
    this.ticks = 0;
    cx.timer.every(1000, (cx) => {
      this.ticks++;
      this.settings = settingsFrom(shared, props);
      poll(cx, this.settings);
      drain(cx, this.settings);
      drainCreates(cx, this.settings);
      watchCreated(this.settings, this);
      warnExpiring(list(), Date.now(), this.settings);
      // Minutes left change once a minute; an ended row leaves after its minute, so redraw every 5 s while one shows.
      if ((list().error && this.ticks % 5 === 0) || this.ticks % 60 === 0 || (this.ticks % 5 === 0 && endedRows(Date.now()).length)) cx.notify();
      if (p.test && !this.tested && this.ticks >= 2 && (p.test.open === "new" || groups(list()).some((g) => g.rows.some((r) => r.name === p.test.name)))) { this.tested = true; this.runTest(p.test); cx.notify(); }
    });
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c === "focus" && !p.status) { this.handle.focus(); this.sel = this.sel ?? this.order[0] ?? null; cx.notify(); }
        else if (handleCommand(c, this)) cx.notify();
      }
    });
  }

  // The delete dialog's text field. It starts empty and takes the keyboard, so nothing but typing the name can enable Delete.
  initConfirm(cx, c) {
    this.handle = cx.focus_handle();
    this.typed = "";
    this.inputFocused = true;
    this.input = InputState.new({ placeholder: "Name" });
    this.input.on("change", (_e, cx) => { this.typed = this.input.value(); cx.notify(); });
    this.input.on("focus", (_e, cx) => { this.inputFocused = true; cx.notify(); });
    this.input.on("blur", (_e, cx) => { this.inputFocused = false; cx.notify(); });
    // No "submit" handler on purpose: Enter in the field does nothing.
    this.input.focus();
    cx.timer.after(600, () => this.input.focus());
  }

  // A test hook: open a popup for the row called test.name, so a screenshot can show it (pane props).
  runTest(test) {
    if (test.create) return testCreate(test.create);
    if (test.pick) return testPick(test.pick.mode, test.pick.name, this.settings);
    if (test.use) return enqueueCreate({ kind: "use", target: test.use });
    const row = groups(list()).flatMap((g) => g.rows).find((r) => r.name === test.name);
    if (test.open === "new") return this.openNew(test.at);
    if (!row) return;
    if (test.hover) this.hov = row.key;
    if (test.sel) this.sel = row.key;
    if (test.act) enqueue(test.act, row.key, test.minutes ? { minutes: test.minutes } : {});
    if (test.ssh) sshTab(row, this.settings, test.where);
    if (test.split) sshSplit(row, this.settings, test.where);
    if (test.open === "menu") this.openMenu(row, test.at, test.sub);
    else if (test.open === "confirm") this.openConfirm(row);
    else if (test.open === "details") this.openDetails(row);
    else if (test.open === "vm") this.openVm(row);
  }

  // ---- opening popups ----

  openMenu(row, at, sub) {
    openOverlay({ mod: "homemade", kind: "popup", width: 244, height: menuHeight(row), ...(at ? { at } : {}), props: { menu: { key: row.key, sub }, settings: this.settings } });
  }
  openVm(row) { if (row.kind === "vm") openVmPane(row); else this.openDetails(row); }
  openNew(at) {
    openOverlay({ mod: "homemade", kind: "popup", width: 190, height: 82, ...(at ? { at } : {}), props: { newMenu: true, settings: this.settings } });
  }
  openConfirm(row) {
    openOverlay({ mod: "homemade", kind: "dialog", width: 400, height: 226 + (connected(row) > 0 ? 26 : 0), props: { confirm: { key: row.key, name: row.name, count: connected(row) }, settings: this.settings } });
  }
  openDetails(row) {
    openOverlay({ mod: "homemade", kind: "dialog", width: 460, height: 150 + 29 * (row.kind === "vm" ? 8 : 6) + 25 * previews(row).length + (connected(row) > 0 ? 28 + 25 * connected(row) : 0), props: { details: { key: row.key }, settings: this.settings } });
  }

  // ---- small parts ----

  button(t, id, label, onClick, primary = false) {
    return div().id(id).flex_none().px(10).py(5).rounded(6).cursor_pointer().text_size(12).font_semibold()
      .bg(primary ? t.solid : t.raised).text_color(primary ? t.solid_foreground : t.foreground)
      .hover((s) => s.bg(primary ? t.accent : t.hover)).on_click(onClick).child(label);
  }

  iconButton(t, id, name, onClick) {
    return div().id(id).size(22).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
      .hover((s) => s.bg(t.raised)).on_click((e, cx) => { cx.stop_propagation(); onClick(e, cx); })
      .child(glyph(name, t, 14, t.muted));
  }

  card(t, title, body, actions, extra = []) {
    return v_flex().px(14).py(16).gap(8)
      .child(div().text_size(13).font_semibold().text_color(t.foreground).child(title))
      .child(div().text_size(12).text_color(t.muted).child(body))
      .child(h_flex().gap(8).flex_wrap().children(actions))
      .children(extra);
  }

  noCli(t) {
    const how = this.showHow ? INSTALL.map((c) =>
      h_flex().gap(8).items_center().p(8).rounded(6).bg(t.raised)
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.foreground).child(c.text))
        .child(this.button(t, `copy-${c.id}`, this.copied === c.id ? "Copied" : "Copy", (_e, cx) => { cx.write_to_clipboard(c.text); this.copied = c.id; cx.notify(); }))) : [];
    return this.card(t, "Install the Homemade command", "This panel needs homemade on this Mac. Herdr could not find it.", [
      this.button(t, "hm-how", this.showHow ? "Hide" : "Show how", (_e, cx) => { this.showHow = !this.showHow; cx.notify(); }, true),
      this.button(t, "hm-check", "Check again", (_e, cx) => poll(cx, this.settings, { force: true })),
    ], how);
  }

  signedOut(t) {
    return this.card(t, "Sign in to Homemade", "The panel uses the homemade command on this Mac, and it is signed out.", [
      this.button(t, "hm-signin", "Sign in", () => {
        expectSignIn();
        run("tab.new", { name: "Homemade sign in", argv: [this.settings.cli, "login"] });
      }, true),
    ]);
  }

  banner(t, l, now) {
    const e = l.error;
    const secs = Math.max(0, Math.round(((l.retryAt ?? now) - now) / 1000 / 5) * 5);
    const text = e.kind === "offline" ? "Can't reach Homemade." : e.kind === "context" ? `${e.message}. Run homemade use <team>.` : `Homemade failed: ${e.message}.`;
    return v_flex().px(14).py(10).gap(6).border_b(1).border_color(t.border)
      .child(div().text_size(12).text_color(t.foreground).child(`${text} Trying again in ${secs || RETRY_MS / 1000}s.`))
      .child(h_flex().gap(8).items_center()
        .child(this.button(t, "hm-retry", "Retry now", (_e, cx) => poll(cx, this.settings, { force: true })))
        .when(Boolean(l.okAt), (el) => el.child(div().text_size(12).text_color(t.dim).child(`as of ${clock(l.okAt)}`))));
  }

  // A dot for state, never a ring (rings are agents). Starting and going-to-sleep rows share one spinner.
  dot(t, kind, busy) {
    if (kind === "starting" || busy) return svg("mods/homemade/spinner.svg").size(10).mx(-1).flex_none().text_color(t.working).spin(900);
    const color = kind === "running" ? t.ansi2 : kind === "failed" ? t.blocked : t.dim;
    return div().size(8).rounded(4).flex_none().bg(color);
  }

  // ---- the rows ----

  primary(row, cx) {
    if (canSsh(row)) sshTab(row, this.settings);
    else this.openDetails(row);
  }

  rowView(t, r, now) {
    const kind = stateKind(r.state);
    const pend = pending.get(r.key);
    const hovered = this.hov === r.key && !pend;
    const selected = this.sel === r.key;
    const ports = previews(r);
    let text = pend ? `${pend}…` : STATE_TEXT[kind] ?? "";
    let warn = false;
    if (r.kind === "sb" && !pend && kind !== "starting") {
      text = timeLeft(r.expiresAt, now);
      warn = minutesLeft(r.expiresAt, now) <= WARN_MIN;
    }
    const color = kind === "failed" ? t.blocked : warn ? t.working : t.muted;
    const dim = kind === "asleep" || kind === "deep";
    return h_flex().id(`row-${r.key}`).h(28).flex_none().px(8).gap(8).items_center().rounded(8).cursor_pointer()
      .when(selected, (el) => el.bg(t.selected))
      .hover((s) => s.bg(selected ? t.selected : t.hover))
      .on_hover((h, cx) => { if (h) this.hov = r.key; else if (this.hov === r.key) this.hov = null; cx.notify(); })
      .on_click((e, cx) => {
        this.handle.focus();
        this.sel = r.key;
        if (e.modifiers.platform && canSsh(r)) sshSplit(r, this.settings);
        else this.primary(r, cx);
        cx.notify();
      })
      .on_mouse_down("right", (_e, cx) => { this.handle.focus(); this.sel = r.key; this.openMenu(r); cx.notify(); })
      .child(this.dot(t, kind, Boolean(pend)))
      .child(div().flex_1().min_w(0).truncate().text_size(13).text_color(dim ? t.muted : t.foreground).child(r.name))
      .child(hovered
        ? h_flex().flex_none().gap(2).items_center()
            .when(canSsh(r), (el) => el.child(this.iconButton(t, `ssh-${r.key}`, "terminal", () => sshTab(r, this.settings))))
            .when(ports.length > 0 && kind === "running", (el) => el.child(this.iconButton(t, `pv-${r.key}`, "external", (_e, cx) => (ports.length === 1 ? openUrl(ports[0].url) : this.openMenu(r, undefined, "open")))))
            .child(this.iconButton(t, `more-${r.key}`, "ellipsis", () => this.openMenu(r)))
        : div().flex_none().text_size(12).text_color(color).child(text));
  }

  // A sandbox that just left the list: dim, not clickable, with the reason, for one minute.
  endedRow(t, e) {
    return h_flex().id(`ended-${e.id}`).h(28).flex_none().px(8).gap(8).items_center().rounded(8)
      .child(div().size(8).rounded(4).flex_none().bg(e.reason === "failed" ? t.blocked : t.dim))
      .child(div().flex_1().min_w(0).truncate().text_size(13).text_color(t.dim).child(e.name))
      .child(div().flex_none().text_size(12).text_color(e.reason === "failed" ? t.blocked : t.dim).child(`ended: ${REASON_TEXT[e.reason]}`));
  }

  groupHeader(t, title) {
    return div().px(8).pt(10).pb(3).text_size(11).font_semibold().text_color(t.dim).child(title);
  }

  rows(t, l, now) {
    const out = [];
    this.order = [];
    const gone = endedRows(now);
    const gs = groups(l);
    if (gone.length && !gs.some((g) => g.id === "sandboxes")) gs.push({ id: "sandboxes", title: "Sandboxes", rows: [] });
    for (const g of gs) {
      out.push(this.groupHeader(t, g.title));
      for (const r of g.rows) { this.order.push(r.key); out.push(this.rowView(t, r, now)); }
      if (g.id === "sandboxes") for (const e of gone) out.push(this.endedRow(t, e));
    }
    return out;
  }

  empty(t) {
    return v_flex().px(16).py(14).gap(10)
      .child(div().text_size(13).font_semibold().text_color(t.foreground).child("No VMs yet"))
      .child(div().text_size(12).text_color(t.muted).child("A VM is a full dev machine for one of your projects."))
      .child(div().text_size(12).text_color(t.muted).child("A sandbox is a throwaway one that deletes itself."))
      .child(h_flex().gap(8).flex_wrap().child(this.button(t, "hm-new-vm", "New VM", () => newVm(this.settings), true)).child(this.button(t, "hm-new-sb", "New sandbox", () => newSandbox(this.settings))));
  }

  loading(t) {
    return v_flex().px(16).py(12).gap(10).children([140, 100, 120].map((w, i) =>
      div().h(12).w(w).rounded(4).bg(t.input).loop("opacity", { from: 0.4, to: 1, period: 1200 })));
  }

  // Arrows, Enter, Space, Delete while the panel has the keyboard.
  key(e, cx) {
    const at = this.order.indexOf(this.sel);
    const row = this.sel && findRow(list(), this.sel);
    if (e.key === "down") this.sel = this.order[Math.min(this.order.length - 1, at + 1)] ?? null;
    else if (e.key === "up") this.sel = this.order[Math.max(0, at - 1)] ?? null;
    else if (!row) return;
    else if (e.keystroke === "cmd-enter") { if (canSsh(row)) sshSplit(row, this.settings); }
    else if (e.key === "enter") this.primary(row, cx);
    else if (e.key === "space") this.openVm(row);
    else if (e.key === "e" && row.kind === "sb") this.openMenu(row, undefined, "extend");
    else return;
    cx.stop_propagation();
    cx.notify();
  }

  // ---- views ----

  panel(t) {
    const test = props()?.test ?? {};
    // Test hooks (pane props): draw the loading or empty state, or add made-up rows to see more states.
    const l = { ...list(), ...(test.loading ? { loaded: false, error: null } : {}) };
    if (test.empty) { l.vms = []; l.sandboxes = []; }
    if (test.extra) l.vms = [...l.vms, ...test.extra];
    const now = Date.now();
    const kind = l.error?.kind;
    let body;
    if (kind === "noCli") body = this.noCli(t);
    else if (kind === "signedOut") body = this.signedOut(t);
    else if (!l.loaded && !l.error) body = this.loading(t);
    else {
      const rows = this.rows(t, l, now);
      body = v_flex().flex_1().min_h(0)
        .when(Boolean(l.error), (el) => el.child(this.banner(t, l, now)))
        .child(rows.length
          ? v_flex().id("hm-scroll").flex_1().min_h(0).overflow_y_scrollbar().px(8).pb(8)
              .when(Boolean(l.error), (el) => el.opacity(0.5))
              .children(rows)
          : this.empty(t));
    }
    const ready = l.loaded && kind !== "noCli" && kind !== "signedOut";
    // Same header and top line as the Spaces and Agents lists, so the three read as one sidebar.
    return v_flex().id("hm-panel").size_full().min_h(0).bg(t.chrome).border_t(1).border_color(t.border).track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .child(h_flex().h(41).pt(14).pb(5).pl(16).pr(10).flex_none().items_center().justify_between()
        .child(div().text_size(11.5).font_medium().text_color(t.dim).child("Homemade"))
        .when(ready, (el) => el.child(this.iconButton(t, "hm-plus", "plus", (e) => this.openNew()))))
      .child(body);
  }

  statusBar(t) {
    const l = list();
    const e = l.error?.kind;
    const text = e === "noCli" ? "Homemade not installed" : e === "signedOut" ? "Homemade signed out" : !l.loaded ? "" : countsText(l) + (e ? " (old)" : "");
    return h_flex().size_full().px(14).items_center().bg(t.chrome).border_t(1).border_color(t.border).text_size(11.8).text_color(t.muted).child(text);
  }

  // The right-click and More menu. Up/Down move, Enter runs, Right opens a port list, Left or Esc goes back.
  menu(t, cx) {
    const p = props().menu;
    const row = findRow(list(), p.key);
    if (!row) return div().p(12).text_size(12).text_color(t.muted).child("That VM is gone.");
    if (this.sub === null && p.sub) { this.sub = p.sub; if (p.sub === "extend") this.at = 1; }
    const ports = previews(row);
    const items = this.sub === "extend"
      ? [{ id: "back", label: "Keep this sandbox for", icon: "chevron-left" }, ...extendItems()]
      : this.sub
      ? [{ id: "back", label: this.sub === "open" ? "Open preview" : "Copy preview link", icon: "chevron-left" }, ...ports.map((x) => ({ id: `port:${x.port}`, label: `:${x.port}`, note: host(x.url), icon: this.sub === "open" ? "external" : "link" }))]
      : menuItems(row);
    const live = (i) => !items[i]?.disabled;
    const go = (d) => { let n = this.at; for (let k = 0; k < items.length; k++) { n = (n + d + items.length) % items.length; if (live(n)) break; } this.at = n; };
    const close = () => closeOverlay(props().overlay);
    const choose = (it, cx) => {
      if (!it || it.disabled) return;
      if (it.id === "back") { this.sub = null; this.at = 0; return; }
      if (it.id.startsWith("port:")) {
        const url = ports.find((x) => x.port === it.id.slice(5)).url;
        close();
        if (this.sub === "open") openUrl(url);
        else { cx.write_to_clipboard(url); notify({ title: "Link copied", body: url, level: "success", timeout: 2500 }); }
        return;
      }
      if (it.id.startsWith("extend:")) { close(); enqueue("extend", row.key, { minutes: Number(it.id.slice(7)) }); return; }
      if (it.sub) { this.sub = it.sub; this.at = 1; return; }
      close();
      const s = this.settings;
      if (it.id === "ssh-tab") sshTab(row, s);
      else if (it.id === "ssh-split") sshSplit(row, s);
      else if (it.id === "details") this.openVm(row);
      else if (it.id === "editor") enqueue("editor", row.key);
      else if (it.id === "preview") openUrl(ports[0].url);
      else if (it.id === "copy-link") { cx.write_to_clipboard(ports[0].url); notify({ title: "Link copied", body: ports[0].url, level: "success", timeout: 2500 }); }
      else if (it.id === "sleep" || it.id === "wake") enqueue(it.id, row.key);
      else if (it.id === "delete") this.openConfirm(row);
    };
    return v_flex().id("hm-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .on_key_down((e, cx) => {
        if (e.key === "down") go(1);
        else if (e.key === "up") go(-1);
        else if (e.key === "enter" || (e.key === "right" && items[this.at]?.sub)) choose(items[this.at], cx);
        else if (e.key === "left" && this.sub) { this.sub = null; this.at = 0; }
        else if (e.key === "escape") { if (this.sub) { this.sub = null; this.at = 0; } else close(); }
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .children(items.map((it, i) => v_flex()
        .when(Boolean(it.sep) && i > 0, (el) => el.child(div().mx(7).my(4).h(1).bg(t.border)))
        .child(h_flex().id(`mi-${it.id}`).h(31).px(8).gap(9).rounded(7).items_center()
          .text_color(it.danger ? t.blocked : t.foreground).when(Boolean(it.disabled), (el) => el.opacity(0.4))
          .when(i === this.at && !it.disabled, (el) => el.bg(t.selected))
          .when(!it.disabled, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)))
          .on_click((_e, cx) => { choose(it, cx); cx.notify(); })
          .child(glyph(it.icon, t, 14, it.danger ? t.blocked : t.muted))
          .child(div().when(!it.note, (el) => el.flex_1()).when(Boolean(it.note), (el) => el.flex_none()).truncate().child(it.label))
          .when(Boolean(it.note), (el) => el.child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(it.note)))
          .when(Boolean(it.hint) && !this.sub, (el) => el.child(div().text_size(11).text_color(t.dim).child(it.hint)))
          .when(Boolean(it.sub) && !this.sub, (el) => el.child(glyph("chevron-right", t, 12, t.dim))))));
  }

  newMenu(t) {
    const close = () => closeOverlay(props().overlay);
    const item = (id, label, fn) => h_flex().id(id).h(31).px(8).gap(9).rounded(7).items_center().text_color(t.foreground).cursor_pointer()
      .hover((s) => s.bg(t.hover)).on_click(() => { close(); fn(); }).child(glyph("plus", t, 14)).child(div().flex_1().child(label));
    return v_flex().w_full().p(5).bg(t.popover).text_size(12.8)
      .child(item("nm-vm", "New VM", () => newVm(this.settings))).child(item("nm-sb", "New sandbox", () => newSandbox(this.settings)));
  }

  // Delete is the most dangerous thing in the panel, so it takes work: the person types the VM name (or the sandbox's short id)
  // and only then does the Delete button turn on. Enter never confirms; only a click on the enabled button deletes.
  confirm(t) {
    const p = props().confirm;
    const row = findRow(list(), p.key);
    const close = () => closeOverlay(props().overlay);
    const name = row?.name ?? p.name;
    const match = Boolean(row) && this.typed === name;
    const yes = () => {
      if (!match) return;
      close();
      // The only place a delete is queued. "confirmed" is the typed name; drain() refuses a delete without it.
      enqueue("delete", row.key, { confirmed: this.typed });
    };
    const n = p.count ?? 0;
    const button = (id, label, bg, fg, onClick, on = true) => h_flex().id(id).h(32).px(14).items_center().rounded(8).border_1().border_color(id === "hm-no" ? t.input : bg).bg(bg).text_color(fg)
      .when(on, (el) => el.cursor_pointer().hover((s) => s.opacity(0.88))).when(!on, (el) => el.opacity(0.4)).on_click(() => { if (on) onClick(); }).child(label);
    return v_flex().id("hm-confirm").track_focus(this.handle)
      .on_key_down((e, cx) => { if (e.key === "escape") close(); else if (e.key !== "enter") return; cx.stop_propagation(); })
      .size_full().min_h(0).p(18).gap(10).rounded(8).bg(t.popover).text_size(13)
      .child(h_flex().items_center().child(div().flex_1().text_size(15).font_semibold().text_color(t.foreground).child(`Delete ${name}?`)).child(div().text_size(11).text_color(t.dim).child("Esc")))
      .child(div().text_color(t.muted).child(row?.kind === "sb" ? "The sandbox and anything in it are gone for good." : "Its disk and any work not pushed are gone for good."))
      .when(n > 0, (el) => el.child(div().text_color(t.muted).child(`${plural(n, "Herdr terminal")} ${n === 1 ? "is" : "are"} connected to it. ${n === 1 ? "It ends" : "They end"} too.`)))
      .child(div().text_color(t.muted).child(`Type ${name} to confirm.`))
      .child(Input.new(this.input).h(36).px(10).rounded(9).border_1().border_color(this.inputFocused ? t.accent : t.input).bg(t.background).text_size(12.8).text_color(t.foreground))
      .child(div().flex_1())
      .child(h_flex().justify_end().gap(8).text_size(12)
        .child(button("hm-no", "Cancel", t.raised, t.foreground, close))
        .child(button("hm-yes", "Delete", t.blocked, t.solid_foreground, yes, match)));
  }

  details(t) {
    const row = findRow(list(), props().details.key);
    const close = () => closeOverlay(props().overlay);
    if (!row) return div().p(18).text_size(13).text_color(t.muted).child("That VM is gone.");
    const r = row.raw;
    const terms = connectedTerminals(row);
    const kind = stateKind(row.state);
    const when = (iso) => (iso ? new Date(iso).toLocaleString() : "");
    const fact = (k, v) => v ? h_flex().gap(12).items_start().child(div().w(84).flex_none().text_color(t.dim).child(k)).child(div().flex_1().min_w(0).text_color(t.foreground).child(String(v))) : null;
    const facts = row.kind === "vm"
      ? [["State", `${STATE_TEXT[kind] ?? row.state}`], ["Team", row.org], ["Project", row.projectName], ["Branch", r.branch], ["Size", r.vcpu ? `${r.vcpu} vCPU, ${Math.round(r.ramMb / 1024)} GB, ${r.diskGb} GB disk` : null], ["Region", r.region], ["Created", when(r.createdAt)], ["Last active", when(r.lastActiveAt)]]
      : [["State", row.state], ["Project", row.projectName], ["Size", r.size], ["Region", r.region], ["Created", when(r.createdAt)], ["Deletes", when(row.expiresAt)]];
    return v_flex().id("hm-details").track_focus(this.handle)
      .on_key_down((e, cx) => { if (e.key === "escape" || e.key === "enter" || e.key === "space") { close(); cx.stop_propagation(); } })
      .size_full().min_h(0).p(18).gap(8).rounded(8).bg(t.popover).text_size(12.5)
      .child(h_flex().items_center().gap(8).child(this.dot(t, kind, false)).child(div().flex_1().text_size(15).font_semibold().text_color(t.foreground).child(row.name)).child(div().text_size(11).text_color(t.dim).child("Esc")))
      .children(facts.map(([k, v]) => fact(k, v)).filter(Boolean))
      .child(div().mt(4).text_color(t.dim).child("Preview links"))
      .children(previews(row).map((x) => h_flex().id(`dl-${x.port}`).gap(12).h(24).items_center().rounded(6).px(6).mx(-6).cursor_pointer().hover((s) => s.bg(t.hover))
        .on_click(() => openUrl(x.url))
        .child(div().w(52).flex_none().text_color(t.foreground).child(`:${x.port}`))
        .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(host(x.url)))
        .child(glyph("external", t, 12, t.dim))))
      .when(terms.length > 0, (el) => el.child(div().mt(4).text_color(t.dim).child("Terminals in this VM")))
      .children(terms.map((x) => h_flex().id(`dt-${x.address}`).gap(12).h(24).items_center().rounded(6).px(6).mx(-6).cursor_pointer().hover((s) => s.bg(t.hover))
        .on_click(() => { close(); run("pane.focus", { terminal: x.address }); })
        .child(div().w(52).flex_none().text_color(t.foreground).child(x.address))
        .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(x.labels?.where ?? x.name ?? "terminal"))
        .child(glyph("terminal", t, 12, t.dim))))
      .child(div().flex_1())
      .child(h_flex().justify_end().child(this.button(t, "hm-close", "Close", close)));
  }

  render(cx) {
    const t = theme();
    const p = props() ?? {};
    if (p.menu) return this.menu(t, cx);
    if (p.newMenu) return this.newMenu(t);
    if (p.newVm || p.newSandbox) return newDialog(this, t);
    if (p.pick) return pickerView(this, t);
    if (p.confirm) return this.confirm(t);
    if (p.details) return this.details(t);
    if (p.vm) return this.vmPane.render(t, cx);
    if (p.expiry) return expiryView(this, t);
    if (p.status) return this.statusBar(t);
    return this.panel(t);
  }
}
