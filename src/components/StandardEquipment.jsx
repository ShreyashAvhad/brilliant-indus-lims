import React from "react";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, Typography, Alert } from "@mui/material";
import { mappedMasters } from "../utils/mappedMasters";
import { isMasterExpired } from "../utils/masterDue";
import PrecisionManufacturingOutlinedIcon from "@mui/icons-material/PrecisionManufacturingOutlined";
import EmptyState from "./common/EmptyState";

export default function StandardEquipment({ masters: mastersProp, equipment, calDate }) {
  const masters = Array.isArray(mastersProp)
    ? mastersProp
    : mappedMasters(equipment);

  if (masters.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Typography gutterBottom sx={{ fontWeight: "bold" }}>
          STANDARD EQUIPMENT USED FOR CALIBRATION
        </Typography>
        <EmptyState
          dense
          icon={<PrecisionManufacturingOutlinedIcon />}
          title="No master equipment yet"
          description="Fetch the UUC on the Instrument step (or press “Search for Appropriate Master”) and the matching standard equipment will appear here."
        />
      </Paper>
    );
  }

  const expired = masters.filter((eq) => isMasterExpired(eq, calDate));

  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Typography gutterBottom sx={{ fontWeight: "bold" }}>
        STANDARD EQUIPMENT USED FOR CALIBRATION
      </Typography>
      {expired.length > 0 && (
        <Alert severity="error" sx={{ mb: 1 }}>
          {expired.map((eq) => eq.id_no || eq.name).join(", ")}{" "}
          {expired.length === 1 ? "is" : "are"} past {expired.length === 1 ? "its" : "their"} own
          calibration due date for the selected date of calibration. Pick a different date of calibration or
          update the master&apos;s calibration record before issuing.
        </Alert>
      )}
      <TableContainer className="bil-fade" sx={{ overflowX: "auto" }}>
        <Table size="small" sx={{ minWidth: 640 }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ width: 50 }}>SR.NO</TableCell>
              <TableCell>NAME</TableCell>
              <TableCell>ID.NO</TableCell>
              <TableCell>CAL. AGENCY</TableCell>
              <TableCell>RANGE</TableCell>
              <TableCell>CERT. NO.</TableCell>
              <TableCell>CAL. DATE</TableCell>
              <TableCell>DUE DATE</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {masters.map((eq, index) => (
              <TableRow key={eq.id || eq.id_no || index}>
                <TableCell>{eq.sr_no || index + 1}</TableCell>
                <TableCell>{eq.name}</TableCell>
                <TableCell>{eq.id_no}</TableCell>
                <TableCell style={{ whiteSpace: "pre-line" }}>{eq.cal_agency}</TableCell>
                <TableCell>{eq.range_text}</TableCell>
                <TableCell>{eq.cert_no}</TableCell>
                <TableCell>{eq.cal_date}</TableCell>
                <TableCell
                  sx={isMasterExpired(eq, calDate) ? { color: "error.main", fontWeight: 700 } : undefined}
                >
                  {eq.due_date}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Typography variant="body2" sx={{ mt: 1, fontStyle: "italic" }}>
        All the measurements performed are traceable to national/int.standards through NABL accredited calibration lab.
      </Typography>
    </Paper>
  );
}
