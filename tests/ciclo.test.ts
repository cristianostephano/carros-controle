import test from "node:test";
import assert from "node:assert/strict";
import { cicloDaData } from "../src/lib/import/importacaoDiaria";
import { generateMonthlyCyclePeriod } from "../src/lib/periods";

const d = (iso: string) => new Date(`${iso}T12:00:00Z`);

test("a data cai no ciclo certo (21 a 20)", () => {
  assert.deepEqual(cicloDaData(d("2026-12-09")), { ano: 2026, mes: 12 }); // 21/11 a 20/12
  assert.deepEqual(cicloDaData(d("2026-12-20")), { ano: 2026, mes: 12 });
  assert.deepEqual(cicloDaData(d("2026-12-21")), { ano: 2027, mes: 1 }); // vira de ano
  assert.deepEqual(cicloDaData(d("2026-11-21")), { ano: 2026, mes: 12 });
  assert.deepEqual(cicloDaData(d("2026-11-20")), { ano: 2026, mes: 11 });
});

test("o ciclo calculado contém a própria data", () => {
  for (const iso of ["2026-01-01", "2026-03-21", "2026-06-20", "2026-12-31", "2027-01-20"]) {
    const { ano, mes } = cicloDaData(d(iso));
    const c = generateMonthlyCyclePeriod(ano, mes);
    assert.ok(d(iso) >= new Date(c.startDate.getTime() - 12 * 3600e3), `${iso} depois do início`);
    assert.ok(d(iso) <= new Date(c.endDate.getTime() + 12 * 3600e3), `${iso} antes do fim`);
  }
});
