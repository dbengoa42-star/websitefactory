import type { SiteUI } from "../site/i18n";
import { adsClient } from "./ads";
import { esc, jsonScript } from "./html";
import type { SiteData } from "./types";

/** EEE, Reino Unido y Suiza: Google exige allí una CMP certificada para anuncios personalizados. */
const EEA = "AT,BE,BG,HR,CY,CZ,DK,EE,FI,FR,DE,GR,HU,IS,IE,IT,LV,LI,LT,LU,MT,NL,NO,PL,PT,RO,SK,SI,ES,SE,GB,CH".split(",");

export function consentPlan(s: SiteData) {
  const client = adsClient(s);
  // Sin anuncios automáticos ni bloques configurados no se carga ningún script publicitario.
  const ads = !!client && s.adsEnabled && (s.autoAds || s.slots.some((x) => x.enabled && x.slotId));
  const ga = s.gaMeasurementId && /^G-[A-Z0-9]{4,20}$/.test(s.gaMeasurementId) ? s.gaMeasurementId : null;
  // El mensaje de Google lo entrega el propio script de anuncios; sin él hace falta el banner propio.
  const google = ads && s.consentMode === "GOOGLE_CMP";
  return { client, ads, ga, google, banner: (ads || !!ga) && !google };
}

export function headScripts(s: SiteData): string {
  const p = consentPlan(s);
  const verify = p.client ? `<meta name="google-adsense-account" content="${p.client}">` : "";
  if (!p.ads && !p.ga) return verify;
  const denied = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied", wait_for_update: 500 };
  const defaults = p.google
    ? `gtag('consent','default',{ad_storage:'granted',ad_user_data:'granted',ad_personalization:'granted',analytics_storage:'granted'});gtag('consent','default',${JSON.stringify({ ...denied, region: EEA })});`
    : `gtag('consent','default',${JSON.stringify(denied)});`;
  let out = `${verify}<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}${defaults}gtag('js',new Date());${p.ga ? `gtag('config','${p.ga}');` : ""}</script>`;
  if (p.google) {
    out += `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${p.client}" crossorigin="anonymous"></script>`;
    if (p.ga) out += `<script async src="https://www.googletagmanager.com/gtag/js?id=${p.ga}"></script>`;
  }
  return out;
}

export function bodyScripts(s: SiteData, ui: SiteUI, preview: boolean): string {
  const p = preview ? { ...consentPlan(s), ads: false, ga: null, google: false, banner: false } : consentPlan(s);
  const banner = p.banner
    ? `<div class="cc" id="cc" role="dialog" aria-labelledby="cct" hidden><div class="w"><strong id="cct">${esc(ui.cookieTitle)}</strong><p>${esc(ui.cookieText)}</p>
<div class="op" id="cco" hidden>${p.ga ? `<label><input type="checkbox" id="cca"> ${esc(ui.analytics)}</label>` : ""}${p.ads ? `<label><input type="checkbox" id="ccd"> ${esc(ui.ads)}</label>` : ""}</div>
<div class="bs"><button class="bt" data-c="all">${esc(ui.acceptAll)}</button><button class="bt" data-c="none">${esc(ui.rejectAll)}</button><button class="bt o" data-c="cfg">${esc(ui.configure)}</button></div></div></div>`
    : "";
  const cfg = jsonScript({ client: p.client, ads: p.ads, ga: p.ga, google: p.google, banner: p.banner, save: ui.save, sent: ui.sent, err: ui.sendError });
  return `${banner}<script>(function(){var C=${cfg},d=document,$=function(i){return d.getElementById(i)};d.body.classList.add('js');
var m=$('mb');m&&m.addEventListener('click',function(){var o=$('nv').classList.toggle('on');m.setAttribute('aria-expanded',o)});
function load(u,x){var s=d.createElement('script');s.async=true;s.src=u;if(x)s.crossOrigin='anonymous';d.head.appendChild(s)}
function units(){var w=innerWidth<768?'MOBILE':'DESKTOP';d.querySelectorAll('.ad').forEach(function(e){var v=e.dataset.device;if((v!=='ALL'&&v!==w)||(e.closest('.sb')&&innerWidth<1080)){e.remove();return}(window.adsbygoogle=window.adsbygoogle||[]).push({})})}
if(C.google)units();
if(C.banner){var K='awf-consent',on={a:0,d:0};
function apply(v){gtag('consent','update',{analytics_storage:v.a?'granted':'denied',ad_storage:v.d?'granted':'denied',ad_user_data:v.d?'granted':'denied',ad_personalization:v.d?'granted':'denied'});
if(v.a&&C.ga&&!on.a){on.a=1;load('https://www.googletagmanager.com/gtag/js?id='+C.ga)}
if(C.ads){if(v.d&&!on.d){on.d=1;load('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+C.client,1);units()}else if(!v.d&&!on.d)d.querySelectorAll('.ad').forEach(function(e){e.style.display='none'})}}
function read(){try{var v=JSON.parse(localStorage.getItem(K));return v&&Date.now()-v.t<15552e6?v:null}catch(e){return null}}
var b=$('cc'),v=read();if(v)apply(v);else b.hidden=false;
b.addEventListener('click',function(e){var c=e.target.dataset.c;if(!c)return;if(c==='cfg'){$('cco').hidden=false;e.target.textContent=C.save;e.target.dataset.c='save';return}
var a=$('cca'),x=$('ccd'),n=c==='all'?{a:1,d:1}:c==='none'?{a:0,d:0}:{a:a&&a.checked?1:0,d:x&&x.checked?1:0};n.t=Date.now();var was=read();try{localStorage.setItem(K,JSON.stringify(n))}catch(e){}
b.hidden=true;if(was&&((was.a&&!n.a)||(was.d&&!n.d)||(!was.d&&n.d)))location.reload();else{d.querySelectorAll('.ad').forEach(function(e){e.style.display=''});apply(n)}})}
var r=$('cp');r&&r.addEventListener('click',function(){if(C.google){window.googlefc=window.googlefc||{};googlefc.callbackQueue=googlefc.callbackQueue||[];googlefc.callbackQueue.push(googlefc.showRevocationMessage||function(){googlefc.showRevocationMessage()})}else if($('cc'))$('cc').hidden=false});
var f=$('fm');f&&f.addEventListener('submit',function(e){e.preventDefault();var o=$('fo'),t=f.querySelector('button');t.disabled=true;fetch(f.action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(f)))}).then(function(x){if(!x.ok)throw 0;f.reset();o.textContent=C.sent}).catch(function(){o.textContent=C.err}).finally(function(){t.disabled=false})});
})()</script>`;
}
