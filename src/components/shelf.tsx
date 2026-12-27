import Link from "next/link";
import type { ItemRow } from "@/lib/repo";
import { CollectionObject } from "./object";

function Entry({ item, detail }: { item: ItemRow; detail: string | null }) {
  const facts = [detail, item.variant, item.copies > 1 && `${item.copies} ejemplares`].filter(Boolean).join(", ");
  return (
    <li>
      <Link href={`/articulo/${item.id}`}>
        <span className="stand"><CollectionObject item={item} /></span>
        <span className="tag">
          <strong>{item.title}</strong>
          {item.best_grade !== null && <span className="visually-hidden">, calificado {item.best_grade.toFixed(1)}</span>}
          {facts && <span className="muted">{facts}</span>}
        </span>
      </Link>
    </li>
  );
}

interface Props {
  items: ItemRow[];
  /** Una sola repisa que se recorre de lado; si no, las que hagan falta. */
  scroll?: boolean;
  detail?: (item: ItemRow) => string | null;
}

export function Shelf({ items, scroll = false, detail = () => null }: Props) {
  return (
    <ul className={scroll ? "shelf scroll" : "shelf"}>
      {items.map((item) => <Entry key={item.id} item={item} detail={detail(item)} />)}
    </ul>
  );
}
