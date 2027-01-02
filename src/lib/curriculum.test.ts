// Ported from the extension's curriculum.test.js (node assert) to vitest.
import { expect, test } from "vitest";
import { UPLB_CATALOG } from "./catalog.ts";
import {
  countCompletedGE,
  detectTrack,
  getFreeElectiveUnits,
  getPlannerCourses,
  getProgramDataQuality,
  trackCourses,
  genericRequirementCourses,
  getCompletedRequirementSlotCodes,
  isGECourse,
  isNonGwaCourseCode,
  programCourses,
  unlockedBy,
  UPLB_PROGRAMS,
} from "./curriculum.ts";

test("GE and non-GWA detection", () => {
  expect(isGECourse("ARTS 1", "Critical Perspectives in the Arts")).toBe(true);
  expect(isGECourse("GE 1", "General Education")).toBe(true);
  expect(isGECourse("CMSC 12", "Foundations of Computer Science")).toBe(false);
  expect(isNonGwaCourseCode("HK 11")).toBe(true);
  expect(isNonGwaCourseCode("NSTP 1")).toBe(true);
  expect(isNonGwaCourseCode("ARTS 1")).toBe(false);
  // Word boundary: PE 1 is out of the GWA, PEd majors are in.
  expect(isNonGwaCourseCode("PE 1")).toBe(true);
  expect(isNonGwaCourseCode("PED 91")).toBe(false);
});

const completed = [
  { code: "ARTS 1", title: "Critical Perspectives in the Arts" },
  { code: "COMM 10", title: "Critical Perspectives in Communication" },
  { code: "HK 11", title: "Human Kinetics" },
  { code: "NSTP 1", title: "National Service Training Program I" },
];

test("generic requirement slots fill from completed courses", () => {
  expect(countCompletedGE(completed)).toBe(2);

  const bscsSlots = genericRequirementCourses(UPLB_PROGRAMS.BSCS);
  expect(bscsSlots.filter((c) => c.genericRequirement === "ge")).toHaveLength(
    3,
  );
  expect(
    UPLB_PROGRAMS.BSCS.majorCourses
      .filter((c) =>
        ["ETHICS 1", "STS 1", "ARTS 1", "KAS 1", "PI 10", "COMM 10"].includes(c.code),
      )
      .map((c) => c.code),
  ).toEqual(["ETHICS 1", "STS 1", "ARTS 1", "KAS 1", "PI 10", "COMM 10"]);
  expect(bscsSlots.filter((c) => c.genericRequirement === "hk")).toHaveLength(
    4,
  );
  expect(bscsSlots.filter((c) => c.genericRequirement === "nstp")).toHaveLength(
    2,
  );

  const done = getCompletedRequirementSlotCodes(completed, UPLB_PROGRAMS.BSCS);
  expect(done.has("GE 1")).toBe(false);
  expect(done.has("GE 2")).toBe(false);
  expect(done.has("GE 3")).toBe(false);
  expect(done.has("HK 11")).toBe(true);
  expect(done.has("HK 12")).toBe(false);
  expect(done.has("NSTP 1")).toBe(true);
  expect(done.has("NSTP 2")).toBe(false);

  const oneListedGE = {
    geCoursesRequired: 2,
    majorCourses: [
      { code: "ARTS 1", title: "Critical Perspectives in the Arts", units: 3 },
    ],
  };
  const listedOnly = getCompletedRequirementSlotCodes(
    [{ code: "ARTS 1", title: "Critical Perspectives in the Arts" }],
    oneListedGE,
  );
  expect(Array.from(listedOnly)).toEqual([]);
});

test("all 35 programs ship with a checklist, one of them coming soon", () => {
  const programs = Object.values(UPLB_PROGRAMS);
  expect(programs).toHaveLength(35);
  programs.forEach((p) => expect(p.majorCourses.length).toBeGreaterThan(0));
  expect(
    programs
      .filter((p) => !p.available)
      .map((p) => p.code)
      .sort(),
  ).toEqual([]);
});

test("tracks: SP or thesis, never both, with track-sized free electives", () => {
  const BSCS = UPLB_PROGRAMS.BSCS;
  const codes = (list: { code: string }[]) => list.map((c) => c.code);
  const feUnits = (list: { genericRequirement?: string; units?: number }[]) =>
    list
      .filter((c) => c.genericRequirement === "elective")
      .reduce((s, c) => s + (c.units || 0), 0);
  const sp = getPlannerCourses(BSCS, "sp");
  expect(codes(sp)).toContain("CMSC 190");
  expect(codes(sp)).not.toContain("CMSC 200");
  expect(feUnits(sp)).toBe(18);
  const thesis = getPlannerCourses(BSCS, "thesis");
  expect(codes(thesis)).toContain("CMSC 200");
  expect(codes(thesis)).not.toContain("CMSC 190");
  expect(feUnits(thesis)).toBe(15);
  expect(codes(trackCourses(BSCS, undefined))).toContain("CMSC 190");
  expect(getFreeElectiveUnits(BSCS, "thesis")).toBe(15);
  // Zero free elective units stay zero (BSAAE thesis).
  expect(getFreeElectiveUnits(UPLB_PROGRAMS.BSAAE, "thesis")).toBe(0);

  expect(detectTrack(BSCS, [{ courseCode: "CMSC 200", grade: null }])).toBe(
    "thesis",
  );
  expect(detectTrack(BSCS, [{ code: "CMSC 190", grade: "" }])).toBe("sp");
  expect(
    detectTrack(BSCS, [{ courseCode: "CMSC 200", grade: "DRP" }]),
  ).toBeNull();
  expect(
    detectTrack(BSCS, [{ courseCode: "CMSC 12", grade: "1.00" }]),
  ).toBeNull();
  expect(detectTrack(UPLB_PROGRAMS.BSAAE, [{ code: "AAE 200A" }])).toBe("mfp");
});

test("data quality for the rough guide notice", () => {
  expect(getProgramDataQuality("BSCS")).toEqual({ confident: true, reasons: [] });
  expect(getProgramDataQuality("BAPHILO").confident).toBe(true);
  UPLB_PROGRAMS.SOON = { ...UPLB_PROGRAMS.BSCS, available: false };
  expect(getProgramDataQuality("SOON").confident).toBe(false);
  delete UPLB_PROGRAMS.SOON;
  expect(getProgramDataQuality("NOPE").confident).toBe(false);
});

test("programCourses lists each program's courses without slot rows", () => {
  const all = programCourses();
  expect(Object.keys(all)).toEqual(Object.keys(UPLB_PROGRAMS));
  expect(all.BSCS.name).toBe(UPLB_PROGRAMS.BSCS.name);
  expect(all.BSCS.courses).toContain("CMSC 190");
  expect(all.BSCS.courses.some((c) => /\(\d+\)$|^(MAJ|GE|FE|HK|NSTP) \d+$/.test(c))).toBe(false);
  expect(all.BSMATH.electives).toContain("MATH");
  expect(all.BSECON.specializations.development.courses).toContain("ECON 134");
});

test("a newer AMIS record with no requisites keeps the older ones", () => {
  expect(UPLB_CATALOG["PHYS 72"].pre).toEqual([["PHYS 71"]]);
});

test("BS Accountancy follows the CEM plan of study prerequisites", () => {
  const pre = (code: string) =>
    UPLB_PROGRAMS.BSACCT.majorCourses.find((c) => c.code === code)?.prereqs;
  expect(pre("BA 114.2")).toEqual(["BA 114.1"]);
  expect(pre("BA 184.1")).toEqual(["BA 183", "BA 114.2", "BA 117"]);
});

test("unlockedBy maps each prerequisite to the courses it unlocks", () => {
  const bscs = unlockedBy(UPLB_PROGRAMS.BSCS.majorCourses);
  expect(bscs.get("CMSC 12")).toEqual(["CMSC 21", "CMSC 22"]);
  expect(bscs.get("CMSC 123")).toEqual([
    "CMSC 124",
    "CMSC 125",
    "CMSC 128",
    "CMSC 141",
    "CMSC 142",
    "CMSC 170",
    "CMSC 173",
  ]);
  expect(bscs.get("ARTS 1")).toBeUndefined();

  const bsacct = unlockedBy(UPLB_PROGRAMS.BSACCT.majorCourses);
  expect(bsacct.get("BA 114.1")).toContain("BA 114.2");
});
