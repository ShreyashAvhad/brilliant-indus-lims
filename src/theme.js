import { createTheme } from "@mui/material/styles";

const theme = createTheme({
  palette: {
    primary: { main: "#1a237e" },
    secondary: { main: "#0d47a1" },
    background: { default: "#f5f5f5" },
  },
  typography: {
    fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
    fontSize: 13,
  },
  shape: { borderRadius: 6 },
  components: {
    // Motion: short, ease-out, purely decorative. Everything is disabled for
    // users who ask the OS to reduce motion.
    MuiCssBaseline: {
      styleOverrides: `
        @keyframes bil-fade-up {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: none; }
        }
        @keyframes bil-fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes bil-pop {
          0% { opacity: 0; transform: scale(0.96); }
          100% { opacity: 1; transform: none; }
        }
        @keyframes bil-pop-strong {
          0% { transform: scale(0.6); }
          60% { transform: scale(1.12); }
          100% { transform: none; }
        }
        @keyframes bil-count-in {
          from { opacity: 0; transform: translateY(-60%); }
          to { opacity: 1; transform: none; }
        }
        @keyframes bil-dialog-in {
          from { opacity: 0; transform: translateY(10px) scale(0.98); }
          to { opacity: 1; transform: none; }
        }
        @keyframes bil-shimmer-hint {
          0% { box-shadow: 0 0 0 0 rgba(46,125,50,0.35); }
          100% { box-shadow: 0 0 0 6px rgba(46,125,50,0); }
        }
        .bil-enter { animation: bil-fade-up 280ms cubic-bezier(0.2, 0.7, 0.2, 1) both; }
        /* Busy overlay spinner: transform-only so it keeps turning while the page is busy. */
        @keyframes bil-spin { to { transform: rotate(360deg); } }
        .bil-spinner {
          width: 44px; height: 44px; border-radius: 50%;
          border: 4px solid rgba(26, 35, 126, 0.18); border-top-color: #1a237e;
          animation: bil-spin 0.9s linear infinite; will-change: transform;
        }
        .bil-fade { animation: bil-fade-in 220ms ease-out both; }
        .bil-pop { animation: bil-pop 220ms cubic-bezier(0.2, 0.7, 0.2, 1) both; }
        .bil-count { display: inline-block; animation: bil-count-in 220ms cubic-bezier(0.2, 0.7, 0.2, 1) both; }
        .bil-hint { animation: bil-pop 220ms cubic-bezier(0.2, 0.7, 0.2, 1) both, bil-shimmer-hint 900ms ease-out 220ms 2; }
        /* Children ease in one after another; the delay is capped so long lists never wait. */
        .bil-stagger > * { animation: bil-fade-up 280ms cubic-bezier(0.2, 0.7, 0.2, 1) both; }
        .bil-stagger > *:nth-of-type(2) { animation-delay: 50ms; }
        .bil-stagger > *:nth-of-type(3) { animation-delay: 100ms; }
        .bil-stagger > *:nth-of-type(4) { animation-delay: 150ms; }
        .bil-stagger > *:nth-of-type(n+5) { animation-delay: 200ms; }
        kbd {
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.85em;
          padding: 0 5px;
          border: 1px solid #c5cae9;
          border-bottom-width: 2px;
          border-radius: 4px;
          background: #fff;
          white-space: nowrap;
        }
        /* Keyboard focus ring; mouse clicks don't show it. */
        :focus-visible { outline: 2px solid #3949ab; outline-offset: 2px; }
        .MuiButtonBase-root.Mui-focusVisible { outline: 2px solid #3949ab; outline-offset: 2px; }
        .MuiInputBase-input:focus-visible { outline: none; }
        .MuiAppBar-root .MuiButtonBase-root.Mui-focusVisible { outline-color: #fff; }
        @media (pointer: coarse) {
          .MuiButton-root, .MuiIconButton-root, .MuiToggleButton-root { min-height: 40px; }
          .MuiIconButton-root { min-width: 40px; }
          .MuiMenuItem-root { min-height: 44px; }
          .MuiChip-clickable, .MuiChip-deletable { min-height: 32px; }
          .MuiInputBase-root { min-height: 40px; }
          .MuiStepButton-root { min-height: 48px; }
        }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after {
            animation-duration: 0.01ms !important;
            animation-delay: 0ms !important;
            transition-duration: 0.01ms !important;
            scroll-behavior: auto !important;
          }
          /* keep the busy spinner turning (slowly) so people can tell it's working */
          .bil-spinner { animation-duration: 2.4s !important; }
        }
      `,
    },
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          fontWeight: 600,
          transition:
            "background-color 160ms ease, box-shadow 200ms ease, transform 120ms ease, border-color 160ms ease, color 160ms ease",
          "&:active:not(.Mui-disabled)": { transform: "scale(0.98)" },
        },
        contained: {
          "&:hover": { boxShadow: "0 6px 14px -6px rgba(26,35,126,0.55)", transform: "translateY(-1px)" },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          transition: "background-color 160ms ease, transform 120ms ease",
          "&:active": { transform: "scale(0.92)" },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { transition: "background-color 180ms ease, color 180ms ease, border-color 180ms ease, box-shadow 180ms ease" },
      },
    },
    MuiPaper: {
      styleOverrides: {
        outlined: {
          borderColor: "#dfe1ea",
          transition: "border-color 200ms ease, box-shadow 200ms ease",
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: { transition: "background-color 150ms ease, box-shadow 200ms ease" },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { animation: "bil-dialog-in 260ms cubic-bezier(0.2, 0.7, 0.2, 1) both" },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: { transition: "background-color 140ms ease, padding-left 160ms ease" },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { transition: "background-color 200ms ease, color 200ms ease" },
      },
    },
    MuiStepConnector: {
      styleOverrides: {
        line: {
          position: "relative",
          "&::after": {
            content: '""',
            position: "absolute",
            left: 0,
            right: 0,
            top: -1,
            height: 2,
            backgroundColor: "#1a237e",
            transformOrigin: "left center",
            transform: "scaleX(var(--bil-connector-fill, 0))",
            transition: "transform 320ms cubic-bezier(0.2, 0.7, 0.2, 1)",
          },
        },
      },
    },
    MuiStepIcon: {
      styleOverrides: {
        root: {
          transition: "color 200ms ease",
          "&.Mui-completed": { animation: "bil-pop-strong 320ms cubic-bezier(0.2, 0.7, 0.2, 1) both" },
        },
      },
    },
    MuiTextField: {
      defaultProps: { size: "small", variant: "outlined" },
    },
    MuiSelect: {
      defaultProps: { size: "small", variant: "outlined" },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { border: "1px solid #000", padding: "4px 8px", fontSize: 12 },
        head: { fontWeight: "bold", backgroundColor: "#e8eaf6" },
      },
    },
    MuiTableHead: {
      styleOverrides: {
        root: { "& .MuiTableCell-root": { fontWeight: "bold", backgroundColor: "#e8eaf6" } },
      },
    },
  },
});

export default theme;
