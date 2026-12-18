// Tani próg przebiegu publikacji (Tryb 1, polecenie Macieja 18.12.2026: „po co to robić?”): czy jest w ogóle co robić?
// Użycie (pierwszy krok Trybu 1, przed czytaniem reszty instrukcji):
//   node tools/czy-publikacja.mjs            wypisuje TAK albo NIE; przy NIE sam zapisuje cichy ślad w panelu KMZ
//   node tools/czy-publikacja.mjs --bez-sladu   tylko TAK/NIE (bez zapisu)
// TAK: w kolejce jest post `planned`, którego pora przyszła (dzień dzisiejszy najwyżej 30 minut do przodu albo zaległy z
// poprzednich dni, jak w run.mjs), albo w panelu czeka reakcja właściciela, albo nie da się tego sprawdzić (błąd = pełny tryb).
// NIE: nic z tego. Wtedy ślad idzie jako `biuro.mjs publikacja cicho` (status ok w bazie, żeby lampka „przebieg się odbył”
// widziała przebieg), a odpowiedź kończy się jednym zdaniem.
import "./siec.mjs";
import { execFileSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OKNO_MIN = 30;
const ADRES_REAKCJI = "https://mnpjvkieetcrqzswxwqt.supabase.co/functions/v1/panel?instagram_reakcje";

const minuty = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const dni = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** Czysta decyzja: posty z kolejki, teraz = {date, time} czasu polskiego, liczba reakcji z panelu (null = nieznana). */
export function czyPublikacja(posty, teraz, reakcje = 0) {
  if (reakcje === null || reakcje > 0) return { tak: true, powod: reakcje === null ? "panel niedostępny" : `reakcje z panelu: ${reakcje}` };
  for (const p of posty) {
    if (p.status !== "planned") continue;
    const wiek = dni(p.date, teraz.date);
    if (wiek > 0) return { tak: true, powod: `zaległy post ${p.id}` };
    if (wiek === 0 && minuty(p.time ?? "00:00") <= minuty(teraz.time) + OKNO_MIN) return { tak: true, powod: `post ${p.id} na ${p.time}` };
  }
  return { tak: false, powod: "w kolejce nie ma posta na tę godzinę" };
}

/** Najbliższy post `planned` po teraz (do zdania śladu) albo null. */
export function nastepny(posty, teraz) {
  return posty
    .filter((p) => p.status === "planned" && `${p.date} ${p.time ?? "00:00"}` > `${teraz.date} ${teraz.time}`)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0] ?? null;
}

export function zdanieSladu(posty, teraz) {
  const n = nastepny(posty, teraz);
  return `${teraz.date} ${teraz.time}: bez posta na tę godzinę, bez reakcji z panelu.${n ? ` Następny: ${n.date} ${n.time ?? ""} ${n.rubric ?? n.id}.` : " Kolejka pusta."}`.replace(/\s+/g, " ");
}

function warsawNow() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

async function reakcjeZPanelu() {
  if (!process.env.KMZ_WARSZAWA_SEKRET) return null;
  try {
    const r = await fetch(ADRES_REAKCJI, { headers: { "x-kmz-warszawa": process.env.KMZ_WARSZAWA_SEKRET }, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) return null;
    const d = await r.json().catch(() => null);
    return Array.isArray(d?.reakcje) ? d.reakcje.length : null;
  } catch {
    return null;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const queue = path.join(ROOT, "queue");
  const posty = await Promise.all((await readdir(queue)).filter((f) => f.endsWith(".json")).map(async (f) => JSON.parse(await readFile(path.join(queue, f), "utf8"))));
  const teraz = warsawNow();
  const w = czyPublikacja(posty, teraz, await reakcjeZPanelu());
  if (w.tak) {
    console.log(`TAK (${w.powod}). Dalej pełny Tryb 1.`);
  } else {
    console.log(`NIE (${w.powod}).`);
    if (!process.argv.includes("--bez-sladu")) {
      try {
        console.log(execFileSync("node", [path.join(ROOT, "tools", "biuro.mjs"), "publikacja", "cicho", zdanieSladu(posty, teraz)], { encoding: "utf8" }).trim());
      } catch (e) {
        console.log(`Cichy ślad nie zapisany (${String(e.message).slice(0, 100)}). Zgłoś to jako blad.`);
      }
    }
    console.log("Koniec przebiegu: bez reszty instrukcji, bez researchu. Odpowiedz jednym zdaniem: „Bez posta o tej godzinie.”");
  }
}
