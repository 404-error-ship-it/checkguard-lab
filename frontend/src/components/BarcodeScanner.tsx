import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  ScanBarcode,
  X,
} from "lucide-react";
import {
  BrowserCodeReader,
  BrowserMultiFormatReader,
  IScannerControls,
} from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface ScannedBarcodePayload {
  rawText: string;
  digits: string;
  format: string;
  suggestedAlgorithm: "luhn" | "ean13";
}

interface BarcodeScannerProps {
  onScan: (payload: ScannedBarcodePayload) => void;
  onClose: () => void;
}

const SUPPORTED_FORMATS = [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.ITF,
  BarcodeFormat.QR_CODE,
];

function createReader(): BrowserMultiFormatReader {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, SUPPORTED_FORMATS);
  hints.set(DecodeHintType.TRY_HARDER, true);
  return new BrowserMultiFormatReader(hints);
}

function normalizeScanResult(rawText: string, formatEnum: BarcodeFormat): ScannedBarcodePayload {
  const formatName = BarcodeFormat[formatEnum] || "BARCODE";
  const cleaned = rawText.replace(/[\s-]+/g, "");
  const digitsOnly = cleaned.replace(/\D/g, "");
  const effectiveDigits = digitsOnly || cleaned;

  const isEan13 =
    formatEnum === BarcodeFormat.EAN_13 ||
    (effectiveDigits.length === 13 &&
      (formatEnum === BarcodeFormat.CODE_128 || formatEnum === BarcodeFormat.QR_CODE));

  return {
    rawText,
    digits: effectiveDigits,
    format: formatName,
    suggestedAlgorithm: isEan13 ? "ean13" : "luhn",
  };
}

export const BarcodeScanner: React.FC<BarcodeScannerProps> = ({ onScan, onClose }) => {
  const [sourceTab, setSourceTab] = useState<"camera" | "image">("camera");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastScan, setLastScan] = useState<ScannedBarcodePayload | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const lastHandledRef = useRef<string>("");

  const stopCamera = useCallback(() => {
    try {
      controlsRef.current?.stop();
    } catch {
      // ignore teardown errors
    }
    controlsRef.current = null;
    setScanning(false);
  }, []);

  const handleDecoded = useCallback(
    (rawText: string, format: BarcodeFormat) => {
      const normalized = normalizeScanResult(rawText, format);
      const dedupeKey = `${normalized.format}:${normalized.digits}`;
      if (dedupeKey === lastHandledRef.current) return;
      lastHandledRef.current = dedupeKey;
      setLastScan(normalized);
      setError(null);
      onScan(normalized);
      setTimeout(() => {
        lastHandledRef.current = "";
      }, 1500);
    },
    [onScan]
  );

  const startCamera = useCallback(
    async (deviceIdOverride?: string) => {
      stopCamera();
      setError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError(
          "Camera streaming requires HTTPS or localhost in a supported browser. You can still upload or paste a barcode image."
        );
        return;
      }

      try {
        setScanning(true);
        const reader = createReader();

        let targetId = deviceIdOverride || selectedDeviceId;
        if (devices.length === 0) {
          const found = await BrowserCodeReader.listVideoInputDevices();
          setDevices(found);
          if (!targetId && found.length > 0) {
            const backCam = found.find((d) => /back|rear|environment/i.test(d.label));
            targetId = (backCam || found[0]).deviceId;
            setSelectedDeviceId(targetId);
          }
        }

        if (!videoRef.current) return;

        const controls = await reader.decodeFromVideoDevice(
          targetId || undefined,
          videoRef.current,
          (result, err) => {
            if (result) {
              handleDecoded(result.getText(), result.getBarcodeFormat());
              return;
            }
            if (err && err.name !== "NotFoundException" && err.name !== "NotFoundException2") {
              // Ignore routine frame decode misses; surface hardware failures only
              if (/Permission|NotAllowed|NotFoundError|NotReadable/i.test(err.name)) {
                setError(err.message);
              }
            }
          }
        );
        controlsRef.current = controls;
      } catch (err) {
        setScanning(false);
        const message =
          err instanceof Error
            ? err.message
            : "Unable to access camera. Check browser camera permissions or switch to Image Upload.";
        setError(message);
      }
    },
    [devices.length, handleDecoded, selectedDeviceId, stopCamera]
  );

  useEffect(() => {
    if (sourceTab === "camera") {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceTab]);

  const decodeImageFile = useCallback(
    async (file: File) => {
      setError(null);
      const url = URL.createObjectURL(file);
      try {
        const reader = createReader();
        const result = await reader.decodeFromImageUrl(url);
        handleDecoded(result.getText(), result.getBarcodeFormat());
      } catch {
        setError(
          "No readable barcode found in this image. Ensure crisp focus and horizontal contrast across the bars."
        );
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    [handleDecoded]
  );

  useEffect(() => {
    if (sourceTab !== "image") return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) decodeImageFile(blob);
          break;
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [decodeImageFile, sourceTab]);

  return (
    <div
      role="region"
      aria-label="Barcode scanner"
      className="rounded-xl border border-[#2A3548] bg-[#0D111A] p-4 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1D2534] pb-3">
        <div className="flex items-center gap-2">
          <ScanBarcode className="h-4 w-4 text-[#60A5FA]" />
          <span className="text-xs font-semibold text-[#F1F5F9]">
            Barcode &amp; Identifier Scanner
          </span>
          <Badge variant="outline">EAN-13 · UPC · Code-128 · QR</Badge>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-[#222B3B] bg-[#090C11] p-0.5">
            <button
              type="button"
              onClick={() => setSourceTab("camera")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                sourceTab === "camera"
                  ? "bg-[#1C2538] text-[#F1F5F9]"
                  : "text-[#8B98AC] hover:text-[#CBD5E1]"
              )}
            >
              <Camera className="h-3 w-3" />
              Camera
            </button>
            <button
              type="button"
              onClick={() => setSourceTab("image")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                sourceTab === "image"
                  ? "bg-[#1C2538] text-[#F1F5F9]"
                  : "text-[#8B98AC] hover:text-[#CBD5E1]"
              )}
            >
              <ImageUp className="h-3 w-3" />
              Image Upload
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close scanner"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#252E3F] bg-[#141A27] text-[#94A3B8] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {sourceTab === "camera" ? (
        <div className="space-y-3">
          {devices.length > 1 && (
            <div className="flex items-center gap-2">
              <Select
                aria-label="Select camera device"
                value={selectedDeviceId}
                onChange={(e) => {
                  setSelectedDeviceId(e.target.value);
                  startCamera(e.target.value);
                }}
                className="h-8 text-xs"
              >
                {devices.map((d, idx) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="relative overflow-hidden rounded-lg border border-[#1F2736] bg-[#06080C] aspect-video max-h-64 w-full flex items-center justify-center">
            <video
              ref={videoRef}
              muted
              playsInline
              className={cn("h-full w-full object-cover", !scanning && "hidden")}
            />
            {scanning ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <div className="relative h-28 w-64 max-w-[82%] rounded-lg border border-[#3B82F6]/65 bg-[#1D4ED8]/5">
                  <div className="absolute inset-x-3 top-1/2 h-px bg-[#60A5FA]/80" />
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 p-4 text-center">
                <CameraOff className="h-6 w-6 text-[#64748B]" />
                <p className="text-xs text-[#94A3B8]">Camera stream paused</p>
                <Button type="button" size="sm" onClick={() => startCamera()}>
                  <Camera className="h-3.5 w-3.5" />
                  Start Camera
                </Button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8B98AC]">
            <span>Point an EAN-13, UPC, or Code-128 barcode inside the frame.</span>
            {scanning && (
              <Button type="button" variant="outline" size="sm" onClick={stopCamera}>
                <CameraOff className="h-3.5 w-3.5" />
                Pause Camera
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) decodeImageFile(file);
          }}
          className={cn(
            "flex flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center transition-colors",
            dragOver
              ? "border-[#3B82F6] bg-[#172554]/25"
              : "border-[#2A3548] bg-[#090C11]"
          )}
        >
          <ImageUp className="mb-2 h-6 w-6 text-[#60A5FA]" />
          <p className="text-xs font-medium text-[#E2E8F0]">
            Drop a barcode screenshot/photo, paste from clipboard, or choose a file
          </p>
          <p className="mt-1 text-[11px] text-[#8B98AC]">
            Supports PNG, JPG, WebP · Auto-selects EAN-13 or Luhn and runs validation
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) decodeImageFile(file);
              e.target.value = "";
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={() => fileInputRef.current?.click()}
          >
            Choose Barcode Image
          </Button>
        </div>
      )}

      {lastScan && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#065F46] bg-[#064E3B]/25 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 text-[#6EE7B7]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Decoded <strong className="font-mono">{lastScan.digits}</strong>
            </span>
          </div>
          <Badge variant="success" className="font-mono">
            {lastScan.format} → {lastScan.suggestedAlgorithm.toUpperCase()}
          </Badge>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[#7F1D1D] bg-[#7F1D1D]/25 px-3 py-2 text-xs text-[#FCA5A5]"
        >
          {error}
        </div>
      )}
    </div>
  );
};
