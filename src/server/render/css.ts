import { ensureContrast, mix, onColor } from "@/lib/color";
import { FONTS, type FontKey, type Theme } from "@/lib/site-config";

export function siteCss(t: Theme, base: string): string {
  const link = ensureContrast(t.primary, t.background, 4.5);
  const muted = ensureContrast(mix(t.text, t.background, 0.4), t.surface, 4.5);
  const line = mix(t.text, t.background, 0.87);
  const faces = [...new Set<FontKey>([t.headingFont, t.bodyFont])]
    .map((f) => `@font-face{font-family:"${FONTS[f].label}";src:url(${base}/fonts/${f}.woff2) format("woff2");font-weight:200 900;font-display:swap}`)
    .join("");
  return `${faces}
:root{--p:${t.primary};--on-p:${onColor(t.primary)};--link:${link};--a:${t.accent};--on-a:${onColor(t.accent)};--bg:${t.background};--sf:${t.surface};--tx:${t.text};--mt:${muted};--ln:${line};--r:${t.radius}px;--hf:${FONTS[t.headingFont].stack};--bf:${FONTS[t.bodyFont].stack}}
*{box-sizing:border-box}html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--tx);font:400 1.0625rem/1.7 var(--bf);-webkit-font-smoothing:antialiased}
img,svg{max-width:100%;height:auto;display:block}a{color:var(--link);text-underline-offset:.18em;text-decoration-thickness:1px}a:hover{text-decoration-thickness:2px}
h1,h2,h3{font-family:var(--hf);line-height:1.2;text-wrap:balance;margin:0;letter-spacing:-.015em}h1{font-size:clamp(2rem,5vw,3.1rem)}h2{font-size:clamp(1.4rem,3vw,1.85rem)}h3{font-size:1.2rem}
:focus-visible{outline:3px solid var(--a);outline-offset:2px;border-radius:3px}
.w{width:min(1160px,100% - 2.5rem);margin-inline:auto}.skip{position:absolute;left:-999px}.skip:focus{left:1rem;top:1rem;background:var(--bg);padding:.5rem 1rem;z-index:9}
.hd{border-bottom:1px solid var(--ln);background:var(--bg)}.hd .w{display:flex;align-items:center;gap:1.5rem;min-height:72px;flex-wrap:wrap}
.lg{display:flex;align-items:center;gap:.65rem;font:700 1.2rem/1.1 var(--hf);color:var(--tx);text-decoration:none;margin-right:auto}
.nv{display:flex;flex-wrap:wrap;gap:.25rem 1.4rem}.nv a{color:var(--tx);text-decoration:none;font-size:.97rem;padding:.5rem 0;border-bottom:2px solid transparent}.nv a:hover,.nv a[aria-current]{border-color:var(--p)}
.mb{display:none}
.hero{background:var(--sf);border-bottom:1px solid var(--ln);padding:clamp(2.5rem,7vw,5rem) 0}.hero .w>*{max-width:46rem}.hero p{font-size:1.15rem;color:var(--mt);margin:1rem 0 0}
main{padding-bottom:4rem;min-height:55vh}section{margin-top:3rem}.st{display:flex;align-items:baseline;justify-content:space-between;gap:1rem;margin-bottom:1.4rem}
.cards{display:grid;gap:2rem 1.75rem;grid-template-columns:repeat(auto-fill,minmax(min(100%,310px),1fr))}
.card{display:flex;flex-direction:column;gap:.55rem;position:relative}.card .im{aspect-ratio:16/9;overflow:hidden;border-radius:var(--r);background:var(--sf)}.card img{width:100%;height:100%;object-fit:cover}
.card h2,.card h3{font-size:1.22rem;margin-top:.2rem}.card h2 a,.card h3 a{color:inherit;text-decoration:none}.card h2 a::after,.card h3 a::after{content:"";position:absolute;inset:0}.card:hover h2 a,.card:hover h3 a{text-decoration:underline}
.card p{margin:0;color:var(--mt);font-size:.97rem;line-height:1.55}.tg{font-size:.85rem;font-weight:600;color:var(--link)}
.list .card{border-top:1px solid var(--ln);padding-top:1.5rem}.list{grid-template-columns:1fr;max-width:52rem}@media(min-width:640px){.list .card{display:grid;grid-template-columns:220px 1fr;gap:.4rem 1.5rem;align-content:start}.list .card .im{grid-row:1/span 4}}
@media(min-width:860px){.magazine .card:first-child{grid-column:1/-1;display:grid;grid-template-columns:1.5fr 1fr;gap:.6rem 2.25rem;align-content:center}.magazine .card:first-child .im{grid-row:1/span 4}.magazine .card:first-child h2,.magazine .card:first-child h3{font-size:1.95rem}}
.cats{display:grid;gap:1rem;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr))}.cats a{display:block;padding:1.15rem 1.25rem;background:var(--sf);border-radius:var(--r);color:var(--tx);text-decoration:none}.cats a:hover{box-shadow:inset 0 0 0 2px var(--p)}.cats strong{font-family:var(--hf);font-size:1.08rem}.cats span{display:block;color:var(--mt);font-size:.92rem;line-height:1.5;margin-top:.25rem}
.bc{font-size:.88rem;color:var(--mt);padding:1.4rem 0 0}.bc ol{list-style:none;display:flex;flex-wrap:wrap;gap:.4rem;padding:0;margin:0}.bc li+li::before{content:"/";margin-right:.4rem}.bc a{color:inherit}
.ar{display:grid;gap:3rem;grid-template-columns:minmax(0,1fr)}@media(min-width:1080px){.ar{grid-template-columns:minmax(0,720px) 300px;justify-content:space-between}}@media(max-width:1079px){.sb .ad{display:none}}
.ah{padding:1.5rem 0 1rem}.ah .ex{font-size:1.18rem;color:var(--mt);margin:1rem 0}.me{font-size:.9rem;color:var(--mt)}.fi{margin:1rem 0 1.75rem}.fi img{width:100%;border-radius:var(--r);aspect-ratio:16/9;object-fit:cover}figcaption{font-size:.8rem;color:var(--mt);margin-top:.4rem}
.ct{overflow-wrap:break-word}.ct h2{margin:2.4rem 0 .8rem}.ct h3{margin:1.7rem 0 .5rem}.ct p,.ct ul,.ct ol{margin:0 0 1.15rem}.ct li{margin:.35rem 0}.ct blockquote{margin:1.5rem 0;padding:.2rem 0 .2rem 1.25rem;border-left:3px solid var(--a);color:var(--mt)}.ct img{border-radius:var(--r)}.ct figure{margin:1.75rem 0}.ct pre{overflow:auto;background:var(--sf);padding:1rem;border-radius:var(--r)}
.tb{overflow-x:auto;margin:1.5rem 0}table{border-collapse:collapse;width:100%;font-size:.96rem}th,td{text-align:left;padding:.65rem .8rem;border-bottom:1px solid var(--ln);vertical-align:top}th{background:var(--sf)}
.fq details{border-bottom:1px solid var(--ln);padding:.9rem 0}.fq summary{font-weight:600;cursor:pointer}.fq p{margin:.7rem 0 0}.so{font-size:.92rem;overflow-wrap:anywhere}
.toc{background:var(--sf);border-radius:var(--r);padding:1.1rem 1.25rem;font-size:.95rem;margin-bottom:1.5rem}.toc strong{font-family:var(--hf)}.toc ul{margin:.5rem 0 0;padding-left:1.1rem}
.ad{margin:2rem 0;text-align:center;min-height:280px;contain:layout}.ad>span{display:block;font-size:.72rem;color:var(--mt);margin-bottom:.3rem}.ad .ph{display:grid;place-items:center;min-height:250px;border:1px dashed var(--mt);border-radius:var(--r);color:var(--mt);font-size:.9rem}.sb .ad{margin:0;min-height:620px}.sb .ad .ph{min-height:600px}@media(min-width:768px){.ad-MOBILE{display:none}}@media(max-width:767px){.ad-DESKTOP{display:none}}
.pg{max-width:46rem}.fm{display:grid;gap:1rem;max-width:34rem;margin-top:1.5rem}.fm label{font-weight:600;font-size:.95rem;display:grid;gap:.35rem}.fm .ck{font-weight:400;display:flex;gap:.6rem;align-items:flex-start}.fm input:not([type=checkbox]),.fm textarea{font:inherit;padding:.65rem .8rem;border:1px solid var(--mt);border-radius:calc(var(--r)*.7);background:var(--bg);color:inherit;width:100%}.fm .hp{position:absolute;left:-9999px}
.bt{font:600 1rem/1 var(--bf);background:var(--p);color:var(--on-p);border:2px solid var(--p);padding:.85rem 1.3rem;border-radius:calc(var(--r)*.7);cursor:pointer}.bt.o{background:transparent;color:var(--tx);border-color:var(--mt)}.bt:hover{filter:brightness(1.08)}
.ft{background:var(--sf);border-top:1px solid var(--ln);padding:2.5rem 0;font-size:.93rem;color:var(--mt)}.ft .w{display:grid;gap:1.25rem}.ft nav{display:flex;flex-wrap:wrap;gap:.5rem 1.4rem}.ft a,.ft button{color:inherit}.ft button{background:none;border:0;font:inherit;padding:0;text-decoration:underline;cursor:pointer}
.cc{position:fixed;inset:auto 0 0;background:var(--bg);color:var(--tx);border-top:1px solid var(--ln);box-shadow:0 -8px 30px rgb(0 0 0/.12);padding:1.25rem 0;z-index:50}.cc[hidden]{display:none}.cc p{margin:.3rem 0 1rem;font-size:.95rem}.cc .bs{display:flex;flex-wrap:wrap;gap:.6rem}.cc .op{display:flex;gap:1.5rem;margin-bottom:1rem}.cc .op[hidden]{display:none}
@media(max-width:760px){.mb{display:inline-block;padding:.65rem 1rem}.js .nv{display:none;flex-direction:column;width:100%;padding-bottom:1rem}.js .nv.on{display:flex}body:not(.js) .mb{display:none}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}`;
}
