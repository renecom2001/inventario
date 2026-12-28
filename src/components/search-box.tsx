interface Props {
  query?: string;
  label?: string;
  placeholder: string;
  /** Lo ya elegido, para buscar solo ahí. */
  keep?: Record<string, string>;
}

export function SearchBox({ query = "", label = "Buscar en tu inventario", placeholder, keep = {} }: Props) {
  return (
    <form className="search" role="search">
      {Object.entries(keep).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <input name="q" type="search" defaultValue={query} aria-label={label} placeholder={placeholder} />
      <button aria-label="Buscar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21" /></svg></button>
    </form>
  );
}
