"use client";

import { useEffect, useRef, useState } from "react";
import { prepareZXingModule, readBarcodes, type ReaderOptions } from "zxing-wasm/reader";
import { ScanGate } from "@/lib/scan-gate";

prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? "/zxing_reader.wasm" : prefix + path) } });

const PRODUCT: ReaderOptions = { formats: ["EAN13", "EAN8", "UPCA", "UPCE"], eanAddOnSymbol: "Read", maxNumberOfSymbols: 2 };
const LABEL: ReaderOptions = { maxNumberOfSymbols: 1 };
const INTERVAL_MS = 120;
const MAX_WIDTH = 1280;

interface Props {
  onCode: (code: string) => void;
  /** Etiqueta de un cómic calificado: acepta cualquier formato y entrega el texto tal cual. */
  label?: boolean;
}

export function Scanner({ onCode, label = false }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const deliver = useRef(onCode);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { deliver.current = onCode; }, [onCode]);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const gate = new ScanGate();
    let previousLabel = "";
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true })!;

    async function readFrame() {
      const element = video.current;
      if (stopped || !element) return;
      if (element.videoWidth > 0 && !document.hidden) {
        const scale = Math.min(1, MAX_WIDTH / element.videoWidth);
        canvas.width = Math.round(element.videoWidth * scale);
        canvas.height = Math.round(element.videoHeight * scale);
        context.drawImage(element, 0, 0, canvas.width, canvas.height);
        const found = await readBarcodes(context.getImageData(0, 0, canvas.width, canvas.height), label ? LABEL : PRODUCT);
        if (stopped) return;
        // Se prefiere la lectura más larga, que es la que incluye el suplemento.
        const text = found.filter((r) => r.isValid).map((r) => r.text).sort((a, b) => b.length - a.length)[0];
        if (text) {
          const code = label ? (text === previousLabel ? text : null) : gate.push(text, performance.now());
          previousLabel = text;
          if (code) {
            navigator.vibrate?.(60);
            deliver.current(code);
          }
        }
      }
      timer = setTimeout(loop, INTERVAL_MS);
    }
    const loop = () => void readFrame().catch(() => !stopped && setProblem("El lector de códigos no cargó. Recarga la página o escribe el código."));

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setProblem("Este navegador no permite usar la cámara aquí. Abre la app con https o escribe el código.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
      } catch (error) {
        const denied = error instanceof DOMException && error.name === "NotAllowedError";
        if (!stopped) setProblem(denied ? "La cámara está bloqueada. Permítela en los ajustes del navegador o escribe el código." : "No se pudo abrir la cámara. Escribe el código.");
        return;
      }
      if (stopped || !video.current) return stream.getTracks().forEach((track) => track.stop());
      video.current.srcObject = stream;
      await video.current.play().catch(() => undefined);
      loop();
    }
    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [label]);

  if (problem) return <p className="notice error" role="alert">{problem}</p>;
  return (
    <div className="camera">
      <video ref={video} playsInline muted aria-label="Vista de la cámara" />
      <div className="frame" />
      <p className="hint small">{label ? "Centra el código de la etiqueta" : "Centra el código. En cómics, incluye los 5 dígitos pequeños"}</p>
    </div>
  );
}
