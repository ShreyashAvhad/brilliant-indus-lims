import dayjs from "dayjs";
import { makeEmptyRow } from "./emptyBulkRow";
import { inferElectroTemplate, persistElectroResultUsed, LOW_OHM_UNITS } from "./readings";

const [MICRO_OHM, MILLI_OHM, OHM, KILO_OHM, MEGA_OHM, GIGA_OHM] = LOW_OHM_UNITS;
const AC_CURRENT = "AC CURRENT(50 Hz)";
const AC_VOLTAGE = "AC VOLTAGE (50 Hz)";

export const QA_INJECT_CATEGORIES = [
  "Acceleration",
  "Electrotechnical",
  "Temperature",
  "Pressure",
  "Dimension 01",
  "Dimension 02",
  "Dimension 03",
];

const ACCELERATION_CASES = [
  { uuc_id: "A-01", description: "Centrifuge", range_min: "100", range_max: "4000", unit: "RPM", lc: "1", scope_min: 100, scope_max: 4000 },
  { uuc_id: "A-01", description: "Centrifuge", range_min: "0", range_max: "5000", unit: "RPM", lc: "1", scope_min: 100, scope_max: 4000 },
  { uuc_id: "A-01", description: "Centrifuge", range_min: "500", range_max: "2000", unit: "RPM", lc: "1", scope_min: 100, scope_max: 4000 },
  { uuc_id: "A-02", description: "Tachometer", range_min: "10", range_max: "100000", unit: "RPM", lc: "0.1", scope_min: 10, scope_max: 100000 },
  { uuc_id: "A-02", description: "Tachometer", range_min: "0", range_max: "150000", unit: "RPM", lc: "0.1", scope_min: 10, scope_max: 100000 },
  { uuc_id: "A-02", description: "Tachometer", range_min: "1000", range_max: "50000", unit: "RPM", lc: "0.1", scope_min: 10, scope_max: 100000 },
];

function customCase(uuc_id, description, points, scopeMax, rangeMax) {
  return {
    uuc_id,
    description,
    accuracy: "2.0",
    range_min: "0",
    range_max: String(rangeMax),
    unit: points[0]?.unit || "",
    lc: points[0]?.lc ?? "",
    scope_min: 0,
    scope_max: scopeMax,
    customPoints: points,
  };
}

const pt = (parameter, unit, value, lc) => ({ parameter, unit, value, lc });

const ELECTROTECHNICAL_CASES = [
  customCase("E-01", "Digital Multimeter", [
    pt("DC VOLTAGE", "mV", "1000", "0.01"),
    pt("DC VOLTAGE", "V", "1000", "0.1"),
    pt(AC_VOLTAGE, "mV", "1000", "0.01"),
    pt(AC_VOLTAGE, "V", "1000", "0.1"),
    pt("DC CURRENT", "mA", "1000", "0.01"),
    pt("DC CURRENT", "A", "10", "0.1"),
    pt(AC_CURRENT, "mA", "1000", "0.01"),
    pt(AC_CURRENT, "A", "10", "0.1"),
    pt("RESISTANCE", OHM, "1000", "0.01"),
    pt("RESISTANCE", KILO_OHM, "1000", "0.01"),
    pt("RESISTANCE", MEGA_OHM, "100", "0.01"),
  ], 1000, 1000),
  customCase("E-01", "Digital Multimeter", [
    pt("DC VOLTAGE", "V", "1500", "0.1"),
    pt(AC_VOLTAGE, "V", "1500", "0.1"),
    pt("DC CURRENT", "A", "20", "0.1"),
    pt(AC_CURRENT, "A", "20", "0.1"),
    pt("RESISTANCE", MEGA_OHM, "200", "0.01"),
  ], 1000, 1500),
  customCase("E-01", "Digital Multimeter", [
    pt("DC VOLTAGE", "V", "500", "0.1"),
    pt(AC_VOLTAGE, "V", "500", "0.1"),
    pt("DC CURRENT", "A", "5", "0.1"),
    pt(AC_CURRENT, "A", "5", "0.1"),
    pt("RESISTANCE", KILO_OHM, "500", "0.01"),
  ], 1000, 500),
  customCase("E-02", "Clampmeter", [
    pt("DC VOLTAGE", "mV", "1000", "0.01"),
    pt("DC VOLTAGE", "V", "1000", "0.1"),
    pt(AC_VOLTAGE, "mV", "1000", "0.01"),
    pt(AC_VOLTAGE, "V", "1000", "0.1"),
    pt("DC CURRENT", "mA", "1000", "0.01"),
    pt("DC CURRENT", "A", "10", "0.1"),
    pt("DC CURRENT", "A", "900", "1"),
    pt(AC_CURRENT, "mA", "1000", "0.01"),
    pt(AC_CURRENT, "A", "10", "0.1"),
    pt(AC_CURRENT, "A", "900", "1"),
    pt("RESISTANCE", OHM, "1000", "0.01"),
    pt("RESISTANCE", KILO_OHM, "1000", "0.01"),
    pt("RESISTANCE", MEGA_OHM, "100", "0.01"),
  ], 900, 900),
  customCase("E-02", "Clampmeter", [
    pt("DC VOLTAGE", "V", "1500", "0.1"),
    pt(AC_VOLTAGE, "V", "1500", "0.1"),
    pt("DC CURRENT", "A", "1000", "1"),
    pt(AC_CURRENT, "A", "1000", "1"),
    pt("RESISTANCE", MEGA_OHM, "200", "0.01"),
  ], 900, 1500),
  customCase("E-02", "Clampmeter", [
    pt("DC VOLTAGE", "V", "500", "0.1"),
    pt(AC_VOLTAGE, "V", "500", "0.1"),
    pt("DC CURRENT", "A", "450", "1"),
    pt(AC_CURRENT, "A", "450", "1"),
    pt("RESISTANCE", KILO_OHM, "500", "0.01"),
  ], 900, 500),
  customCase("E-03", "Voltmeter (AC)", [
    pt(AC_VOLTAGE, "mV", "1000", "0.01"),
    pt(AC_VOLTAGE, "V", "1000", "0.1"),
  ], 1000, 1000),
  customCase("E-03", "Voltmeter (AC)", [pt(AC_VOLTAGE, "V", "1500", "0.1")], 1000, 1500),
  customCase("E-03", "Voltmeter (AC)", [pt(AC_VOLTAGE, "V", "500", "0.01")], 1000, 500),
  customCase("E-04", "Voltmeter (DC)", [
    pt("DC VOLTAGE", "mV", "1000", "0.01"),
    pt("DC VOLTAGE", "V", "1000", "0.1"),
  ], 1000, 1000),
  customCase("E-04", "Voltmeter (DC)", [pt("DC VOLTAGE", "V", "1500", "0.1")], 1000, 1500),
  customCase("E-04", "Voltmeter (DC)", [pt("DC VOLTAGE", "V", "500", "0.01")], 1000, 500),
  customCase("E-05", "Ammeter (AC)", [
    pt(AC_CURRENT, "mA", "1000", "0.01"),
    pt(AC_CURRENT, "A", "900", "1"),
  ], 900, 900),
  customCase("E-05", "Ammeter (AC)", [pt(AC_CURRENT, "A", "1000", "1")], 900, 1000),
  customCase("E-05", "Ammeter (AC)", [pt(AC_CURRENT, "A", "450", "0.1")], 900, 450),
  customCase("E-06", "Ammeter (DC)", [
    pt("DC CURRENT", "mA", "1000", "0.01"),
    pt("DC CURRENT", "A", "900", "1"),
  ], 900, 900),
  customCase("E-06", "Ammeter (DC)", [pt("DC CURRENT", "A", "1000", "1")], 900, 1000),
  customCase("E-06", "Ammeter (DC)", [pt("DC CURRENT", "A", "450", "0.1")], 900, 450),
  customCase("E-07", "Mili Ohm Meter", [pt("DC Resistance (4 Wire)", OHM, "1000", "")], 1000, 1000),
  customCase("E-07", "Mili Ohm Meter", [pt("DC Resistance (4 Wire)", OHM, "2000", "")], 1000, 2000),
  customCase("E-07", "Mili Ohm Meter", [pt("DC Resistance (4 Wire)", MILLI_OHM, "1000", "")], 1000, 1000),
  customCase("E-08", "Micro Ohm Meter", [pt("DC Resistance (4 Wire)", OHM, "1000", "")], 1000, 1000),
  customCase("E-08", "Micro Ohm Meter", [pt("DC Resistance (4 Wire)", OHM, "2000", "")], 1000, 2000),
  customCase("E-08", "Micro Ohm Meter", [pt("DC Resistance (4 Wire)", MICRO_OHM, "1000", "")], 1000, 1000),
  { uuc_id: "E-09", description: "Earth Resistance", range_min: "1", range_max: "1000", unit: GIGA_OHM, lc: "0.01", accuracy: "2.0", scope_min: 1, scope_max: 1000 },
  { uuc_id: "E-09", description: "Earth Resistance", range_min: "0", range_max: "1500", unit: GIGA_OHM, lc: "0.01", accuracy: "2.0", scope_min: 1, scope_max: 1000 },
  { uuc_id: "E-09", description: "Earth Resistance", range_min: "100", range_max: "500", unit: MEGA_OHM, lc: "0.01", accuracy: "2.0", scope_min: 1, scope_max: 1000 },
  { uuc_id: "E-10", description: "Insulation Tester", range_min: "1", range_max: "1000", unit: GIGA_OHM, lc: "0.01", accuracy: "2.0", scope_min: 1, scope_max: 1000 },
  { uuc_id: "E-10", description: "Insulation Tester", range_min: "0", range_max: "1500", unit: GIGA_OHM, lc: "0.01", accuracy: "2.0", scope_min: 1, scope_max: 1000 },
  { uuc_id: "E-10", description: "Insulation Tester", range_min: "100", range_max: "500", unit: MEGA_OHM, lc: "0.01", accuracy: "2.0", scope_min: 1, scope_max: 1000 },
  { uuc_id: "E-11", description: "Digital Insulation Tester", range_min: "1", range_max: "1000", unit: GIGA_OHM, lc: "0.01", accuracy: "2.0", scope_min: 1, scope_max: 1000 },
  { uuc_id: "E-11", description: "Digital Insulation Tester", range_min: "0", range_max: "1500", unit: GIGA_OHM, lc: "0.01", accuracy: "2.0", scope_min: 1, scope_max: 1000 },
  { uuc_id: "E-11", description: "Digital Insulation Tester", range_min: "100", range_max: "500", unit: MEGA_OHM, lc: "0.01", accuracy: "2.0", scope_min: 1, scope_max: 1000 },
  { uuc_id: "E-12", description: "Digital Timer", range_min: "3", range_max: "3600", unit: "sec", lc: "0.01", accuracy: "2.0" },
  { uuc_id: "E-12", description: "Digital Timer", range_min: "0", range_max: "5000", unit: "sec", lc: "0.01", accuracy: "2.0" },
  { uuc_id: "E-12", description: "Digital Timer", range_min: "10", range_max: "600", unit: "sec", lc: "0.01", accuracy: "2.0" },
  { uuc_id: "E-13", description: "Digital Stopwatch", range_min: "3", range_max: "3600", unit: "sec", lc: "0.01", accuracy: "2.0" },
  { uuc_id: "E-13", description: "Digital Stopwatch", range_min: "0", range_max: "6000", unit: "sec", lc: "0.01", accuracy: "2.0" },
  { uuc_id: "E-13", description: "Digital Stopwatch", range_min: "5", range_max: "300", unit: "sec", lc: "0.01", accuracy: "2.0" },
];

function tempCase(uuc_id, description, range_min, range_max, lc, accuracy, scope_min, scope_max) {
  return {
    uuc_id,
    description,
    range_min,
    range_max,
    unit: "°C",
    lc,
    accuracy,
    scope_min,
    scope_max,
  };
}

const TEMPERATURE_CASES = [
  tempCase("T-01", "Digital Thermohygrometer", "10", "50", "0.1", "2.0", 10, 50),
  tempCase("T-01", "Digital Thermohygrometer", "-10", "80", "0.1", "2.0", 10, 50),
  tempCase("T-01", "Digital Thermohygrometer", "20", "40", "0.1", "2.0", 10, 50),
  tempCase("T-02", "Digital Thermometer", "-50", "300", "0.1", "1.0", -50, 300),
  tempCase("T-02", "Digital Thermometer", "-100", "400", "0.1", "1.0", -50, 300),
  tempCase("T-02", "Digital Thermometer", "0", "100", "0.1", "1.0", -50, 300),
  tempCase("T-03", "Dial Thermometer", "0", "150", "1", "2.0", 0, 150),
  tempCase("T-03", "Dial Thermometer", "-20", "200", "1", "2.0", 0, 150),
  tempCase("T-03", "Dial Thermometer", "50", "100", "1", "2.0", 0, 150),
  tempCase("T-04", "Temperature Gauge", "0", "200", "1", "2.0", 0, 200),
  tempCase("T-04", "Temperature Gauge", "-50", "300", "1", "2.0", 0, 200),
  tempCase("T-04", "Temperature Gauge", "50", "150", "1", "2.0", 0, 200),
  tempCase("T-05", "Liquid In Glass", "-10", "250", "1", "1.0", -10, 250),
  tempCase("T-05", "Liquid In Glass", "-50", "300", "1", "1.0", -10, 250),
  tempCase("T-05", "Liquid In Glass", "0", "100", "1", "1.0", -10, 250),
  tempCase("T-06", "Non-Contact Infrared Thermometer", "50", "1000", "0.1", "2.0", 50, 1000),
  tempCase("T-06", "Non-Contact Infrared Thermometer", "0", "1200", "0.1", "2.0", 50, 1000),
  tempCase("T-06", "Non-Contact Infrared Thermometer", "100", "500", "0.1", "2.0", 50, 1000),
  tempCase("T-07", "RTD with Indicator / Controller", "-80", "300", "0.1", "1.0", -80, 300),
  tempCase("T-07", "RTD with Indicator / Controller", "-100", "400", "0.1", "1.0", -80, 300),
  tempCase("T-07", "RTD with Indicator / Controller", "0", "100", "0.1", "1.0", -80, 300),
  tempCase("T-08", "RTD without Indicator / Controller", "-80", "300", "0.1", "1.0", -80, 300),
  tempCase("T-08", "RTD without Indicator / Controller", "-100", "400", "0.1", "1.0", -80, 300),
  tempCase("T-08", "RTD without Indicator / Controller", "0", "100", "0.1", "1.0", -80, 300),
  tempCase("T-09", "Thermocouple with Indicator / Controller", "0", "1200", "1", "2.0", 0, 1200),
  tempCase("T-09", "Thermocouple with Indicator / Controller", "-50", "1300", "1", "2.0", 0, 1200),
  tempCase("T-09", "Thermocouple with Indicator / Controller", "100", "500", "1", "2.0", 0, 1200),
  tempCase("T-10", "Thermocouple without Indicator / Controller", "0", "1200", "1", "2.0", 0, 1200),
  tempCase("T-10", "Thermocouple without Indicator / Controller", "-50", "1300", "1", "2.0", 0, 1200),
  tempCase("T-10", "Thermocouple without Indicator / Controller", "100", "500", "1", "2.0", 0, 1200),
  tempCase("T-11", "Temperature Transmitter with Indicator", "-50", "600", "0.1", "1.0", -50, 600),
  tempCase("T-11", "Temperature Transmitter with Indicator", "-100", "800", "0.1", "1.0", -50, 600),
  tempCase("T-11", "Temperature Transmitter with Indicator", "0", "200", "0.1", "1.0", -50, 600),
];

function pressureCase(uuc_id, description, range_min, range_max, lc) {
  return {
    uuc_id,
    description,
    range_min,
    range_max,
    unit: "bar",
    lc,
    accuracy: "2.0",
  };
}

const PRESSURE_CASES = [
  pressureCase("P-01", "Digital Pressure Gauge", "0", "30", "0.001"),
  pressureCase("P-02", "Dial Pressure Gauge", "0", "300", "0.01"),
  pressureCase("P-03", "Pressure Transmitter", "0", "550", "0.1"),
  pressureCase("P-04", "Pressure Switch", "0", "1000", "1"),
  pressureCase("P-05", "Pressure Indicator", "200", "480", "0.01"),
  pressureCase("P-06", "Digital Pressure Gauge", "-1", "40", "0.01"),
  pressureCase("P-06", "Digital Pressure Gauge", "0", "40", "0.1"),
  pressureCase("P-07", "Dial Pressure Gauge", "-1", "0", "0.001"),
  pressureCase("P-07", "Dial Pressure Gauge", "0", "40", "0.1"),
  pressureCase("P-08", "Pressure Transmitter", "0", "40", "0.01"),
  pressureCase("P-09", "Pressure Switch", "0", "40", "0.01"),
  pressureCase("P-10", "Pressure Indicator", "0", "40", "0.01"),
];

function dimensionCase(uuc_id, description, range_min, range_max, unit, lc, scope_min, scope_max) {
  const row = {
    uuc_id,
    description,
    range_min,
    range_max,
    unit,
    lc,
    accuracy: "2.0",
  };
  if (scope_min != null && scope_max != null) {
    row.scope_min = scope_min;
    row.scope_max = scope_max;
  }
  return row;
}

const UM = "\u00B5m";
const DIMENSION_01_CASES = [
  dimensionCase("D-03", "Digital Vernier Caliper", "0", "600", "mm", "0.01", 0, 600),
  dimensionCase("D-03", "Digital Vernier Caliper", "-10", "700", "mm", "0.01", 0, 600),
  dimensionCase("D-03", "Digital Vernier Caliper", "10", "300", "mm", "0.01", 0, 600),
  dimensionCase("D-04", "Vernier Caliper", "0", "600", "mm", "0.02", 0, 600),
  dimensionCase("D-04", "Vernier Caliper", "-10", "700", "mm", "0.02", 0, 600),
  dimensionCase("D-04", "Vernier Caliper", "20", "150", "mm", "0.02", 0, 600),
  dimensionCase("D-05", "Digital Coating Thickness", "10", "1500", UM, "0.1", 0.01, 1.5),
  dimensionCase("D-05", "Digital Coating Thickness", "0", "2000", UM, "0.1", 0.01, 1.5),
  dimensionCase("D-05", "Digital Coating Thickness", "50", "500", UM, "0.1", 0.01, 1.5),
  dimensionCase("D-06", "Analog Coating Thickness", "10", "1500", UM, "1", 0.01, 1.5),
  dimensionCase("D-06", "Analog Coating Thickness", "0", "2000", UM, "1", 0.01, 1.5),
  dimensionCase("D-06", "Analog Coating Thickness", "100", "1000", UM, "1", 0.01, 1.5),
  dimensionCase("D-07", "Combination Set", "0", "90", "degree", "1", 0, 90),
  dimensionCase("D-07", "Combination Set", "-10", "120", "degree", "1", 0, 90),
  dimensionCase("D-07", "Combination Set", "10", "45", "degree", "1", 0, 90),
  dimensionCase("D-08", "Degree Protractor", "0", "90", "degree", "1", 0, 90),
  dimensionCase("D-08", "Degree Protractor", "-5", "180", "degree", "1", 0, 90),
  dimensionCase("D-08", "Degree Protractor", "0", "60", "degree", "1", 0, 90),
  dimensionCase("D-09", "Cube Mould", "0", "150", "mm", "0.01", 0, 150),
  dimensionCase("D-09", "Cube Mould", "-10", "200", "mm", "0.01", 0, 150),
  dimensionCase("D-09", "Cube Mould", "10", "100", "mm", "0.01", 0, 150),
  dimensionCase("D-10", "Beam Mould", "0", "150", "mm", "0.01", 0, 150),
  dimensionCase("D-10", "Beam Mould", "-10", "250", "mm", "0.01", 0, 150),
  dimensionCase("D-10", "Beam Mould", "50", "100", "mm", "0.01", 0, 150),
];

const DIMENSION_02_CASES = [
  dimensionCase("D-12", "Depth Micrometer", "0", "150", "mm", "0.01", 0, 150),
  dimensionCase("D-12", "Depth Micrometer", "-10", "200", "mm", "0.01", 0, 150),
  dimensionCase("D-12", "Depth Micrometer", "25", "75", "mm", "0.01", 0, 150),
  dimensionCase("D-17", "Elongation Gauge", "0", "100", "mm", "0.01", 0, 100),
  dimensionCase("D-17", "Elongation Gauge", "-10", "150", "mm", "0.01", 0, 100),
  dimensionCase("D-17", "Elongation Gauge", "10", "50", "mm", "0.01", 0, 100),
  dimensionCase("D-18", "External Micrometer", "0", "25", "mm", "0.01", 0, 25),
  dimensionCase("D-18", "External Micrometer", "-5", "50", "mm", "0.01", 0, 25),
  dimensionCase("D-18", "External Micrometer", "5", "15", "mm", "0.01", 0, 25),
  { ...dimensionCase("D-19", "Feeler Gauge", "0.01", "2", "mm", "0.01", 0.01, 2), feeler_points: ["0.01", "2"] },
  { ...dimensionCase("D-19", "Feeler Gauge", "-0.1", "5", "mm", "0.01", 0.01, 2), feeler_points: ["-0.1", "5"] },
  { ...dimensionCase("D-19", "Feeler Gauge", "0.1", "1", "mm", "0.01", 0.01, 2), feeler_points: ["0.1", "1"] },
  dimensionCase("D-20", "Fillet Welding Gauge", "0", "60", "degree", "1", 0, 60),
  dimensionCase("D-20", "Fillet Welding Gauge", "-10", "90", "degree", "1", 0, 60),
  dimensionCase("D-20", "Fillet Welding Gauge", "10", "45", "degree", "1", 0, 60),
  dimensionCase("D-21", "Flakiness Gauge", "25", "100", "mm", "0.01", 25, 100),
  dimensionCase("D-21", "Flakiness Gauge", "0", "150", "mm", "0.01", 25, 100),
  dimensionCase("D-21", "Flakiness Gauge", "30", "80", "mm", "0.01", 25, 100),
  dimensionCase("D-22", "Internal Micrometer", "0", "25", "mm", "0.01", 0, 25),
  dimensionCase("D-22", "Internal Micrometer", "-5", "50", "mm", "0.01", 0, 25),
  dimensionCase("D-22", "Internal Micrometer", "5", "15", "mm", "0.01", 0, 25),
  dimensionCase("D-23", "Measuring Tape", "0", "5000", "mm", "1"),
  dimensionCase("D-23", "Measuring Tape", "-10", "10000", "mm", "1"),
  dimensionCase("D-23", "Measuring Tape", "100", "3000", "mm", "1"),
  dimensionCase("D-24", "Pie Tape", "0", "5000", "mm", "0.01"),
  dimensionCase("D-24", "Pie Tape", "-10", "10000", "mm", "0.01"),
  dimensionCase("D-24", "Pie Tape", "100", "3000", "mm", "0.01"),
];

function radiusCase(values) {
  const nums = values.map(Number);
  return {
    uuc_id: "D-31",
    description: "Radius Gauge",
    range_min: String(Math.min(...nums)),
    range_max: String(Math.max(...nums)),
    unit: "mm",
    lc: "0.01",
    accuracy: "2.0",
    scope_min: 0.6,
    scope_max: 25,
    customPoints: values.map((value) => ({ value, unit: "mm" })),
    radius_points: values,
  };
}

function sieveCase(points) {
  return {
    uuc_id: "D-37",
    description: "Test Sieve",
    range_max: points[0].value,
    unit: points[0].unit,
    lc: "0.01",
    accuracy: "2.0",
    customPoints: points,
  };
}

const DIMENSION_03_CASES = [
  dimensionCase("D-25", "Metric Steel Scale", "0", "1000", "mm", "1", 0, 1000),
  dimensionCase("D-25", "Metric Steel Scale", "-10", "1500", "mm", "1", 0, 1000),
  dimensionCase("D-25", "Metric Steel Scale", "50", "500", "mm", "1", 0, 1000),
  dimensionCase("D-27", "Pistol Caliper", "0", "50", "mm", "0.01", 0, 50),
  dimensionCase("D-27", "Pistol Caliper", "-5", "100", "mm", "0.01", 0, 50),
  dimensionCase("D-27", "Pistol Caliper", "10", "25", "mm", "0.01", 0, 50),
  radiusCase(["1.0", "5.0", "25.0"]),
  radiusCase(["0.1", "50.0"]),
  radiusCase(["10.0", "15.0"]),
  dimensionCase("D-32", "Slump Cone Scale", "0", "300", "mm", "1", 0, 300),
  dimensionCase("D-32", "Slump Cone Scale", "-10", "400", "mm", "1", 0, 300),
  dimensionCase("D-32", "Slump Cone Scale", "50", "150", "mm", "1", 0, 300),
  dimensionCase("D-33", "Soil Cone Scale", "0", "300", "mm", "1", 0, 300),
  dimensionCase("D-33", "Soil Cone Scale", "-10", "400", "mm", "1", 0, 300),
  dimensionCase("D-33", "Soil Cone Scale", "50", "150", "mm", "1", 0, 300),
  dimensionCase("D-34", "Vicat Scale", "0", "300", "mm", "1", 0, 300),
  dimensionCase("D-34", "Vicat Scale", "-10", "400", "mm", "1", 0, 300),
  dimensionCase("D-34", "Vicat Scale", "50", "150", "mm", "1", 0, 300),
  sieveCase([
    { value: "45", unit: UM },
    { value: "90", unit: UM },
    { value: "4.75", unit: "mm" },
    { value: "100", unit: "mm" },
  ]),
  sieveCase([
    { value: "10", unit: UM },
    { value: "200", unit: "mm" },
  ]),
  sieveCase([
    { value: "600", unit: UM },
    { value: "2.0", unit: "mm" },
  ]),
  dimensionCase("D-40", "Ultrasonic Thickness Gauge", "0.1", "200", "mm", "0.01", 0.1, 200),
  dimensionCase("D-40", "Ultrasonic Thickness Gauge", "0.05", "300", "mm", "0.01", 0.1, 200),
  dimensionCase("D-40", "Ultrasonic Thickness Gauge", "10", "100", "mm", "0.01", 0.1, 200),
  dimensionCase("D-41", "Vernier Depth Gauge", "0", "600", "mm", "0.01", 0, 600),
  dimensionCase("D-41", "Vernier Depth Gauge", "-10", "700", "mm", "0.01", 0, 600),
  dimensionCase("D-41", "Vernier Depth Gauge", "50", "300", "mm", "0.01", 0, 600),
  dimensionCase("D-42", "Vernier Height Gauge", "0", "600", "mm", "0.01", 0, 600),
  dimensionCase("D-42", "Vernier Height Gauge", "-10", "700", "mm", "0.01", 0, 600),
  dimensionCase("D-42", "Vernier Height Gauge", "50", "300", "mm", "0.01", 0, 600),
];

const CASES_BY_CATEGORY = {
  Acceleration: ACCELERATION_CASES,
  Electrotechnical: ELECTROTECHNICAL_CASES,
  Temperature: TEMPERATURE_CASES,
  Pressure: PRESSURE_CASES,
  "Dimension 01": DIMENSION_01_CASES,
  "Dimension 02": DIMENSION_02_CASES,
  "Dimension 03": DIMENSION_03_CASES,
};

function qaRow(spec, index) {
  const bareId = String(spec.uuc_id || "").replace(/^U-/i, "").replace(/-/g, "");
  const id = `U-${bareId}`;
  const calDate = dayjs();
  const customPoints = (spec.customPoints || []).map((point) => ({
    parameter: point.parameter,
    unit: point.unit,
    value: Number(point.value),
    valueText: String(point.value),
    lc: point.lc == null ? "" : String(point.lc),
  }));
  const row = {
    ...makeEmptyRow(index),
    instrumentId: id,
    uuc_id: id,
    descriptionOfUUC: spec.description,
    lastResolvedDescription: spec.description,
    make: "TestMake",
    rangeMin: spec.range_min ?? "",
    rangeMax: spec.range_max ?? "",
    unit: spec.unit || "",
    leastCount: spec.lc ?? "",
    ...(spec.customPoints
      ? {}
      : spec.unit === MEGA_OHM || spec.unit === GIGA_OHM
        ? { r14_min_unit: spec.unit, r14_max_unit: spec.unit }
        : {}),
    accuracy: spec.accuracy || "2.0",
    pointCount: 5,
    idNo: `TEST-${String(spec.uuc_id || "").replace(/^U-/i, "")}-${index + 1}`,
    calDate,
    dueDate: calDate.add(1, "year"),
    customPoints,
    ...(Array.isArray(spec.feeler_points) ? { feeler_points: spec.feeler_points } : {}),
    ...(Array.isArray(spec.radius_points) ? { radius_points: spec.radius_points } : {}),
    authorized_range_min: spec.scope_min ?? null,
    authorized_range_max: spec.scope_max ?? null,
    is_test_row: false,
  };
  const template = inferElectroTemplate(row);
  return {
    ...row,
    template,
    result_used: persistElectroResultUsed(template, template) || template,
  };
}

export function buildQaInjectRows(category) {
  const cases = CASES_BY_CATEGORY[category];
  if (!cases) return null;
  return cases.map(qaRow);
}
