const f = document.getElementById("descuento"), out = document.getElementById("resultado");
const eur = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const calc = () => {
  const p = f.precio.valueAsNumber, d = f.pct.valueAsNumber;
  out.textContent = p >= 0 && d >= 0 && d <= 100 ? `Pagas ${eur.format(p * (1 - d / 100))} y ahorras ${eur.format((p * d) / 100)}.` : "Escribe un precio y un descuento entre 0 y 100.";
};
f.addEventListener("input", calc);
f.addEventListener("submit", (e) => e.preventDefault());
calc();
