import { describe, expect, it } from "vitest";
import { checkSheet, parseCsv, readDate, toCsv } from "./csv";

const units = Array.from({ length: 50 }, (_, i) => ({ id: `u${i}`, block: "Cedar", name: String(101 + i) }));
const context = { type: "gated_community" as const, units, today: "2026-12-23" };
const head = "name,block,flat,type,end_date\n";

describe("reading a spreadsheet", () => {
  it("handles quotes, commas, line breaks, Excel's mark and its line endings", () => {
    expect(parseCsv('\uFEFFname,flat\r\n"Rao, S. ""Bunty""",101\r\n"two\r\nlines",102')).toEqual([["name", "flat"], ['Rao, S. "Bunty"', "101"], ["two\nlines", "102"]]);
    expect(parseCsv("name;flat\nAsha;101")[1]).toEqual(["Asha", "101"]);
  });

  it("flags exactly the three bad rows among fifty", () => {
    const rows = units.map((unit, i) => `Person ${i},Cedar,${unit.name},${i % 2 ? "Owner" : "tenant"},${i % 2 ? "" : "2027-06-30"}`);
    rows[4] = "Person 4,Cedar,999,tenant,";
    rows[17] = ",Cedar,118,owner,";
    rows[40] = "Person 40,Cedar,141,lodger,31/02/2027";
    const sheet = checkSheet(head + rows.join("\r\n") + "\r\n\r\n", context);
    if (!sheet.ok) throw new Error(sheet.error);
    expect(sheet.rows).toHaveLength(50);
    expect(sheet.rows.filter((row) => row.errors.length).map((row) => row.line)).toEqual([6, 19, 42]);
    expect(sheet.rows[40].errors).toHaveLength(2);
    expect(sheet.rows.filter((row) => row.clean)).toHaveLength(47);
    expect(sheet.rows[0].clean).toEqual({ name: "Person 0", unit: "u0", residency: "tenant", stayEndsOn: "2027-06-30" });
  });

  it("notices a repeated person, but lets two people share a flat", () => {
    const sheet = checkSheet(`${head}Asha,cedar,101,tenant,\nRavi,Cedar,101,tenant,\nASHA,Cedar,101,tenant,`, context);
    expect(sheet.ok && sheet.rows.map((row) => row.errors.length)).toEqual([0, 0, 1]);
  });

  it("asks for missing columns by name", () => {
    expect(checkSheet("name,flat\nAsha,101", context)).toMatchObject({ ok: false, error: expect.stringContaining("block, type") });
    expect(checkSheet(head, context).ok).toBe(false);
  });

  it("takes rooms and students in a hostel, and never an owner", () => {
    const hostel = { ...context, type: "hostel" as const };
    const sheet = checkSheet("Name,Block,Room\nAsha,Cedar,101", hostel);
    expect(sheet.ok && sheet.rows[0].clean?.residency).toBe("student");
    const wrong = checkSheet(`${head}Asha,Cedar,101,owner,`, hostel);
    expect(wrong.ok && wrong.rows[0].errors).toHaveLength(1);
  });
});

it.each([["2027-03-31", "2027-03-31"], ["31/3/2027", "2027-03-31"], ["31-03-2027", "2027-03-31"], ["29/02/2027", null], ["soon", null], ["13/13/2027", null]])("reads the date %s", (text, date) => {
  expect(readDate(text)).toBe(date);
});

it("writes cells that no spreadsheet will run", () => {
  expect(toCsv([["=1+1", "+91", "-x", "@y", 'a,"b"']])).toBe("\uFEFF'=1+1,'+91,'-x,'@y,\"a,\"\"b\"\"\"\r\n");
});
