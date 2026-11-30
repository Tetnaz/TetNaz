"use client";

export default function PrintBar() {
  return (
    <div className="print-bar no-print">
      <button type="button" className="btn btn-outline btn-sm" onClick={() => history.length > 1 ? history.back() : window.close()}>
        ← Back
      </button>
      <span>Use “Save as PDF” in the print dialog to get a PDF to email or WhatsApp.</span>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
        Print / Save as PDF
      </button>
    </div>
  );
}
