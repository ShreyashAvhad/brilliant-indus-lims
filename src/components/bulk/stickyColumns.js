// The first two columns (Sr. No, Description/UUC ID) stay pinned while the
// wide bulk table scrolls sideways. Widths are fixed so the left offsets line up.
export const STICKY_SR_WIDTH = 52;
export const STICKY_DESC_WIDTH = 210;
export function stickyCellSx(column, background = "#fff") {
  const base = {
    position: "sticky",
    zIndex: 1,
    bgcolor: background,
    backgroundClip: "padding-box",
  };
  if (column === "sr") {
    return { ...base, left: 0, width: STICKY_SR_WIDTH, minWidth: STICKY_SR_WIDTH, maxWidth: STICKY_SR_WIDTH };
  }
  return {
    ...base,
    left: STICKY_SR_WIDTH,
    width: STICKY_DESC_WIDTH,
    minWidth: STICKY_DESC_WIDTH,
    maxWidth: STICKY_DESC_WIDTH,
    boxShadow: "inset -1px 0 0 rgba(0,0,0,0.12), 6px 0 8px -6px rgba(0,0,0,0.18)",
  };
}
