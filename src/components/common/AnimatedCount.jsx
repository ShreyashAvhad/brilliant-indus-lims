import React from "react";

/** Number that slides in whenever its value changes (re-keyed only on change). */
export default function AnimatedCount({ value }) {
  return (
    <span key={value} className="bil-count">
      {value}
    </span>
  );
}
