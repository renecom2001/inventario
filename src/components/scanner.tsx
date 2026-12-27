"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { prepareZXingModule, readBarcodes, type ReaderOptions } from "zxing-wasm/reader";
import { parseBarcode } from "@/lib/barcode";
import { closeUpLens, rearLenses, visibleArea, type Lens } from "@/lib/camera";
import { ScanGate } from "@/lib/scan-gate";
import { sharpen } from "@/lib/sharpen";
import "./scanner.css";

prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? "/zxing_reader.wasm" : prefix + path) } });

const PRODUCT: ReaderOptions = { formats: ["EAN13", "EAN8", "UPCA", "UPCE"], eanAddOnSymbol: "Read", maxNumberOfSymbols: 2 };
const LABEL: ReaderOptions = { maxNumberOfSymbols: 1 };
const INTERVAL_MS = 60;
const MAX_WIDTH = 1600;
const PHOTO_WIDTHS = [2400, 1400];
const SAVED_LENS = "scaneo-camara";

interface Props {
  onCode: (code: string) => void;
  /** Etiqueta de un cómic calificado: acepta cualquier formato y entrega el texto tal cual. */
  label?: boolean;
  /** Espera los 5 dígitos pequeños de los cómics antes de aceptar un código. */
  waitAddon?: boolean;
}

/** Lee la imagen tal cual o realzada. Se prefiere el texto más largo, que es el que incluye el suplemento. */
async function read(image: ImageData, label: boolean, enhance: boolean): Promise<string | null> {
  if (enhance) sharpen(image.data, image.width, image.height);
  const found = await readBarcodes(image, label ? LABEL : PRODUCT);
  return found.filter((r) => r.isValid).map((r) => r.text).sort((a, b) => b.length - a.length)[0] ?? null;
}

export function Scanner({ onCode, label = false, waitAddon = true }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const deliver = useRef(onCode);
  const wait = useRef(waitAddon);
  const [problem, setProblem] = useState<string | null>(null);
  const [lenses, setLenses] = useState<Lens[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [zoom, setZoom] = useState<{ close: boolean } | null>(null);
  const [photo, setPhoto] = useState<"idle" | "reading" | "failed">("idle");
  useEffect(() => { deliver.current = onCode; wait.current = waitAddon; }, [onCode, waitAddon]);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let enhance = false;
    const gate = new ScanGate();
    let previousLabel = "";
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true })!;

    async function readFrame() {
      const element = video.current;
      if (stopped || !element) return;
      if (element.videoWidth > 0 && !document.hidden) {
        // Solo lo que se ve en pantalla, con todos los píxeles que da la cámara.
        const area = visibleArea({ width: element.videoWidth, height: element.videoHeight }, { width: element.clientWidth, height: element.clientHeight });
        const scale = Math.min(1, MAX_WIDTH / area.width);
        canvas.width = Math.round(area.width * scale);
        canvas.height = Math.round(area.height * scale);
        context.drawImage(element, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
        const text = await read(context.getImageData(0, 0, canvas.width, canvas.height), label, enhance);
        enhance = !enhance;
        if (stopped) return;
        if (text) {
          const code = label ? (text === previousLabel ? text : null) : gate.push(text, performance.now(), wait.current);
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

    const open = (deviceId: string | null) => navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: "environment" } }),
        width: { ideal: 3840 }, height: { ideal: 2160 },
      },
    });
    const close = (media: MediaStream) => media.getTracks().forEach((t) => t.stop());

    /** Abre la cámara elegida antes o, si no hay, la que enfoca de cerca. */
    async function openBest(): Promise<MediaStream> {
      const wanted = chosen ?? localStorage.getItem(SAVED_LENS);
      let media = await open(wanted).catch((error: unknown) => {
        // La cámara guardada puede ya no existir: Safari cambia sus identificadores.
        if (wanted && !(error instanceof DOMException && error.name === "NotAllowedError")) return open(null);
        throw error;
      });
      const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput").map(({ deviceId, label: name }) => ({ deviceId, label: name }));
      const current = media.getVideoTracks()[0]?.getSettings().deviceId;
      const better = current === wanted ? null : closeUpLens(devices);
      if (better && better.deviceId !== current && !stopped) {
        close(media);
        media = await open(better.deviceId).catch(() => open(null));
      }
      if (!stopped) setLenses(rearLenses(devices));
      return media;
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setProblem("Este navegador no permite usar la cámara aquí. Abre la app con https o escribe el código.");
        return;
      }
      try {
        stream = await openBest();
      } catch (error) {
        const denied = error instanceof DOMException && error.name === "NotAllowedError";
        if (!stopped) setProblem(denied ? "La cámara está bloqueada. Permítela en los ajustes del navegador o escribe el código." : "No se pudo abrir la cámara. Escribe el código.");
        return;
      }
      if (stopped || !video.current) return close(stream);
      const active = stream.getVideoTracks()[0] ?? null;
      track.current = active;
      const range = (active?.getCapabilities?.() as { zoom?: { max: number } } | undefined)?.zoom;
      setZoom(range && range.max >= 2 ? { close: false } : null);
      video.current.srcObject = stream;
      await video.current.play().catch(() => undefined);
      loop();
    }
    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      track.current = null;
      if (stream) close(stream);
    };
  }, [label, chosen]);

  function nextLens() {
    const current = track.current?.getSettings().deviceId;
    const next = lenses[(lenses.findIndex((l) => l.deviceId === current) + 1) % lenses.length];
    if (!next) return;
    localStorage.setItem(SAVED_LENS, next.deviceId);
    setChosen(next.deviceId);
  }

  async function toggleZoom() {
    const settings = track.current?.getSettings() as { zoom?: number } | undefined;
    if (!track.current || !zoom) return;
    const factor = zoom.close ? 0.5 : 2;
    try {
      await track.current.applyConstraints({ advanced: [{ zoom: (settings?.zoom ?? 1) * factor } as MediaTrackConstraintSet] });
      setZoom({ close: !zoom.close });
    } catch {
      setZoom(null);
    }
  }

  /** La app de cámara del teléfono enfoca mejor que el video: es la salida cuando el escáner no puede. */
  async function readPhoto(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setPhoto("reading");
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      for (const size of PHOTO_WIDTHS) {
        const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        for (const enhance of [false, true]) {
          const text = await read(context.getImageData(0, 0, canvas.width, canvas.height), label, enhance);
          const code = text && (label ? text : parseBarcode(text)?.code);
          if (code) {
            setPhoto("idle");
            return deliver.current(code);
          }
        }
      }
      setPhoto("failed");
    } catch {
      setPhoto("failed");
    } finally {
      input.value = "";
    }
  }

  return (
    <div className="scanner">
      {problem ? <p className="notice error" role="alert">{problem}</p> : (
        <div className="camera">
          <video ref={video} playsInline muted aria-label="Vista de la cámara" />
          <div className="frame" />
          <p className="hint small">{label ? "Centra el código de la etiqueta" : waitAddon ? "Aléjate hasta que se vea nítido. En cómics, incluye los 5 dígitos pequeños" : "Aléjate hasta que el código se vea nítido"}</p>
        </div>
      )}
      <div className="scanner-tools">
        <label className="scanner-photo">
          <input type="file" accept="image/*" capture="environment" onChange={readPhoto} disabled={photo === "reading"} />
          <span>{photo === "reading" ? "Leyendo la foto…" : "Tomar foto del código"}</span>
        </label>
        {!problem && zoom && <button type="button" onClick={toggleZoom} aria-pressed={zoom.close}>Acercar 2x</button>}
        {!problem && lenses.length > 1 && <button type="button" onClick={nextLens}>Cambiar cámara</button>}
      </div>
      {photo === "failed" && <p className="notice error" role="alert">No se encontró un código en la foto. Tómala de frente y sin reflejos, o escribe el código.</p>}
    </div>
  );
}
