// master_fullnfinal is the single master list (GET /api/masters and matching read it).
// Its columns differ from the API's field names, and it has no range_min/range_max/
// expanded_uncertainty columns — capacity is parsed from `range` by masterCapacity().
// Every existing row fills each column, using "-" for unknown values.
const MASTER_FULLNFINAL_COLUMNS = [
  "id",
  "sr_no",
  "equipment_name",
  "owned_status",
  "model_no",
  "type",
  "year",
  "serial_no",
  "id_no",
  "range",
  "accuracy",
  "cal_date",
  "due_date",
  "cal_agency",
];

function text(value, fallback = "-") {
  const s = value == null ? "" : String(value).trim();
  return s || fallback;
}

function toMasterFullnfinalRow(body, { id, srNo }) {
  return {
    id,
    sr_no: srNo,
    equipment_name: text(body.name),
    owned_status: text(body.owned_status, "Owned"),
    model_no: text(body.cert_no),
    type: text(body.type),
    year: text(body.year),
    serial_no: text(body.serial_no),
    id_no: text(body.id_no),
    range: text(body.range_text),
    accuracy: text(body.accuracy),
    cal_date: text(body.cal_date),
    due_date: text(body.due_date),
    cal_agency: text(body.cal_agency),
  };
}

module.exports = { MASTER_FULLNFINAL_COLUMNS, toMasterFullnfinalRow };
