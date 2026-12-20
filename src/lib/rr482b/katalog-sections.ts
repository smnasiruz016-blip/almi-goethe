// RR-482 round 2 · the two ExamItem sections that hold the official BAMF catalogue (Einbürgerungstest). Kept in their own tiny module
// so the deploy seeder (scripts/seed/exam-append.ts) can leave these rows alone without loading the catalogue.
export const KATALOG_SECTION = "KATALOG";
export const KATALOG_LAND_SECTION = "KATALOG_LAND";
export const KATALOG_SECTIONS: readonly string[] = [KATALOG_SECTION, KATALOG_LAND_SECTION];
