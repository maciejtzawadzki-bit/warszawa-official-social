// Uruchomienie: node --test tools/*.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { czyPublikacja, nastepny, zdanieSladu } from "./czy-publikacja.mjs";

const p = (id, date, time, status = "planned", rubric = "Rubryka") => ({ id, date, time, status, rubric });
const teraz = { date: "2026-12-18", time: "11:06" };

test("nic na tę godzinę i bez reakcji: NIE", () => {
  const posty = [p("a", "2026-12-21", "11:00"), p("b", "2026-12-17", "18:00", "published")];
  assert.equal(czyPublikacja(posty, teraz, 0).tak, false);
});
test("post na tę godzinę albo w oknie 30 minut: TAK", () => {
  assert.equal(czyPublikacja([p("a", "2026-12-18", "11:00")], teraz, 0).tak, true);
  assert.equal(czyPublikacja([p("a", "2026-12-18", "11:30")], teraz, 0).tak, true);
  assert.equal(czyPublikacja([p("a", "2026-12-18", "18:00")], teraz, 0).tak, false);
});
test("zaległy post z poprzedniego dnia: TAK; wstrzymany albo opublikowany nie liczy się", () => {
  assert.equal(czyPublikacja([p("a", "2026-12-17", "18:00")], teraz, 0).tak, true);
  assert.equal(czyPublikacja([p("a", "2026-12-18", "11:00", "vetoed"), p("b", "2026-12-18", "11:00", "published")], teraz, 0).tak, false);
});
test("reakcja z panelu albo niedostępny panel: TAK (pełny tryb)", () => {
  assert.equal(czyPublikacja([], teraz, 2).tak, true);
  assert.equal(czyPublikacja([], teraz, null).tak, true);
});
test("następny post i zdanie śladu", () => {
  const posty = [p("a", "2026-12-21", "11:00", "planned", "Za darmo"), p("b", "2026-12-22", "11:00")];
  assert.equal(nastepny(posty, teraz).id, "a");
  assert.match(zdanieSladu(posty, teraz), /bez posta.*Następny: 2026-12-21 11:00 Za darmo/);
  assert.match(zdanieSladu([], teraz), /Kolejka pusta/);
});
