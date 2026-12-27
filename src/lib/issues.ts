export function normalizeIssue(raw: string): string {
  return raw.trim().replace(/^#\s*/, "").replace(/^0+(?=\d)/, "").toUpperCase();
}

function sortValue(issue: string): number {
  if (issue === "½" || issue === "1/2") return 0.5;
  const value = Number.parseFloat(issue);
  return Number.isNaN(value) ? Number.POSITIVE_INFINITY : value;
}

export function compareIssues(a: string, b: string): number {
  const left = sortValue(a);
  const right = sortValue(b);
  return left === right ? a.localeCompare(b, "es", { numeric: true }) : left - right;
}

export interface RunInput {
  /** Números publicados según el catálogo; vacío si no se tiene. */
  catalog: string[];
  owned: string[];
  goalFrom: number | null;
  goalTo: number | null;
}

export interface Run {
  cells: { number: string; owned: boolean }[];
  missing: string[];
  ownedCount: number;
  total: number;
  /** De dónde sale la lista: catálogo, rango elegido o solo los huecos entre lo que ya hay. */
  basis: "catalog" | "goal" | "gaps";
}

function integers(from: number, to: number): string[] {
  return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => String(from + i));
}

export function buildRun({ catalog, owned, goalFrom, goalTo }: RunInput): Run {
  const ownedSet = new Set(owned.map(normalizeIssue));
  const hasGoal = goalTo !== null;
  const inGoal = (issue: string) => {
    if (!hasGoal) return true;
    const value = sortValue(issue);
    return value >= (goalFrom ?? 0) && value <= goalTo;
  };

  let expected: string[];
  let basis: Run["basis"];
  if (catalog.length > 0) {
    expected = catalog.map(normalizeIssue).filter(inGoal);
    basis = "catalog";
  } else if (hasGoal) {
    expected = integers(goalFrom ?? 1, goalTo);
    basis = "goal";
  } else {
    const highest = Math.max(0, ...[...ownedSet].map(sortValue).filter(Number.isFinite));
    expected = integers(1, Math.floor(highest));
    basis = "gaps";
  }

  const expectedSet = new Set(expected);
  const all = [...new Set([...expected, ...ownedSet])].sort(compareIssues);
  const cells = all.map((number) => ({ number, owned: ownedSet.has(number) }));
  return {
    cells,
    missing: all.filter((number) => !ownedSet.has(number)),
    ownedCount: [...expectedSet].filter((number) => ownedSet.has(number)).length,
    total: expectedSet.size,
    basis,
  };
}
