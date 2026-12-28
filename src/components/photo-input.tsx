import type { ChangeEvent } from "react";

interface Props { text: string; disabled?: boolean; onPick: (file: File) => void }

/** Sin `capture`, el iPhone deja elegir entre la cámara y la fototeca. */
export function PhotoInput({ text, disabled, onPick }: Props) {
  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) onPick(file);
  }
  return (
    <label className="photo-input">
      <input type="file" accept="image/*" onChange={pick} disabled={disabled} />
      <span>{text}</span>
    </label>
  );
}
