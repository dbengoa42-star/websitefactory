/** Textos de interfaz de las webs publicadas. */
const es = {
  home: "Inicio", latest: "Últimos artículos", featured: "Destacado", readMore: "Leer más", related: "Artículos relacionados", faq: "Preguntas frecuentes", sources: "Fuentes consultadas",
  updated: "Actualizado el", published: "Publicado el", by: "Por", minutes: "min de lectura", toc: "En este artículo", ad: "Publicidad", categories: "Categorías",
  notFound: "Página no encontrada", notFoundText: "La página que buscas no existe o ha cambiado de dirección.", backHome: "Volver a la portada", menu: "Menú", skip: "Saltar al contenido",
  name: "Nombre", email: "Correo electrónico", message: "Mensaje", send: "Enviar mensaje", sent: "Gracias. Hemos recibido tu mensaje.", sendError: "No se ha podido enviar. Inténtalo de nuevo más tarde.", accept: "He leído la política de privacidad y acepto que se usen mis datos para responderme.",
  cookiePrefs: "Preferencias de cookies", cookieTitle: "Tu privacidad", cookieText: "Usamos cookies propias y de terceros para medir el uso de la web y mostrar publicidad. Puedes aceptarlas, rechazarlas o elegir.",
  acceptAll: "Aceptar todas", rejectAll: "Rechazar todas", configure: "Configurar", save: "Guardar selección", analytics: "Medición", ads: "Publicidad", image: "Imagen", aiImage: "Imagen generada con inteligencia artificial",
  slugs: { about: "sobre-nosotros", contact: "contacto" }, about: "Sobre nosotros", contact: "Contacto", empty: "Todavía no hay artículos publicados.",
};
type UI = typeof es;
const en: UI = {
  home: "Home", latest: "Latest articles", featured: "Featured", readMore: "Read more", related: "Related articles", faq: "Frequently asked questions", sources: "Sources",
  updated: "Updated on", published: "Published on", by: "By", minutes: "min read", toc: "In this article", ad: "Advertisement", categories: "Categories",
  notFound: "Page not found", notFoundText: "The page you are looking for does not exist or has moved.", backHome: "Back to home", menu: "Menu", skip: "Skip to content",
  name: "Name", email: "Email", message: "Message", send: "Send message", sent: "Thank you. We have received your message.", sendError: "The message could not be sent. Please try again later.", accept: "I have read the privacy policy and agree to my data being used to reply to me.",
  cookiePrefs: "Cookie preferences", cookieTitle: "Your privacy", cookieText: "We use first- and third-party cookies to measure usage and show advertising. You can accept, reject or choose.",
  acceptAll: "Accept all", rejectAll: "Reject all", configure: "Choose", save: "Save choices", analytics: "Measurement", ads: "Advertising", image: "Image", aiImage: "AI-generated image",
  slugs: { about: "about", contact: "contact" }, about: "About us", contact: "Contact", empty: "No articles published yet.",
};
const pt: UI = {
  home: "Início", latest: "Últimos artigos", featured: "Destaque", readMore: "Ler mais", related: "Artigos relacionados", faq: "Perguntas frequentes", sources: "Fontes consultadas",
  updated: "Atualizado em", published: "Publicado em", by: "Por", minutes: "min de leitura", toc: "Neste artigo", ad: "Publicidade", categories: "Categorias",
  notFound: "Página não encontrada", notFoundText: "A página que procura não existe ou mudou de endereço.", backHome: "Voltar ao início", menu: "Menu", skip: "Saltar para o conteúdo",
  name: "Nome", email: "Email", message: "Mensagem", send: "Enviar mensagem", sent: "Obrigado. Recebemos a sua mensagem.", sendError: "Não foi possível enviar. Tente novamente mais tarde.", accept: "Li a política de privacidade e aceito que os meus dados sejam usados para me responder.",
  cookiePrefs: "Preferências de cookies", cookieTitle: "A sua privacidade", cookieText: "Usamos cookies próprios e de terceiros para medir a utilização e mostrar publicidade. Pode aceitar, rejeitar ou escolher.",
  acceptAll: "Aceitar todos", rejectAll: "Rejeitar todos", configure: "Configurar", save: "Guardar escolha", analytics: "Medição", ads: "Publicidade", image: "Imagem", aiImage: "Imagem gerada com inteligência artificial",
  slugs: { about: "sobre-nos", contact: "contacto" }, about: "Sobre nós", contact: "Contacto", empty: "Ainda não há artigos publicados.",
};
const fr: UI = {
  home: "Accueil", latest: "Derniers articles", featured: "À la une", readMore: "Lire la suite", related: "Articles liés", faq: "Questions fréquentes", sources: "Sources consultées",
  updated: "Mis à jour le", published: "Publié le", by: "Par", minutes: "min de lecture", toc: "Dans cet article", ad: "Publicité", categories: "Catégories",
  notFound: "Page introuvable", notFoundText: "La page recherchée n'existe pas ou a changé d'adresse.", backHome: "Retour à l'accueil", menu: "Menu", skip: "Aller au contenu",
  name: "Nom", email: "E-mail", message: "Message", send: "Envoyer", sent: "Merci. Nous avons bien reçu votre message.", sendError: "L'envoi a échoué. Réessayez plus tard.", accept: "J'ai lu la politique de confidentialité et j'accepte que mes données servent à me répondre.",
  cookiePrefs: "Préférences de cookies", cookieTitle: "Votre vie privée", cookieText: "Nous utilisons des cookies propres et tiers pour mesurer l'usage et afficher de la publicité. Vous pouvez accepter, refuser ou choisir.",
  acceptAll: "Tout accepter", rejectAll: "Tout refuser", configure: "Choisir", save: "Enregistrer", analytics: "Mesure", ads: "Publicité", image: "Image", aiImage: "Image générée par intelligence artificielle",
  slugs: { about: "a-propos", contact: "contact" }, about: "À propos", contact: "Contact", empty: "Aucun article publié pour le moment.",
};
const de: UI = {
  home: "Startseite", latest: "Neueste Artikel", featured: "Empfohlen", readMore: "Weiterlesen", related: "Ähnliche Artikel", faq: "Häufige Fragen", sources: "Quellen",
  updated: "Aktualisiert am", published: "Veröffentlicht am", by: "Von", minutes: "Min. Lesezeit", toc: "In diesem Artikel", ad: "Anzeige", categories: "Kategorien",
  notFound: "Seite nicht gefunden", notFoundText: "Die gesuchte Seite existiert nicht oder ist umgezogen.", backHome: "Zur Startseite", menu: "Menü", skip: "Zum Inhalt springen",
  name: "Name", email: "E-Mail", message: "Nachricht", send: "Nachricht senden", sent: "Danke. Wir haben Ihre Nachricht erhalten.", sendError: "Senden fehlgeschlagen. Bitte später erneut versuchen.", accept: "Ich habe die Datenschutzerklärung gelesen und bin mit der Verwendung meiner Daten zur Beantwortung einverstanden.",
  cookiePrefs: "Cookie-Einstellungen", cookieTitle: "Ihre Privatsphäre", cookieText: "Wir verwenden eigene Cookies und Cookies Dritter zur Messung und für Werbung. Sie können zustimmen, ablehnen oder auswählen.",
  acceptAll: "Alle akzeptieren", rejectAll: "Alle ablehnen", configure: "Auswählen", save: "Auswahl speichern", analytics: "Messung", ads: "Werbung", image: "Bild", aiImage: "Mit künstlicher Intelligenz erstelltes Bild",
  slugs: { about: "ueber-uns", contact: "kontakt" }, about: "Über uns", contact: "Kontakt", empty: "Noch keine Artikel veröffentlicht.",
};
const it: UI = {
  home: "Home", latest: "Ultimi articoli", featured: "In evidenza", readMore: "Leggi di più", related: "Articoli correlati", faq: "Domande frequenti", sources: "Fonti consultate",
  updated: "Aggiornato il", published: "Pubblicato il", by: "Di", minutes: "min di lettura", toc: "In questo articolo", ad: "Pubblicità", categories: "Categorie",
  notFound: "Pagina non trovata", notFoundText: "La pagina che cerchi non esiste o ha cambiato indirizzo.", backHome: "Torna alla home", menu: "Menu", skip: "Vai al contenuto",
  name: "Nome", email: "Email", message: "Messaggio", send: "Invia messaggio", sent: "Grazie. Abbiamo ricevuto il tuo messaggio.", sendError: "Invio non riuscito. Riprova più tardi.", accept: "Ho letto l'informativa sulla privacy e accetto l'uso dei miei dati per ricevere risposta.",
  cookiePrefs: "Preferenze cookie", cookieTitle: "La tua privacy", cookieText: "Usiamo cookie propri e di terze parti per misurare l'uso e mostrare pubblicità. Puoi accettare, rifiutare o scegliere.",
  acceptAll: "Accetta tutti", rejectAll: "Rifiuta tutti", configure: "Scegli", save: "Salva la scelta", analytics: "Misurazione", ads: "Pubblicità", image: "Immagine", aiImage: "Immagine generata con intelligenza artificiale",
  slugs: { about: "chi-siamo", contact: "contatti" }, about: "Chi siamo", contact: "Contatti", empty: "Nessun articolo pubblicato.",
};
export type SiteUI = UI;
export const siteUI = (lang: string): UI => ({ es, en, pt, fr, de, it })[lang] ?? en;
