import Link from "next/link";

export interface Tab { name: string; count: number; href: string }

/** Separadores de tienda de discos: cada pestaña lleva a una parte de la colección. */
export function Tabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  return (
    <ul className="tabs" aria-label={label}>
      {tabs.map(({ name, count, href }) => <li key={name}><Link href={href}>{name} <span>{count}</span></Link></li>)}
    </ul>
  );
}
