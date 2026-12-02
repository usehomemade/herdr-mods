// The warning window for a sandbox about to end: "Keep 1 more hour" or "Let it end".
// Opened by expiry.js as an overlay of this mod with props { expiry: { key } }.

import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay } from "herdr";
import { list } from "./store.js";
import { findRow } from "./rows.js";
import { enqueue } from "./actions.js";
import { minutesLeft, KEEP_MIN } from "./expiry.js";

const words = (m) => (m <= 1 ? "less than a minute" : `${m} minutes`);

/** @param view the Homemade view (for track_focus and the keys) @param t the theme */
export function expiryView(view, t) {
  const row = findRow(list(), props().expiry.key);
  const close = () => closeOverlay(props().overlay);
  // Gone or already extended past the warning: nothing to ask any more.
  if (!row) return div().p(16).text_size(12.5).text_color(t.muted).child("That sandbox has ended.");
  const left = minutesLeft(row.expiresAt, Date.now());
  const button = (id, label, primary, onClick) => div().id(id).h(30).px(12).flex().items_center().rounded(7).cursor_pointer()
    .text_size(12.5).font_semibold().bg(primary ? t.solid : t.raised).text_color(primary ? t.solid_foreground : t.foreground)
    .hover((s) => s.bg(primary ? t.accent : t.hover))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click((_e, cx) => { cx.stop_propagation(); onClick(); }).child(label);
  return v_flex().id("hm-expiry").track_focus(view.handle).size_full().p(16).gap(4).bg(t.popover).rounded(10)
    .on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
    .child(h_flex().items_center().gap(8)
      .child(div().size(8).rounded(4).flex_none().bg(t.working))
      .child(div().flex_1().min_w(0).truncate().text_size(13).font_semibold().text_color(t.foreground).child(`${row.name} ends in ${words(left)}`)))
    .child(div().pl(16).text_size(12).text_color(t.muted).child("Anything in it is deleted when the time is up."))
    .child(div().flex_1())
    .child(h_flex().justify_end().gap(8)
      .child(button("hm-ex-end", "Let it end", false, close))
      .child(button("hm-ex-keep", "Keep 1 more hour", true, () => { enqueue("extend", row.key, { minutes: KEEP_MIN }); close(); })));
}
