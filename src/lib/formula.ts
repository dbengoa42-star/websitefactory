/**
 * Fórmulas de las calculadoras. Se compilan a un árbol de operaciones de una lista cerrada:
 * ni el panel ni las webs publicadas ejecutan nunca el texto de la fórmula como código.
 */
export type Ast = number | string | [string, ...Ast[]];

const FUNCS: Record<string, [min: number, max: number]> = { min: [1, 20], max: [1, 20], round: [1, 2], floor: [1, 1], ceil: [1, 1], sqrt: [1, 1], abs: [1, 1], pow: [2, 2], ln: [1, 1], log10: [1, 1], exp: [1, 1], if: [3, 3] };
const KEY = /^[a-z][a-z0-9_]{0,29}$/;
export const isKey = (k: string) => KEY.test(k) && !(k in FUNCS) && k !== "pi";

const F: Record<string, (...a: number[]) => number> = {
  "+": (a, b) => a! + b!, "-": (a, b) => a! - b!, "*": (a, b) => a! * b!, "/": (a, b) => a! / b!, "%": (a, b) => a! % b!, pow: (a, b) => Math.pow(a!, b!), neg: (a) => -a!,
  "<": (a, b) => +(a! < b!), ">": (a, b) => +(a! > b!), "<=": (a, b) => +(a! <= b!), ">=": (a, b) => +(a! >= b!), "==": (a, b) => +(a! === b!), "!=": (a, b) => +(a! !== b!),
  min: Math.min, max: Math.max, floor: Math.floor, ceil: Math.ceil, sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log10: Math.log10, exp: Math.exp,
  round: (a, n = 0) => Math.round(a! * 10 ** n) / 10 ** n,
};

/** Compila una fórmula. Lanza un error legible si algo no es válido. */
export function compile(src: string, vars: string[]): Ast {
  if (src.length > 500) throw new Error("La fórmula es demasiado larga");
  const t = src.match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|[a-z_][a-z0-9_]*|<=|>=|==|!=|[-+*/%^()<>,]|\S/gi) ?? [];
  let i = 0, depth = 0;
  const next = () => t[i];
  const eat = (x: string) => { if (t[i] !== x) throw new Error(t[i] ? `Se esperaba «${x}» y hay «${t[i]}»` : `Falta «${x}»`); i++; };
  const level = (ops: string[], sub: () => Ast): Ast => { let a = sub(); while (ops.includes(next()!)) { const o = t[i++]!; a = [o, a, sub()]; } return a; };
  const expr = (): Ast => {
    if (++depth > 40) throw new Error("La fórmula tiene demasiados niveles");
    const r = level(["<", ">", "<=", ">=", "==", "!="], () => level(["+", "-"], () => level(["*", "/", "%"], unary)));
    depth--;
    return r;
  };
  const unary = (): Ast => {
    if (next() === "-") { if (++depth > 40) throw new Error("La fórmula tiene demasiados niveles"); i++; const r: Ast = ["neg", unary()]; depth--; return r; }
    const a = atom();
    if (next() !== "^") return a;
    i++;
    return ["pow", a, unary()];
  };
  const atom = (): Ast => {
    const x = t[i++];
    if (x === undefined) throw new Error("La fórmula está incompleta");
    if (x === "(") { const r = expr(); eat(")"); return r; }
    if (/^\d/.test(x)) return Number(x);
    if (x === "pi") return Math.PI;
    if (Object.hasOwn(FUNCS, x)) {
      const args: Ast[] = [];
      eat("(");
      do args.push(expr()); while (next() === "," && ++i);
      eat(")");
      const [lo, hi] = FUNCS[x]!;
      if (args.length < lo || args.length > hi) throw new Error(`«${x}» no admite ${args.length} valores`);
      return [x, ...args];
    }
    if (vars.includes(x)) return x;
    throw new Error(/^[a-z_]/i.test(x) ? `«${x}» no es un dato de la calculadora` : `«${x}» no se reconoce`);
  };
  const r = expr();
  if (i < t.length) throw new Error(`Sobra «${t[i]}»`);
  return r;
}

export function evaluate(a: Ast, v: Record<string, number>): number {
  if (typeof a === "number") return a;
  if (typeof a === "string") return v[a] ?? NaN;
  const [op, ...rest] = a;
  if (op === "if") return evaluate(rest[0]!, v) ? evaluate(rest[1]!, v) : evaluate(rest[2]!, v);
  return F[op]!(...rest.map((x) => evaluate(x, v)));
}
