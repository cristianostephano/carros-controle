import test from "node:test";
import assert from "node:assert/strict";
import { classifyTrip } from "../src/lib/classification/classifyTrip";
import { marginLabel } from "../src/lib/classification/margin";
import { generateMonthlyCyclePeriod, rhDeliveryDate } from "../src/lib/periods";
import { isBusinessDay, isNationalHoliday, nextBusinessDayOnOrAfter } from "../src/lib/holidays";
import { formatHora, parseHora } from "../src/lib/config/regras";

const d = (iso: string) => new Date(`${iso}Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);
const noHolidays = new Map();
const holidays = new Map<string, { type: "FOLGA" | "DIA_UTIL_ESPECIAL"; name: string; customWindow: null }>([
  ["2026-11-20", { type: "FOLGA", name: "Consciência Negra", customWindow: null }],
  ["2026-11-28", { type: "DIA_UTIL_ESPECIAL", name: "Sábado útil", customWindow: null }],
]);

test("dia útil inteiro dentro de 06h-20h é profissional", () => {
  const r = classifyTrip(d("2026-11-09T07:00:00"), d("2026-11-09T09:00:00"), noHolidays);
  assert.equal(r.classification, "PROFISSIONAL");
});

test("dia útil começando antes das 06h ou terminando depois das 20h é pessoal", () => {
  assert.equal(classifyTrip(d("2026-11-09T05:50:00"), d("2026-11-09T06:30:00"), noHolidays).classification, "PESSOAL");
  assert.equal(classifyTrip(d("2026-11-09T19:50:00"), d("2026-11-09T20:30:00"), noHolidays).classification, "PESSOAL");
  assert.equal(classifyTrip(d("2026-11-09T22:30:00"), d("2026-11-09T22:50:00"), noHolidays).classification, "PESSOAL");
});

test("viagem que atravessa a meia-noite é pessoal", () => {
  const r = classifyTrip(d("2026-11-09T23:56:00"), d("2026-11-10T00:05:00"), noHolidays);
  assert.equal(r.classification, "PESSOAL");
  assert.match(r.reason, /meia-noite/);
});

test("fim de semana e feriado são pessoais em qualquer horário", () => {
  assert.equal(classifyTrip(d("2026-11-07T10:00:00"), d("2026-11-07T11:00:00"), noHolidays).classification, "PESSOAL");
  assert.equal(classifyTrip(d("2026-11-20T10:00:00"), d("2026-11-20T11:00:00"), holidays).classification, "PESSOAL");
});

test("sábado cadastrado como dia útil especial segue o horário de trabalho", () => {
  assert.equal(classifyTrip(d("2026-11-28T10:00:00"), d("2026-11-28T11:00:00"), holidays).classification, "PROFISSIONAL");
});

test("margem de segurança só vale para viagem profissional que toca 06h-08h ou 18h-20h", () => {
  const base = { autoClassification: "PROFISSIONAL" };
  assert.match(marginLabel({ ...base, startDateTime: d("2026-11-09T06:36:00"), endDateTime: d("2026-11-09T07:42:00") }) ?? "", /Antes do expediente \(06h–08h\)/);
  assert.match(marginLabel({ ...base, startDateTime: d("2026-11-09T18:08:00"), endDateTime: d("2026-11-09T18:20:00") }) ?? "", /Depois do expediente \(18h–20h\)/);
  assert.equal(marginLabel({ ...base, startDateTime: d("2026-11-09T09:00:00"), endDateTime: d("2026-11-09T10:00:00") }), null);
  assert.equal(marginLabel({ autoClassification: "PESSOAL", startDateTime: d("2026-11-07T06:36:00"), endDateTime: d("2026-11-07T07:00:00") }), null);
});

test("na sexta-feira a margem da tarde começa às 17h (17h-20h); nos outros dias continua 18h-20h", () => {
  const base = { autoClassification: "PROFISSIONAL" };
  // 2026-11-13 é sexta; 2026-11-12 é quinta
  assert.match(marginLabel({ ...base, startDateTime: d("2026-11-13T17:10:00"), endDateTime: d("2026-11-13T17:40:00") }) ?? "", /Depois do expediente [(]17h–20h[)]/);
  assert.equal(marginLabel({ ...base, startDateTime: d("2026-11-13T15:00:00"), endDateTime: d("2026-11-13T16:50:00") }), null);
  assert.equal(marginLabel({ ...base, startDateTime: d("2026-11-12T17:10:00"), endDateTime: d("2026-11-12T17:40:00") }), null);
  assert.match(marginLabel({ ...base, startDateTime: d("2026-11-12T18:10:00"), endDateTime: d("2026-11-12T18:40:00") }) ?? "", /[(]18h–20h[)]/);
});

test("ciclo mensal vai do dia 21 ao dia 20, com prazo no dia 22", () => {
  const c = generateMonthlyCyclePeriod(2026, 11);
  assert.equal(c.label, "21/10 a 20/11/2026");
  assert.equal(iso(c.startDate), "2026-10-21");
  assert.equal(iso(c.endDate), "2026-11-20");
  assert.equal(iso(c.responseDeadline), "2026-11-22");
});

test("ciclo de janeiro começa em dezembro do ano anterior", () => {
  assert.equal(generateMonthlyCyclePeriod(2027, 1).label, "21/12/2026 a 20/01/2027");
});

test("entrega ao RH vai para o próximo dia útil quando o dia 23 cai em fim de semana", () => {
  assert.equal(iso(rhDeliveryDate(generateMonthlyCyclePeriod(2026, 11).responseDeadline)), "2026-11-23");
  assert.equal(iso(rhDeliveryDate(generateMonthlyCyclePeriod(2027, 1).responseDeadline)), "2027-01-25");
});

test("feriados nacionais contam como dia sem expediente; Carnaval não", () => {
  // O sistema sempre trata datas ao meio-dia (UTC) para o dia não "virar" no fuso do Brasil.
  const noon = (day: string) => d(`${day}T12:00:00`);
  assert.equal(isNationalHoliday(noon("2026-11-20")), true);
  assert.equal(isNationalHoliday(noon("2026-04-03")), true);
  assert.equal(isNationalHoliday(noon("2026-02-17")), false);
  assert.equal(isBusinessDay(noon("2026-11-21")), false);
  assert.equal(iso(nextBusinessDayOnOrAfter(noon("2026-11-20"))), "2026-11-23");
});

test("arquivo de regras: horas inválidas dão erro claro", () => {
  assert.equal(parseHora("06:30", "x"), 390);
  assert.throws(() => parseHora("25:00", "horario_trabalho.inicio"), /horario_trabalho\.inicio/);
  assert.throws(() => parseHora("6h", "x"), /HH:MM/);
  assert.equal(formatHora(360), "06h");
  assert.equal(formatHora(390), "06h30");
});
