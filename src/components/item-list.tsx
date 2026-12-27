import Link from "next/link";
import type { ItemRow } from "@/lib/repo";
import { TYPE_INFO } from "@/lib/types";

export function ItemList({ items, showType = false }: { items: ItemRow[]; showType?: boolean }) {
  return (
    <ul className="items">
      {items.map((item) => (
        <li key={item.id}>
          <Link href={`/articulo/${item.id}`}>
            {item.image_url && <img src={item.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" />}
            <span className="grow">
              <strong>{item.title}</strong>
              <br />
              <span className="muted small">
                {[showType && TYPE_INFO[item.type].one, item.grouping, item.variant].filter(Boolean).join(", ")}
              </span>
            </span>
            {item.best_grade !== null && <span className="badge">{item.best_grade.toFixed(1)}</span>}
            {item.copies > 1 && <span className="muted small">{item.copies} ejemplares</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
