import { expect, test, type Page } from "@playwright/test";

const SHOTS = process.env.SHOTS_DIR;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };

test("de la cuenta nueva a la web publicada", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${page.url()}: ${m.text()}`); });

  // Las miniaturas del buscador las pide el navegador.
  await context.route("https://images.pexels.com/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><rect width="900" height="600" fill="#7c9a5e"/></svg>' }));

  await page.goto("/");
  await expect(page).toHaveURL(/register/);
  await shot(page, "00-registro");
  await page.getByLabel("Nombre").fill("Ana Prueba");
  await page.getByLabel("Email").fill("ana@example.org");
  await page.getByLabel("Contraseña").fill("una-clave-larga-1");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { name: /Hola, Ana/ })).toBeVisible();
  await shot(page, "01-panel-vacio");

  await page.goto("/integrations");
  await page.getByLabel("Clave de API").fill("sk-ant-clave-de-prueba-000");
  await page.getByRole("button", { name: "Guardar" }).first().click();
  await expect(page.getByText("Conectado", { exact: true })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("sk-ant-clave");
  await shot(page, "02-integraciones");

  await page.getByLabel("Clave de Pexels").fill("clave-pexels-de-prueba-000");
  await page.getByRole("button", { name: "Guardar" }).nth(3).click();
  await expect(page.getByText("Conectado", { exact: true })).toHaveCount(2);
  await page.getByLabel("Clave de Gemini").fill("clave-gemini-de-prueba-000");
  await page.getByRole("button", { name: "Guardar" }).nth(4).click();
  await expect(page.getByText("Conectado", { exact: true })).toHaveCount(3);
  await shot(page, "02b-integraciones-fotos");

  await page.goto("/research");
  await shot(page, "02c-investigacion");
  await page.getByLabel("Qué te interesa o de qué sabes").fill("plantas y viajes");
  await page.getByRole("button", { name: "Buscar nichos" }).click();
  await expect(page.getByRole("heading", { name: "Comparación" })).toBeVisible({ timeout: 40_000 });
  const compare = page.url();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await shot(page, "02d-comparacion");
  await page.locator("#n0").getByRole("link", { name: "Crear web" }).click();
  await expect(page).toHaveURL(/sites\/new\?niche=/);
  await expect(page.getByLabel("Nicho")).toHaveValue(/\S+/);
  await page.getByLabel("Nombre del proyecto").fill("Balcón Verde");
  await page.getByLabel("Nicho").fill("huertos en balcones pequeños");
  await page.getByText("Cálido y cercano").click();
  await page.getByLabel("Artículos para empezar").fill("2");
  await shot(page, "03-crear");
  await page.getByRole("button", { name: "Crear web" }).click();
  await expect(page).toHaveURL(/\/sites\/c[a-z0-9]+$/);
  const site = page.url();
  await expect(page.getByRole("link", { name: "Revisar artículos" })).toBeVisible({ timeout: 90_000 });
  await shot(page, "04-resumen-revision");

  for (let i = 0; i < 2; i++) {
    await page.goto(`${site}/articles?estado=IN_REVIEW`);
    await page.locator("tbody a").first().click();
    await expect(page.getByLabel("Título", { exact: true })).toBeVisible();
    if (i === 0) {
      await shot(page, "05-editor");
      const ed = page.getByRole("textbox", { name: "Contenido" });
      await ed.locator("p").first().click();
      await page.keyboard.press("Home");
      await page.keyboard.type("Texto añadido a mano. ");
      await page.getByRole("button", { name: "Guardar cambios" }).click();
      await expect(page.getByRole("button", { name: "Guardado" })).toBeVisible();
      await page.reload();
      await expect(ed).toContainText("Texto añadido a mano.");
      await page.getByRole("button", { name: "HTML" }).click();
      await expect(page.getByLabel("Código HTML")).toHaveValue(/Texto añadido a mano/);
      await expect(page.getByLabel("Código HTML")).toHaveValue(/<img[^>]+src="\/media\//);
      await page.getByRole("button", { name: "HTML" }).click();

      // Portada: foto libre de Pexels.
      await page.getByRole("button", { name: "Cambiar imagen" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Buscar" }).click();
      await expect(page.getByRole("dialog").locator("li")).toHaveCount(4);
      await shot(page, "05b-elegir-foto");
      await page.getByRole("dialog").locator("li button").last().click();
      await expect(page.getByText("Imagen actualizada")).toBeVisible();
      // Dentro del texto: foto generada con IA.
      await page.getByRole("button", { name: "Insertar imagen" }).click();
      await page.getByRole("button", { name: "Generar con IA" }).click();
      await page.getByLabel("Qué debe verse en la foto").fill("Albahaca en una maceta de barro");
      await shot(page, "05c-generar-foto");
      await page.getByRole("button", { name: "Generar foto" }).click();
      await expect(page.getByLabel("Texto alternativo").last()).toHaveValue("Albahaca en una maceta de barro");
      await page.getByRole("button", { name: "Insertar", exact: true }).click();
      await page.getByRole("button", { name: "Guardar cambios" }).click();
      await expect(page.getByRole("button", { name: "Guardado" })).toBeVisible();
    }
    await page.getByRole("button", { name: "Aprobar" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Aprobar" }).click();
    await expect(page.getByText("Aprobado", { exact: true })).toBeVisible();
  }

  await page.goto(`${site}/adsense`);
  await page.getByLabel("Publisher ID").fill("pub-1234567890123456");
  await page.getByLabel("Mostrar anuncios en esta web").click();
  await page.getByLabel("ID del bloque: Entre secciones").fill("1234567890");
  await page.getByRole("button", { name: "Guardar anuncios" }).click();
  await expect(page.getByText("Anuncios guardados")).toBeVisible();
  await shot(page, "06-adsense");

  await page.goto(`${site}/compliance`);
  await page.getByLabel("Nombre o razón social").fill("Ana Prueba");
  await page.getByLabel("NIF").fill("00000000T");
  await page.getByLabel("Dirección", { exact: true }).fill("Calle Falsa 1");
  await page.getByLabel("Email de contacto").fill("hola@example.org");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Datos guardados y textos actualizados")).toBeVisible();
  await page.getByRole("button", { name: "He revisado los textos" }).click();
  await expect(page.getByText(/Confirmaste la revisión/)).toBeVisible();
  await shot(page, "07-legal");

  await page.goto(site);
  await expect(page.getByRole("link", { name: "Ver web" })).toBeVisible({ timeout: 40_000 });
  await shot(page, "08-resumen-publicada");
  const live = (await page.getByRole("link", { name: "Ver web" }).getAttribute("href"))!;
  expect(live).toMatch(/^http:\/\/[\w-]+\.localhost:3100$/);

  const pub = await context.newPage();
  // Los servicios de Google no participan en la prueba.
  await pub.route(/google|doubleclick/, (r) => r.abort());
  await pub.goto(live);
  await expect(pub.getByRole("heading", { level: 1 })).toBeVisible();
  await shot(pub, "20-web-portada");
  await pub.locator(".card a").first().click();
  await expect(pub.locator("article h1")).toBeVisible();
  await expect(pub.locator("ins.adsbygoogle").first()).toBeAttached();
  await shot(pub, "21-web-articulo");
  await pub.setViewportSize({ width: 390, height: 844 });
  await shot(pub, "22-web-articulo-movil");
  expect(await pub.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await pub.getByRole("button", { name: "Menú" }).click();
  await pub.getByRole("link", { name: "Contacto" }).first().click();
  await pub.getByLabel("Nombre").fill("Luz");
  await pub.getByLabel(/correo|email/i).fill("luz@example.org");
  await pub.getByLabel(/mensaje/i).fill("Hola, tengo una duda sobre el riego.");
  await pub.getByRole("checkbox").check();
  await pub.getByRole("button", { name: /enviar/i }).click();
  await expect(pub.getByText("Hemos recibido tu mensaje")).toBeVisible();
  await shot(pub, "23-web-contacto-movil");
  await pub.close();

  const routes = { "09-panel": "/", "10-webs": "/sites", "11-tareas": "/tasks", "12-investigacion": "/research", "13-ajustes": "/settings", "13b-comparacion": compare };
  const tabs = ["articles", "calendar", "keywords", "design", "pages", "seo", "adsense", "compliance", "publish", "messages", "settings"];
  const all = [...Object.entries(routes), ...tabs.map((t) => [`14-${t}`, `${site}/${t}`] as const)];
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    for (const [name, url] of all) {
      await page.goto(url);
      await expect(page.locator("h1").first()).toBeVisible();
      await page.waitForTimeout(500);
      await shot(page, `${name}-${theme}`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, url] of all) {
    await page.goto(url);
    await page.waitForTimeout(400);
    await shot(page, `${name}-movil`);
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${url} no se desborda`).toBeLessThanOrEqual(0);
  }
  await expect(page.getByText("luz@example.org")).toBeHidden();
  await page.goto(`${site}/messages`);
  await expect(page.getByText("luz@example.org")).toBeVisible();
  expect(errors).toEqual([]);
});
