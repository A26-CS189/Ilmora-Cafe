import React, { useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, ImageUp, QrCode, TriangleAlert } from "lucide-react";
import { Dialog, DialogContent } from "../ui/dialog";
import { Button, Input } from "../ui/primitives";

export function QrScannerModal({ open, onOpenChange, onDetected, mode = "member" }) {
  const scannerRegionId = useId().replace(/:/g, "");
  const scannerRef = useRef(null);
  const fileInputRef = useRef(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const [cameraError, setCameraError] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [manualValue, setManualValue] = useState("");

  const stopAndClear = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
    } catch {
      // Abaikan jika kamera belum sempat aktif
    }
    try {
      instance.clear();
    } catch {
      // Abaikan jika node DOM sudah ditutup
    }
  };

  useEffect(() => {
    if (!open) {
      setCameraError("");
      setCameraActive(false);
      stopAndClear();
      return;
    }

    let cancelled = false;
    const startScanner = async () => {
      const targetEl = document.getElementById(scannerRegionId);
      if (!targetEl) return;

      try {
        const scanner = new Html5Qrcode(scannerRegionId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            if (cancelled) return;
            cancelled = true;
            await stopAndClear();
            onDetectedRef.current?.(decodedText);
            onOpenChange(false);
          },
          () => {}
        );
        if (!cancelled) setCameraActive(true);
      } catch {
        if (!cancelled) {
          setCameraError(
            "Kamera tidak tersedia atau izin ditolak. Gunakan fitur Upload Gambar QR atau input manual di bawah."
          );
        }
      }
    };

    const timer = setTimeout(startScanner, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopAndClear();
    };
  }, [open, scannerRegionId, onOpenChange]);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError("");

    try {
      await stopAndClear();
      const fileScanner = new Html5Qrcode(scannerRegionId);
      const decodedText = await fileScanner.scanFile(file, true);
      fileScanner.clear();
      onDetectedRef.current?.(decodedText);
      onOpenChange(false);
    } catch {
      setCameraError("QR Code tidak terbaca pada gambar tersebut. Pastikan gambar jelas atau gunakan input manual.");
    } finally {
      e.target.value = "";
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!manualValue.trim()) return;
    await stopAndClear();
    onDetectedRef.current?.(manualValue.trim());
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
          { label: "Andara (ILM-003)", value: "ILMORA-MEMBER:ILM-003" },
          { label: "Rizky (ILM-004)", value: "ILMORA-MEMBER:ILM-004" },
          { label: "Bagus (ILM-006)", value: "ILMORA-MEMBER:ILM-006" }
        ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={mode === "voucher" ? "Pindai QR Voucher" : "Pindai QR Member"}
        description="Arahkan kamera ke kode QR pelanggan, unggah gambar QR, atau masukkan kode manual."
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-primary/15 bg-canvas p-3 space-y-3">
            {/* Wrapper luar milik React; div #scannerRegionId di dalamnya eksklusif milik html5-qrcode */}
            <div className="relative w-full min-h-[210px] rounded-xl overflow-hidden bg-espresso/5 flex items-center justify-center">
              <div id={scannerRegionId} className="w-full" />
              {!cameraActive && !cameraError && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-mutedslate p-4 text-center">
                  <Camera className="w-6 h-6 text-primary" aria-hidden="true" />
                  <span>Menyiapkan kamera pemindai...</span>
                </div>
              )}
            </div>

            {/* Tombol Upload Gambar QR untuk demo 1 layar */}
            <div className="flex items-center justify-between gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="w-full"
              >
                <ImageUp className="w-4 h-4" aria-hidden="true" />
                Scan dari File Gambar QR (Screenshot)
              </Button>
            </div>

            {cameraError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900"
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
                placeholder={mode === "voucher" ? "Contoh: ILM-20-8X2K" : "Contoh: ILM-003"}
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
                  onClick={async () => {
                    await stopAndClear();
                    onDetectedRef.current?.(s.value);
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