const todayIso = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function batchFileBase({ companyName, companyId, date } = {}) {
  const name = String(companyName ?? "").replace(/[^A-Za-z0-9]/g, "") || "Certificates";
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(date ?? "").trim())
    ? String(date).trim()
    : todayIso();
  const id = String(companyId ?? "").replace(/[^A-Za-z0-9-]/g, "");
  return [name, day, id].filter(Boolean).join("_");
}

const slug = (value) =>
  String(value ?? "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export function certificateFileName({ certificateNo, uucId } = {}, usedNames = new Set()) {
  const base = [slug(certificateNo), slug(uucId)].filter(Boolean).join("_") || "certificate";
  let name = `${base}.pdf`;
  let n = 2;
  while (usedNames.has(name)) {
    name = `${base}-${n}.pdf`;
    n += 1;
  }
  usedNames.add(name);
  return name;
}
