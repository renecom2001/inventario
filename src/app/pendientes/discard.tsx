"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { messageOf, request } from "@/components/request";

export function DiscardPending({ barcode }: { barcode: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  async function discard() {
    try {
      await request(`/api/pendientes?codigo=${barcode}`, "DELETE");
      router.refresh();
    } catch (caught) {
      setError(messageOf(caught));
    }
  }
  return <>
    <button className="quiet" onClick={discard}>Descartar</button>
    {error && <span role="alert" className="small">{error}</span>}
  </>;
}
