import React, { useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, QrCode, TriangleAlert } from "lucide-react";
import { Dialog, DialogContent } from "../ui/dialog";
import { Button, Input } from "../ui/primitives";

export function QrScannerModal({ open, onOpenChange, onDetected, mode = "member" }) {
  const scannerRegionId = useId().replace(/:/g, "");
  const scannerRef = useRef(null);
  const [cameraError, setCameraError] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [manualValue, setManualValue] = useState("");

  useEffect(() => {
    if (!open) {
      setCameraError("");
      setCameraActive(false);
      return;
    }

    let cancelled = false;
    const startScanner = async () => {
      try {
        const scanner = new Html5Qrcode(scannerRegionId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (cancelled) return;
            onDetected(decodedText);
            onOpenChange(false);
          },
          () => {}
        );
        if (!cancelled) setCameraActive(true);
      } catch {
        if (!cancelled) {
          setCameraError(
            "Kamera tidak tersedia atau izin ditolak. Gunakan input kode manual atau tombol uji QR di bawah."
          );
        }
      }
    };

    const timer = setTimeout(startScanner, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (scannerRef.current) {
        scannerRef.current
          .stop()
          .then(() => scannerRef.current?.clear())
          .catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [open, scannerRegionId, onDetected, onOpenChange]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualValue.trim()) return;
    onDetected(manualValue.trim());
    setManualValue("");
    onOpenChange(false);
  };

  const quickSamples =
    mode === "voucher"
      ? [
          { label: "Voucher Aktif (ILM-20-8X2K)", value: "ILMORA-VOUCHER:ILM-20-8X2K" },
          { label: "Voucher Terpakai (ILM-PAST-11A0)", value: "ILMORA-VOUCHER:ILM-PAST-11A0" },
          { label: "Voucher Kedaluwarsa (ILM-EXP-00Z9)", value: "ILMORA-VOUCHER:ILM-EXP-00Z9" }
        ]
      : [
          { label: "Andara (ILM-001)", value: "ILMORA-MEMBER:ILM-001" },
          { label: "Rizky (ILM-002)", value: "ILMORA-MEMBER:ILM-002" },
          { label: "Dimas (ILM-006)", value: "ILMORA-MEMBER:ILM-006" }
        ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={mode === "voucher" ? "Pindai QR Voucher" : "Pindai QR Member"}
        description="Arahkan kamera ke kode QR pelanggan atau masukkan kode secara manual."
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-primary/15 bg-canvas p-3">
            <div
              id={scannerRegionId}
              className="w-full min-h-[210px] rounded-xl overflow-hidden bg-espresso/5 flex items-center justify-center"
            >
              {!cameraActive && !cameraError && (
                <div className="flex flex-col items-center gap-2 text-xs text-mutedslate p-4 text-center">
                  <Camera className="w-6 h-6 text-primary" aria-hidden="true" />
                  <span>Menyiapkan kamera pemindai...</span>
                </div>
              )}
            </div>
            {cameraError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900"
              >
                <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{cameraError}</span>
              </div>
            )}
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label htmlFor="manual-qr-input" className="block text-xs font-jakarta font-semibold text-espresso">
              Input Kode / Payload QR Manual
            </label>
            <div className="flex gap-2">
              <Input
                id="manual-qr-input"
                value={manualValue}
                onChange={(e) => setManualValue(e.target.value)}
                placeholder={mode === "voucher" ? "Contoh: ILM-20-8X2K" : "Contoh: ILM-001"}
              />
              <Button type="submit" size="md" className="shrink-0">
                Terapkan
              </Button>
            </div>
          </form>

          <div className="pt-2 border-t border-primary/10">
            <p className="text-[11px] font-jakarta font-semibold uppercase tracking-wide text-mutedslate mb-2">
              Simulasi Scan Cepat (Data Demo)
            </p>
            <div className="flex flex-wrap gap-2">
              {quickSamples.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => {
                    onDetected(s.value);
                    onOpenChange(false);
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-full bg-primary-soft hover:bg-primary/15 text-primary-dark px-3 py-1.5 text-xs font-jakarta font-semibold transition-colors"
                >
                  <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
