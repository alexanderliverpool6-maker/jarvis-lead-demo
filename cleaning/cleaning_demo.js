"use strict";
/**
 * JARVIS Cleaning Pilot – deterministic, offline, fictional-data-only demo.
 * No external API, automatic sending, storage, or AI provider.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document !== "undefined") api.mount(document);
})(typeof globalThis === "undefined" ? this : globalThis, function () {
  const MAX = 2000;
  const TYPES = Object.freeze([
    ["flyttstädning", /flyttstäd(?:ning)?|flyttstäda|flyttstädning/i],
    ["hemstädning", /hemstäd(?:ning)?|hemstädning|städhjälp/i],
    ["kontorsstädning", /kontorsstäd(?:ning)?|kontor(?:s)?städ/i],
    ["storstädning", /storstäd(?:ning)?/i],
    ["fönsterputs", /fönsterputs(?:ning)?|putsa fönster/i]
  ]);
  const SAMPLES = Object.freeze([
    "Hej! Vi skulle vilja boka flyttstädning av en lägenhet på 75 kvm i Göteborg den 20 januari. Kan ni lämna offert?",
    "Hej! Vi behöver hemstädning av 110 m2 i Borås. Vad behöver ni veta för att kunna ge pris?",
    "Hej! Vårt kontor behöver kontorsstädning. Vi vet ännu inte datum eller yta. Hur går vi vidare?"
  ]);
  const escapeLine = s => String(s).replace(/[\r\n]+/g, " ").trim();

  function analyze(raw) {
    if (typeof raw !== "string" || !raw.trim() || raw.length > MAX) {
      throw new Error("Ange en fiktiv förfrågan på högst 2 000 tecken.");
    }
    const input = raw.trim();
    const found = TYPES.filter(([, rx]) => rx.test(input)).map(([label]) => label);
    const surface = input.match(/\b(\d{1,4})\s*(?:kvm|m2|m²)\b/i);
    const area = surface && Number(surface[1]) > 0 && Number(surface[1]) <= 2000 ? Number(surface[1]) : null;
    const knownPlaces = ["Göteborg","Borås","Mölndal","Kungälv","Partille","Kungsbacka","Alingsås","Lerum","Trollhättan","Uddevalla"];
    const location = knownPlaces.find(city => new RegExp("\\b" + city + "\\b", "i").test(input)) || null;
    const date = input.match(/\b(\d{1,2})\s+(januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december)(?:\s+(\d{4}))?\b/i);
    const months = ["januari","februari","mars","april","maj","juni","juli","augusti","september","oktober","november","december"];
    let when = null;
    if (date) {
      const day = Number(date[1]);
      const month = months.indexOf(date[2].toLocaleLowerCase("sv-SE")) + 1;
      const year = date[3] ? Number(date[3]) : null;
      const daysInMonth = [31, (year !== null && year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 29 : 28,
        31,30,31,30,31,31,30,31,30,31][month - 1];
      // Without a year, reject February 29 rather than assume a leap year.
      if (month >= 1 && day >= 1 && day <= daysInMonth) when = escapeLine(date[0]);
    }
    const missing = [];
    if (!found.length) missing.push("Vilken typ av städning gäller det?");
    if (found.length > 1) missing.push("Ni nämner flera städtjänster. Vilken eller vilka av dem vill ni ha offert för?");
    if (!area) missing.push("Hur stor yta gäller förfrågan (ungefärligt antal kvm)?");
    if (!location) missing.push("På vilken ort ska städningen utföras?");
    if (!when) missing.push("Vilket datum eller vilken period önskar ni?");
    return {
      service: found.length === 1 ? found[0] : null,
      multipleServices: found.length > 1 ? found : [],
      areaSqm: area,
      location,
      requestedDateText: when,
      questions: missing,
      requiresHumanReview: true,
      priceQuoted: false,
      simulated: true
    };
  }

  function draft(result) {
    if (!result || typeof result !== "object" || !Array.isArray(result.questions) || result.simulated !== true) {
      throw new Error("Ogiltigt testunderlag.");
    }
    const descriptor = result.service ? " om " + result.service : "";
    const base = [
      "Hej!",
      "",
      "Tack för er förfrågan" + descriptor + ".",
      "För att kunna återkomma med ett korrekt offertunderlag behöver vi kontrollera följande:"
    ];
    const questions = result.questions.length
      ? result.questions.map((q,i) => (i + 1) + ". " + q)
      : ["Vi har noterat den information ni lämnat och återkommer efter manuell granskning."];
    return [...base, "", ...questions, "", "Detta är ett förslag som måste granskas och anpassas innan något skickas.", "", "Vänliga hälsningar,", "[Företagets namn]"].join("\n");
  }

  function mount(doc) {
    const input = doc.getElementById("request");
    if (!input) return;
    const select = doc.getElementById("samples");
    const result = doc.getElementById("result");
    const reply = doc.getElementById("reply");
    const notice = doc.getElementById("notice");
    const action = doc.getElementById("analyze");
    const copy = doc.getElementById("copy");
    const reset = doc.getElementById("reset");
    if (![select, result, reply, notice, action, copy, reset].every(Boolean)) return;

    const field = (label, value) => {
      const row = doc.createElement("div");
      row.className = "field";
      const strong = doc.createElement("strong");
      strong.textContent = label;
      const span = doc.createElement("span");
      span.textContent = value == null ? "Saknas/ej identifierat" : String(value);
      row.append(strong, span);
      return row;
    };
    let current = null;
    for (let i=0;i<SAMPLES.length;i++) {
      const option = doc.createElement("option");
      option.value = String(i);
      option.textContent = "Fiktivt exempel " + (i + 1);
      select.append(option);
    }
    select.addEventListener("change", () => {
      if (select.value !== "") input.value = SAMPLES[Number(select.value)];
      result.replaceChildren();
      reply.value = "";
      current = null;
      copy.disabled = true;
      notice.textContent = "Förfrågan laddad. Klicka på Analysera.";
    });
    action.addEventListener("click", () => {
      try {
        current = analyze(input.value);
        result.replaceChildren(
          field("Typ av städning", current.service || (current.multipleServices.length ? "Flera typer – behöver förtydligas" : null)),
          field("Yta", current.areaSqm == null ? null : current.areaSqm + " kvm"),
          field("Ort", current.location),
          field("Datum", current.requestedDateText),
          field("Saknade uppgifter", current.questions.length ? current.questions.join(" • ") : "Inga enligt demonstrationsreglerna")
        );
        reply.value = draft(current);
        copy.disabled = false;
        notice.textContent = "Förslag skapat lokalt. Ingen AI har använts och inget har skickats.";
      } catch(e) {
        current = null;
        copy.disabled = true;
        result.replaceChildren();
        reply.value = "";
        notice.textContent = e.message;
      }
    });
    copy.addEventListener("click", async () => {
      if (!current) return;
      // Use explicit user gesture. Clipboard is optional and may be denied.
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error("Clipboard unavailable");
        await navigator.clipboard.writeText(reply.value);
        notice.textContent = "Texten kopierad. Granska den innan eventuell användning.";
      } catch (_) {
        reply.focus();
        reply.select();
        notice.textContent = "Markera och kopiera texten manuellt. Inget har skickats.";
      }
    });
    reset.addEventListener("click", () => {
      input.value = "";
      select.value = "";
      result.replaceChildren();
      reply.value = "";
      current = null;
      copy.disabled = true;
      notice.textContent = "Rensat. Inget sparas eller skickas.";
    });
    select.value = "0";
    input.value = SAMPLES[0];
    notice.textContent = "Fiktiva exempel är förvalda. Klicka på Analysera.";
  }
  return { analyze, draft, SAMPLES, MAX, mount };
});
