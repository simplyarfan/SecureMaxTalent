/**
 * OpenResume-based CV Parser — Layout-aware PDF parsing
 *
 * Uses pdfjs-dist to extract text items with coordinates (x, y, width, height, fontName).
 * Groups text into lines/sections using spatial analysis, then uses a feature scoring
 * system to identify names, emails, phones, work experience, education, and skills.
 *
 * This approach preserves document layout, unlike flat-text extraction (unpdf/mammoth),
 * and produces far more accurate results for real-world CVs.
 *
 * Based on the OpenResume parsing algorithm.
 */

import { writeFile, unlink, mkdir } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { randomUUID } from "crypto";
import type {
  ParsedCVData,
  ExperienceEntry,
  EducationEntry,
  CertificationEntry,
} from "./cv-parser";

// ============================================================================
// PDF TEXT ITEM TYPES
// ============================================================================

interface TextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontName: string;
  hasEOL?: boolean;
}

type Line = TextItem[];

// ============================================================================
// PDF READING (pdfjs-dist/legacy)
// ============================================================================

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let pdfjsModule: any = null;

// Dynamic import hidden from webpack bundler to prevent
// "Object.defineProperty called on non-object" interop errors.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const dynamicImport = new Function("specifier", "return import(specifier)") as (specifier: string) => Promise<any>;

async function getPdfjs() {
  if (!pdfjsModule) {
    pdfjsModule = await dynamicImport("pdfjs-dist/legacy/build/pdf.mjs");
  }
  return pdfjsModule;
}

async function readPdf(fileUrl: string): Promise<TextItem[]> {
  const pdfjs = await getPdfjs();
  const pdfFile = await pdfjs.getDocument(fileUrl).promise;
  let textItems: TextItem[] = [];

  for (let i = 1; i <= pdfFile.numPages; i++) {
    const page = await pdfFile.getPage(i);
    const textContent = await page.getTextContent();
    await page.getOperatorList();
    const commonObjs = page.commonObjs;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pageTextItems = textContent.items.map((item: any) => {
      const {
        str: text,
        transform,
        fontName: pdfFontName,
        ...otherProps
      } = item;
      const x: number = transform[4];
      const y: number = transform[5];
      const fontObj = commonObjs.get(pdfFontName);
      const fontName: string = fontObj?.name || pdfFontName;
      const newText: string = text.replace(/-­‐/g, "-");

      return {
        ...otherProps,
        fontName,
        text: newText,
        x,
        y,
      } as TextItem;
    });

    textItems.push(...pageTextItems);
  }

  const isEmptySpace = (ti: TextItem) => !ti.hasEOL && ti.text.trim() === "";
  textItems = textItems.filter((ti) => !isEmptySpace(ti));

  return textItems;
}

// ============================================================================
// BULLET POINTS
// ============================================================================

const BULLET_POINTS = [
  "\u22C5",
  "\u2219",
  "\u{1F784}",
  "\u2022",
  "\u2981",
  "\u26AB\uFE0E",
  "\u25CF",
  "\u2B24",
  "\u26AC",
  "\u25CB",
];

function getBulletPointsFromLines(lines: Line[]): string[] {
  const firstBulletPointLineIndex = getFirstBulletPointLineIdx(lines);

  if (firstBulletPointLineIndex === undefined) {
    return lines.map((line) => line.map((item) => item.text).join(" "));
  }

  let lineStr = "";
  for (const item of lines.flat()) {
    const text = item.text;
    if (!lineStr.endsWith(" ") && !text.startsWith(" ")) {
      lineStr += " ";
    }
    lineStr += text;
  }

  const commonBulletPoint = getMostCommonBulletPoint(lineStr);
  const firstBulletPointIndex = lineStr.indexOf(commonBulletPoint);

  if (firstBulletPointIndex !== -1) {
    lineStr = lineStr.slice(firstBulletPointIndex);
  }

  return lineStr
    .split(commonBulletPoint)
    .map((text) => text.trim())
    .filter((text) => !!text);
}

function getMostCommonBulletPoint(str: string): string {
  const bulletToCount: Record<string, number> = {};
  for (const b of BULLET_POINTS) {
    bulletToCount[b] = 0;
  }

  let bulletWithMostCount = BULLET_POINTS[0]!;
  let bulletMaxCount = 0;

  for (const char of str) {
    if (Object.prototype.hasOwnProperty.call(bulletToCount, char)) {
      bulletToCount[char]!++;
      if (bulletToCount[char]! > bulletMaxCount) {
        bulletWithMostCount = char;
        bulletMaxCount = bulletToCount[char]!;
      }
    }
  }

  return bulletWithMostCount;
}

function getFirstBulletPointLineIdx(lines: Line[]): number | undefined {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    for (const item of line) {
      if (BULLET_POINTS.some((bullet) => item.text.includes(bullet))) {
        return i;
      }
    }
  }
  return undefined;
}

const isWord = (str: string) => /^[^0-9]+$/.test(str);
const hasAtLeast8Words = (item: TextItem) =>
  item.text.split(/\s/).filter(isWord).length >= 8;

function getDescriptionsLineIdx(lines: Line[]): number | undefined {
  let idx = getFirstBulletPointLineIdx(lines);

  if (idx === undefined) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      if (line.length === 1 && hasAtLeast8Words(line[0]!)) {
        idx = i;
        break;
      }
    }
  }

  return idx;
}

// ============================================================================
// GROUP TEXT ITEMS INTO LINES
// ============================================================================

function groupTextItemsIntoLines(textItems: TextItem[]): Line[] {
  const lines: Line[] = [];
  let line: TextItem[] = [];

  for (const item of textItems) {
    if (item.hasEOL) {
      if (item.text.trim() !== "") {
        line.push({ ...item });
      }
      lines.push(line);
      line = [];
    } else if (item.text.trim() !== "") {
      line.push({ ...item });
    }
  }

  if (line.length > 0) {
    lines.push(line);
  }

  const typicalCharWidth = getTypicalCharWidth(lines.flat());

  for (const currentLine of lines) {
    for (let i = currentLine.length - 1; i > 0; i--) {
      const currentItem = currentLine[i]!;
      const leftItem = currentLine[i - 1]!;
      const leftItemXEnd = leftItem.x + leftItem.width;
      const distance = currentItem.x - leftItemXEnd;

      if (distance <= typicalCharWidth) {
        if (shouldAddSpaceBetweenText(leftItem.text, currentItem.text)) {
          leftItem.text += " ";
        }
        leftItem.text += currentItem.text;
        const currentItemXEnd = currentItem.x + currentItem.width;
        leftItem.width = currentItemXEnd - leftItem.x;
        currentLine.splice(i, 1);
      }
    }
  }

  return lines;
}

function shouldAddSpaceBetweenText(
  leftText: string,
  rightText: string
): boolean {
  const leftTextEnd = leftText[leftText.length - 1] ?? "";
  const rightTextStart = rightText[0] ?? "";

  const conditions = [
    [":", ",", "|", ".", ...BULLET_POINTS].includes(leftTextEnd) &&
      rightTextStart !== " ",
    leftTextEnd !== " " &&
      ["|", ...BULLET_POINTS].includes(rightTextStart),
  ];

  return conditions.some((condition) => condition);
}

function getTypicalCharWidth(textItems: TextItem[]): number {
  const filtered = textItems.filter((item) => item.text.trim() !== "");

  const heightToCount: Record<number, number> = {};
  let commonHeight = 0;
  let heightMaxCount = 0;

  const fontNameToCount: Record<string, number> = {};
  let commonFontName = "";
  let fontNameMaxCount = 0;

  for (const item of filtered) {
    const { text, height, fontName } = item;

    if (!heightToCount[height]) heightToCount[height] = 0;
    heightToCount[height]!++;
    if (heightToCount[height]! > heightMaxCount) {
      commonHeight = height;
      heightMaxCount = heightToCount[height]!;
    }

    if (!fontNameToCount[fontName]) fontNameToCount[fontName] = 0;
    fontNameToCount[fontName]! += text.length;
    if (fontNameToCount[fontName]! > fontNameMaxCount) {
      commonFontName = fontName;
      fontNameMaxCount = fontNameToCount[fontName]!;
    }
  }

  const commonTextItems = filtered.filter(
    (item) => item.fontName === commonFontName && item.height === commonHeight
  );

  const [totalWidth, numChars] = commonTextItems.reduce(
    (acc, cur) => [acc[0]! + cur.width, acc[1]! + cur.text.length],
    [0, 0]
  );

  return totalWidth! / numChars! || 5;
}

// ============================================================================
// COMMON FEATURES (Feature Scoring System)
// ============================================================================

const isTextItemBold = (fontName: string) =>
  fontName.toLowerCase().includes("bold");
const isBold = (item: TextItem) => isTextItemBold(item.fontName);
const hasLetter = (item: TextItem) => /[a-zA-Z]/.test(item.text);
const hasNumber = (item: TextItem) => /[0-9]/.test(item.text);
const hasComma = (item: TextItem) => item.text.includes(",");
const getHasText = (text: string) => (item: TextItem) =>
  item.text.includes(text);
const hasLetterAndIsAllUpperCase = (item: TextItem) =>
  hasLetter(item) && item.text.toUpperCase() === item.text;
const hasYear = (item: TextItem) => /(?:19|20)\d{2}/.test(item.text);

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const hasMonth = (item: TextItem) =>
  MONTHS.some(
    (month) =>
      item.text.includes(month) || item.text.includes(month.slice(0, 4))
  );

const SEASONS = ["Summer", "Fall", "Spring", "Winter"];
const hasSeason = (item: TextItem) =>
  SEASONS.some((season) => item.text.includes(season));
const hasPresent = (item: TextItem) => item.text.includes("Present");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FeatureSet = [(item: TextItem) => any, number, boolean?];

const DATE_FEATURE_SETS: FeatureSet[] = [
  [hasYear, 1],
  [hasMonth, 1],
  [hasSeason, 1],
  [hasPresent, 1],
  [hasComma, -1],
];

// ============================================================================
// GROUP LINES INTO SECTIONS
// ============================================================================

const PROFILE_SECTION = "profile";

interface Sections {
  [key: string]: Line[];
}

function groupLinesIntoSections(lines: Line[]): Sections {
  const sections: Sections = {};
  let sectionName = PROFILE_SECTION;
  let sectionLines: Line[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const text = line[0]?.text.trim() ?? "";

    if (isSectionTitle(line, i)) {
      sections[sectionName] = [...sectionLines];
      sectionName = text;
      sectionLines = [];
    } else {
      sectionLines.push(line);
    }
  }

  if (sectionLines.length > 0) {
    sections[sectionName] = [...sectionLines];
  }

  return sections;
}

const SECTION_TITLE_PRIMARY_KEYWORDS = [
  "experience",
  "education",
  "project",
  "skill",
];
const SECTION_TITLE_SECONDARY_KEYWORDS = [
  "job",
  "course",
  "extracurricular",
  "objective",
  "summary",
  "award",
  "honor",
  "project",
  "career",
  "work",
  "employment",
  "professional",
  "history",
  "background",
  "qualification",
  "academic",
  "training",
  "certification",
  "certificate",
  "license",
  "achievement",
  "accomplishment",
  "expertise",
  "competenc",
  "technical",
  "profile",
  "about",
];
const SECTION_TITLE_KEYWORDS = [
  ...SECTION_TITLE_PRIMARY_KEYWORDS,
  ...SECTION_TITLE_SECONDARY_KEYWORDS,
];

function isSectionTitle(line: Line, lineNumber: number): boolean {
  const isFirstTwoLines = lineNumber < 2;
  const hasNoItemInLine = line.length === 0;

  if (isFirstTwoLines || hasNoItemInLine) {
    return false;
  }

  // Merge all items in the line to get the full text (pdfjs often splits
  // "PROFESSIONAL EXPERIENCE" into 2+ separate TextItems)
  const fullText = line.map((item) => item.text).join(" ").trim();
  const textWithoutColon = fullText.replace(/:$/, "").trim();
  const textLower = textWithoutColon.toLowerCase();

  // Check if ANY item on the line is bold (some PDFs only bold the first word)
  const anyItemBold = line.some((item) => isBold(item));
  const allUpperCase = fullText === fullText.toUpperCase() && /[A-Z]/.test(fullText);

  if (anyItemBold && allUpperCase) {
    return true;
  }

  if (
    anyItemBold &&
    SECTION_TITLE_KEYWORDS.some((keyword) => textLower.includes(keyword))
  ) {
    return true;
  }

  const wordCount = textWithoutColon
    .split(" ")
    .filter((s) => s !== "&" && s.length > 0).length;
  const textHasAtMost3Words = wordCount <= 3;
  const startsWithCapitalLetter = /[A-Z]/.test(fullText.slice(0, 1));
  const hasOnlyLettersSpacesAmpersandsColons = /^[A-Za-z\s&:]+$/.test(fullText);

  if (
    textHasAtMost3Words &&
    hasOnlyLettersSpacesAmpersandsColons &&
    startsWithCapitalLetter &&
    SECTION_TITLE_KEYWORDS.some((keyword) => textLower.includes(keyword))
  ) {
    return true;
  }

  if (
    allUpperCase &&
    wordCount <= 3 &&
    SECTION_TITLE_KEYWORDS.some((keyword) => textLower.includes(keyword))
  ) {
    return true;
  }

  return false;
}

// ============================================================================
// FEATURE SCORING ENGINE
// ============================================================================

interface TextScore {
  text: string;
  score: number;
  match: boolean;
}

function computeFeatureScores(
  textItems: TextItem[],
  featureSets: FeatureSet[]
): TextScore[] {
  const textScores: TextScore[] = textItems.map((item) => ({
    text: item.text,
    score: 0,
    match: false,
  }));

  for (let i = 0; i < textItems.length; i++) {
    const textItem = textItems[i]!;

    for (const featureSet of featureSets) {
      const [hasFeature, score, returnMatchingText] = featureSet;
      const result = hasFeature(textItem);

      if (result) {
        let text = textItem.text;
        if (returnMatchingText && typeof result === "object") {
          text = result[0];
        }

        const textScore = textScores[i]!;
        if (textItem.text === text) {
          textScore.score += score;
          if (returnMatchingText) {
            textScore.match = true;
          }
        } else {
          textScores.push({ text, score, match: true });
        }
      }
    }
  }

  return textScores;
}

function getTextWithHighestFeatureScore(
  textItems: TextItem[],
  featureSets: FeatureSet[],
  returnEmptyStringIfHighestScoreIsNotPositive = true,
  returnConcatenatedStringForTextsWithSameHighestScore = false
): [string, TextScore[]] {
  const textScores = computeFeatureScores(textItems, featureSets);

  let textsWithHighestFeatureScore: string[] = [];
  let highestScore = -Infinity;

  for (const { text, score } of textScores) {
    if (score >= highestScore) {
      if (score > highestScore) {
        textsWithHighestFeatureScore = [];
      }
      textsWithHighestFeatureScore.push(text);
      highestScore = score;
    }
  }

  if (returnEmptyStringIfHighestScoreIsNotPositive && highestScore <= 0) {
    return ["", textScores];
  }

  const text = !returnConcatenatedStringForTextsWithSameHighestScore
    ? (textsWithHighestFeatureScore[0] ?? "")
    : textsWithHighestFeatureScore.map((s) => s.trim()).join(" ");

  return [text, textScores];
}

function getSectionLinesByKeywords(
  sections: Sections,
  keywords: string[]
): Line[] {
  for (const sectionName in sections) {
    const hasKeyWord = keywords.some((keyword) =>
      sectionName.toLowerCase().includes(keyword)
    );
    if (hasKeyWord) {
      return sections[sectionName]!;
    }
  }
  return [];
}

// ============================================================================
// SUBSECTIONS
// ============================================================================

function divideSectionIntoSubsections(lines: Line[]): Line[][] {
  const isLineNewSubsectionByLineGap =
    createIsLineNewSubsectionByLineGap(lines);
  let subsections = createSubsections(lines, isLineNewSubsectionByLineGap);

  if (subsections.length === 1) {
    const isLineNewSubsectionByBold = (line: Line, _prevLine: Line) => {
      if (
        !isBold(_prevLine[0]!) &&
        isBold(line[0]!) &&
        !BULLET_POINTS.includes(line[0]!.text)
      ) {
        return true;
      }
      return false;
    };
    subsections = createSubsections(lines, isLineNewSubsectionByBold);
  }

  return subsections;
}

function createIsLineNewSubsectionByLineGap(
  lines: Line[]
): (line: Line, prevLine: Line) => boolean {
  const lineGapToCount: Record<number, number> = {};
  const linesY = lines.map((line) => line[0]?.y || 0);
  let lineGapWithMostCount = 0;
  let maxCount = 0;

  for (let i = 1; i < linesY.length; i++) {
    const lineGap = Math.round(linesY[i - 1]! - linesY[i]!);
    if (!lineGapToCount[lineGap]) lineGapToCount[lineGap] = 0;
    lineGapToCount[lineGap]! += 1;
    if (lineGapToCount[lineGap]! > maxCount) {
      lineGapWithMostCount = lineGap;
      maxCount = lineGapToCount[lineGap]!;
    }
  }

  const subsectionLineGapThreshold = lineGapWithMostCount * 1.4;

  return (line: Line, prevLine: Line) => {
    return (
      Math.round((prevLine[0]?.y || 0) - (line[0]?.y || 0)) >
      subsectionLineGapThreshold
    );
  };
}

function createSubsections(
  lines: Line[],
  isLineNewSubsection: (line: Line, prevLine: Line) => boolean
): Line[][] {
  const subsections: Line[][] = [];
  let subsection: Line[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;

    if (i === 0) {
      subsection.push(line);
      continue;
    }

    if (isLineNewSubsection(line, lines[i - 1]!)) {
      subsections.push(subsection);
      subsection = [];
    }

    subsection.push(line);
  }

  if (subsection.length > 0) {
    subsections.push(subsection);
  }

  return subsections;
}

// ============================================================================
// EXTRACT PROFILE
// ============================================================================

const matchOnlyLetterSpaceOrPeriod = (item: TextItem) =>
  item.text.match(/^[a-zA-Z\s.]+$/);
const matchEmail = (item: TextItem) => item.text.match(/\S+@\S+\.\S+/);
const hasAt = (item: TextItem) => item.text.includes("@");
const matchPhone = (item: TextItem) =>
  item.text.match(
    // International: +XXX XX XXX XXXX or +X (XXX) XXX-XXXX etc.
    /\+\d{1,4}[\s.-]?\(?\d{1,4}\)?[\s.-]?\d{2,4}[\s.-]?\d{2,4}[\s.-]?\d{0,4}/
  ) ||
  item.text.match(
    // US/Canada: (DDD) DDD-DDDD or DDD-DDD-DDDD
    /\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/
  );
const hasParenthesis = (item: TextItem) => /\([0-9]+\)/.test(item.text);
const matchCityAndState = (item: TextItem) =>
  // "City, ST" (US) or "City, Country" (international)
  item.text.match(/[A-Z][a-zA-Z\s]+,\s*[A-Z][a-zA-Z\s]*/);
const matchUrl = (item: TextItem) => item.text.match(/\S+\.[a-z]+\/\S+/);
const matchUrlHttpFallback = (item: TextItem) =>
  item.text.match(/https?:\/\/\S+\.\S+/);
const matchUrlWwwFallback = (item: TextItem) =>
  item.text.match(/www\.\S+\.\S+/);
const hasSlash = (item: TextItem) => item.text.includes("/");
const has4OrMoreWords = (item: TextItem) =>
  item.text.split(" ").length >= 4;

const NAME_FEATURE_SETS: FeatureSet[] = [
  [matchOnlyLetterSpaceOrPeriod, 3, true],
  [isBold, 2],
  [hasLetterAndIsAllUpperCase, 2],
  [hasAt, -4],
  [hasNumber, -4],
  [hasParenthesis, -4],
  [hasComma, -4],
  [hasSlash, -4],
  [has4OrMoreWords, -2],
];

const EMAIL_FEATURE_SETS: FeatureSet[] = [
  [matchEmail, 4, true],
  [isBold, -1],
  [hasLetterAndIsAllUpperCase, -1],
  [hasParenthesis, -4],
  [hasComma, -4],
  [hasSlash, -4],
  [has4OrMoreWords, -4],
];

const PHONE_FEATURE_SETS: FeatureSet[] = [
  [matchPhone, 4, true],
  [hasLetter, -2],
  [hasAt, -4],
];

const LOCATION_FEATURE_SETS: FeatureSet[] = [
  [matchCityAndState, 4, true],
  [isBold, -1],
  [hasAt, -4],
  [hasParenthesis, -3],
  [hasSlash, -4],
];

const URL_FEATURE_SETS: FeatureSet[] = [
  [matchUrl, 4, true],
  [matchUrlHttpFallback, 3, true],
  [matchUrlWwwFallback, 3, true],
  [isBold, -1],
  [hasAt, -4],
  [hasParenthesis, -3],
  [hasComma, -4],
  [has4OrMoreWords, -4],
];

const SUMMARY_FEATURE_SETS: FeatureSet[] = [
  [has4OrMoreWords, 4],
  [isBold, -1],
  [hasAt, -4],
  [hasParenthesis, -3],
  [matchCityAndState, -4, false],
];

interface Profile {
  name: string;
  email: string;
  phone: string;
  location: string;
  url: string;
  urls: string[];
  summary: string;
}

function extractProfile(sections: Sections): { profile: Profile } {
  const lines = sections[PROFILE_SECTION] || [];
  const textItems = lines.flat();

  const [name] = getTextWithHighestFeatureScore(textItems, NAME_FEATURE_SETS);
  const [email] = getTextWithHighestFeatureScore(textItems, EMAIL_FEATURE_SETS);
  const [phone] = getTextWithHighestFeatureScore(textItems, PHONE_FEATURE_SETS);
  const [location] = getTextWithHighestFeatureScore(
    textItems,
    LOCATION_FEATURE_SETS
  );
  const [url] = getTextWithHighestFeatureScore(textItems, URL_FEATURE_SETS);

  // Collect ALL urls from profile section (not just the highest-scoring one)
  const urlRegex = /(?:https?:\/\/)?(?:www\.)?[a-zA-Z0-9][-a-zA-Z0-9]*\.[a-zA-Z]{2,}(?:\/[^\s,|]*)?/g;
  const allUrls: string[] = [];
  for (const item of textItems) {
    const matches = item.text.match(urlRegex);
    if (matches) {
      for (const m of matches) {
        // Skip email-like matches
        if (m.includes("@")) continue;
        allUrls.push(m);
      }
    }
  }

  const [summary] = getTextWithHighestFeatureScore(
    textItems,
    SUMMARY_FEATURE_SETS,
    undefined,
    true
  );

  const summaryLines = getSectionLinesByKeywords(sections, ["summary"]);
  const summarySection = summaryLines
    .flat()
    .map((textItem) => textItem.text)
    .join(" ");

  const objectiveLines = getSectionLinesByKeywords(sections, ["objective"]);
  const objectiveSection = objectiveLines
    .flat()
    .map((textItem) => textItem.text)
    .join(" ");

  return {
    profile: {
      name,
      email,
      phone,
      location,
      url,
      urls: allUrls,
      summary: summarySection || objectiveSection || summary,
    },
  };
}

// ============================================================================
// EXTRACT EDUCATION
// ============================================================================

const SCHOOLS = [
  "College",
  "University",
  "Institute",
  "School",
  "Academy",
  "BASIS",
  "Magnet",
  "Polytechnic",
  "Faculty",
  "Campus",
];
const hasSchool = (item: TextItem) => {
  const textLower = item.text.toLowerCase();
  return SCHOOLS.some((school) => textLower.includes(school.toLowerCase()));
};

const DEGREES = ["Associate", "Bachelor", "Master", "PhD", "Ph."];
const hasDegree = (item: TextItem) =>
  DEGREES.some((degree) => item.text.includes(degree)) ||
  /[ABM][A-Z.]/.test(item.text);

const matchGPA = (item: TextItem) => item.text.match(/[0-4]\.\d{1,2}/);
const matchGrade = (item: TextItem) => {
  const grade = parseFloat(item.text);
  if (Number.isFinite(grade) && grade <= 110) {
    return [String(grade)];
  }
  return null;
};

const SCHOOL_FEATURE_SETS: FeatureSet[] = [
  [hasSchool, 4],
  [hasDegree, -4],
  [hasNumber, -4],
];

const DEGREE_FEATURE_SETS: FeatureSet[] = [
  [hasDegree, 4],
  [hasSchool, -4],
  [hasNumber, -3],
];

const GPA_FEATURE_SETS: FeatureSet[] = [
  [matchGPA, 4, true],
  [matchGrade, 3, true],
  [hasComma, -3],
  [hasLetter, -4],
];

interface OREducation {
  school: string;
  degree: string;
  gpa: string;
  date: string;
  descriptions: string[];
}

function extractEducation(sections: Sections): { educations: OREducation[] } {
  const educations: OREducation[] = [];
  const lines = getSectionLinesByKeywords(sections, ["education"]);
  const subsections = divideSectionIntoSubsections(lines);

  for (const subsectionLines of subsections) {
    const textItems = subsectionLines.flat();

    const [school] = getTextWithHighestFeatureScore(
      textItems,
      SCHOOL_FEATURE_SETS
    );
    const [degree] = getTextWithHighestFeatureScore(
      textItems,
      DEGREE_FEATURE_SETS
    );
    const [gpa] = getTextWithHighestFeatureScore(textItems, GPA_FEATURE_SETS);
    const [date] = getTextWithHighestFeatureScore(textItems, DATE_FEATURE_SETS);

    let descriptions: string[] = [];
    const descriptionsLineIdx = getDescriptionsLineIdx(subsectionLines);
    if (descriptionsLineIdx !== undefined) {
      const descriptionsLines = subsectionLines.slice(descriptionsLineIdx);
      descriptions = getBulletPointsFromLines(descriptionsLines);
    }

    educations.push({ school, degree, gpa, date, descriptions });
  }

  if (educations.length !== 0) {
    const coursesLines = getSectionLinesByKeywords(sections, ["course"]);
    if (coursesLines.length !== 0) {
      educations[0]!.descriptions.push(
        "Courses: " +
          coursesLines
            .flat()
            .map((item) => item.text)
            .join(" ")
      );
    }
  }

  return { educations };
}

// ============================================================================
// EXTRACT WORK EXPERIENCE
// ============================================================================

const WORK_EXPERIENCE_KEYWORDS_LOWERCASE = [
  "work",
  "experience",
  "employment",
  "history",
  "job",
  "career",
  "professional",
  "position",
  "role",
  "occupation",
  "background",
];

const JOB_TITLES = [
  "Accountant",
  "Administrator",
  "Advisor",
  "Agent",
  "Analyst",
  "Apprentice",
  "Architect",
  "Assistant",
  "Associate",
  "Auditor",
  "Bartender",
  "Biologist",
  "Bookkeeper",
  "Buyer",
  "Carpenter",
  "Cashier",
  "CEO",
  "Clerk",
  "Co-op",
  "Co-Founder",
  "Consultant",
  "Coordinator",
  "CTO",
  "Developer",
  "Designer",
  "Director",
  "Driver",
  "Editor",
  "Electrician",
  "Engineer",
  "Extern",
  "Founder",
  "Freelancer",
  "Head",
  "Intern",
  "Janitor",
  "Journalist",
  "Laborer",
  "Lawyer",
  "Lead",
  "Manager",
  "Mechanic",
  "Member",
  "Nurse",
  "Officer",
  "Operator",
  "Operation",
  "Photographer",
  "President",
  "Producer",
  "Recruiter",
  "Representative",
  "Researcher",
  "Sales",
  "Server",
  "Scientist",
  "Specialist",
  "Supervisor",
  "Teacher",
  "Technician",
  "Trader",
  "Trainee",
  "Treasurer",
  "Tutor",
  "Vice",
  "VP",
  "Volunteer",
  "Webmaster",
  "Worker",
];

const hasJobTitle = (item: TextItem) => {
  const words = item.text.split(/\s/);
  return JOB_TITLES.some((jobTitle) =>
    words.some((word) => word.toLowerCase() === jobTitle.toLowerCase())
  );
};

const hasMoreThan5Words = (item: TextItem) =>
  item.text.split(/\s/).length > 5;

const JOB_TITLE_FEATURE_SET: FeatureSet[] = [
  [hasJobTitle, 4],
  [hasNumber, -4],
  [hasMoreThan5Words, -2],
];

interface ORWorkExperience {
  company: string;
  jobTitle: string;
  date: string;
  descriptions: string[];
}

function extractWorkExperience(sections: Sections): {
  workExperiences: ORWorkExperience[];
} {
  const workExperiences: ORWorkExperience[] = [];
  const lines = getSectionLinesByKeywords(
    sections,
    WORK_EXPERIENCE_KEYWORDS_LOWERCASE
  );
  const subsections = divideSectionIntoSubsections(lines);

  for (const subsectionLines of subsections) {
    const descriptionsLineIdx = getDescriptionsLineIdx(subsectionLines) ?? 2;
    const subsectionInfoTextItems = subsectionLines
      .slice(0, descriptionsLineIdx)
      .flat();

    const [date] = getTextWithHighestFeatureScore(
      subsectionInfoTextItems,
      DATE_FEATURE_SETS
    );
    const [jobTitle] = getTextWithHighestFeatureScore(
      subsectionInfoTextItems,
      JOB_TITLE_FEATURE_SET
    );

    const COMPANY_FEATURE_SET: FeatureSet[] = [
      [isBold, 2],
      [getHasText(date), -4],
      [getHasText(jobTitle), -4],
    ];

    const [company] = getTextWithHighestFeatureScore(
      subsectionInfoTextItems,
      COMPANY_FEATURE_SET,
      false
    );
    const subsectionDescriptionsLines =
      subsectionLines.slice(descriptionsLineIdx);
    const descriptions = getBulletPointsFromLines(subsectionDescriptionsLines);

    workExperiences.push({ company, jobTitle, date, descriptions });
  }

  return { workExperiences };
}

// ============================================================================
// EXTRACT PROJECTS
// ============================================================================

interface ORProject {
  project: string;
  date: string;
  descriptions: string[];
}

function extractProject(sections: Sections): { projects: ORProject[] } {
  const projects: ORProject[] = [];
  const lines = getSectionLinesByKeywords(sections, ["project"]);
  const subsections = divideSectionIntoSubsections(lines);

  for (const subsectionLines of subsections) {
    const descriptionsLineIdx = getDescriptionsLineIdx(subsectionLines) ?? 1;
    const subsectionInfoTextItems = subsectionLines
      .slice(0, descriptionsLineIdx)
      .flat();

    const [date] = getTextWithHighestFeatureScore(
      subsectionInfoTextItems,
      DATE_FEATURE_SETS
    );

    const PROJECT_FEATURE_SET: FeatureSet[] = [
      [isBold, 2],
      [getHasText(date), -4],
    ];

    const [project] = getTextWithHighestFeatureScore(
      subsectionInfoTextItems,
      PROJECT_FEATURE_SET,
      false
    );
    const descriptionsLines = subsectionLines.slice(descriptionsLineIdx);
    const descriptions = getBulletPointsFromLines(descriptionsLines);

    projects.push({ project, date, descriptions });
  }

  return { projects };
}

// ============================================================================
// EXTRACT SKILLS
// ============================================================================

interface ORSkills {
  featuredSkills: { skill: string; rating: number }[];
  descriptions: string[];
}

function extractSkills(sections: Sections): { skills: ORSkills } {
  const lines = getSectionLinesByKeywords(sections, ["skill"]);
  const descriptionsLineIdx = getDescriptionsLineIdx(lines) ?? 0;
  const descriptionsLines = lines.slice(descriptionsLineIdx);
  const descriptions = getBulletPointsFromLines(descriptionsLines);

  const featuredSkills = Array(6)
    .fill(null)
    .map(() => ({ skill: "", rating: 4 }));

  if (descriptionsLineIdx !== 0) {
    const featuredSkillsLines = lines.slice(0, descriptionsLineIdx);
    const featuredSkillsTextItems = featuredSkillsLines
      .flat()
      .filter((item) => item.text.trim())
      .slice(0, 6);

    for (let i = 0; i < featuredSkillsTextItems.length; i++) {
      featuredSkills[i]!.skill = featuredSkillsTextItems[i]!.text;
    }
  }

  return { skills: { featuredSkills, descriptions } };
}

// ============================================================================
// EXTRACT CERTIFICATIONS
// ============================================================================

function extractCertificationsFromSections(
  sections: Sections
): { certifications: string[] } {
  const lines = getSectionLinesByKeywords(sections, [
    "certification",
    "certifications",
    "certificate",
    "certificates",
    "award",
    "awards",
    "honor",
    "honors",
    "achievement",
    "achievements",
  ]);

  const certifications = getBulletPointsFromLines(lines);
  return { certifications };
}

// ============================================================================
// EXTRACT LANGUAGES
// ============================================================================

function extractLanguages(sections: Sections): { languages: string[] } {
  const lines = getSectionLinesByKeywords(sections, [
    "language",
    "languages",
    "mother tongue",
  ]);
  const languages = getBulletPointsFromLines(lines);
  return { languages };
}

// ============================================================================
// MAIN EXTRACTION (from sections)
// ============================================================================

interface OpenResumeResult {
  profile: Profile;
  educations: OREducation[];
  workExperiences: ORWorkExperience[];
  projects: ORProject[];
  skills: ORSkills;
  certifications: string[];
  languages: string[];
}

function extractResumeFromSections(sections: Sections): OpenResumeResult {
  const { profile } = extractProfile(sections);
  const { educations } = extractEducation(sections);
  const { workExperiences } = extractWorkExperience(sections);
  const { projects } = extractProject(sections);
  const { skills } = extractSkills(sections);
  const { certifications } = extractCertificationsFromSections(sections);
  const { languages } = extractLanguages(sections);

  return {
    profile,
    educations,
    workExperiences,
    projects,
    skills,
    certifications,
    languages,
  };
}

// ============================================================================
// CONVERSION TO ParsedCVData
// ============================================================================

function parseDateRange(dateStr: string): {
  startDate?: string;
  endDate?: string;
  isCurrent: boolean;
} {
  if (!dateStr) return { isCurrent: false };

  const normalized = dateStr.trim();
  const isCurrent = /present|current|now|ongoing/i.test(normalized);
  const parts = normalized.split(/\s*[-\u2013\u2014]\s*/);

  if (parts.length >= 2) {
    return {
      startDate: parts[0]!.trim(),
      endDate: isCurrent ? "Present" : parts[1]!.trim(),
      isCurrent,
    };
  } else if (parts.length === 1) {
    return { endDate: normalized, isCurrent };
  }

  return { isCurrent };
}

function extractYears(dateStr: string): {
  startYear?: string;
  endYear?: string;
} {
  if (!dateStr) return {};

  const yearMatches = dateStr.match(/\b(19|20)\d{2}\b/g);

  if (yearMatches && yearMatches.length >= 2) {
    return { startYear: yearMatches[0], endYear: yearMatches[1] };
  } else if (yearMatches && yearMatches.length === 1) {
    if (/present|current|now|ongoing/i.test(dateStr)) {
      return { startYear: yearMatches[0], endYear: "Present" };
    }
    return { endYear: yearMatches[0] };
  }

  return {};
}

function convertWorkExperience(exp: ORWorkExperience): ExperienceEntry {
  const { startDate, endDate, isCurrent } = parseDateRange(exp.date);
  const description =
    exp.descriptions.length > 0 ? exp.descriptions.join(" ") : undefined;

  return {
    title: exp.jobTitle || "",
    company: exp.company || "",
    location: undefined,
    startDate,
    endDate,
    isCurrent,
    description,
    achievements: exp.descriptions,
    skills: [],
  };
}

function convertEducation(edu: OREducation): EducationEntry {
  const { startYear, endYear } = extractYears(edu.date);

  let degree: string | undefined = edu.degree;
  let field: string | undefined;

  const degreeMatch = edu.degree.match(
    /^(Bachelor'?s?|Master'?s?|Ph\.?D\.?|B\.?S\.?|B\.?A\.?|M\.?S\.?|M\.?A\.?|M\.?B\.?A\.?|Associate'?s?)\s*(?:of|in)?\s*(.+)?$/i
  );
  if (degreeMatch) {
    degree = degreeMatch[1];
    field = degreeMatch[2]?.trim();
  }

  return {
    institution: edu.school || "",
    degree,
    field,
    startDate: startYear,
    endDate: endYear,
    grade: edu.gpa || undefined,
    achievements: edu.descriptions,
  };
}

function convertCertifications(certs: string[]): CertificationEntry[] {
  return certs.map((cert) => {
    const name = cert;
    let issuer: string | undefined;

    if (/aws|amazon/i.test(cert)) {
      issuer = "Amazon Web Services";
    } else if (/google/i.test(cert)) {
      issuer = "Google";
    } else if (/microsoft|azure/i.test(cert)) {
      issuer = "Microsoft";
    } else if (/cisco/i.test(cert)) {
      issuer = "Cisco";
    } else if (/comptia/i.test(cert)) {
      issuer = "CompTIA";
    }

    return { name, issuer };
  });
}

function extractSkillsList(skills: ORSkills): string[] {
  const skillList: string[] = [];

  for (const fs of skills.featuredSkills) {
    if (fs.skill && fs.skill.trim()) {
      skillList.push(fs.skill.trim());
    }
  }

  for (const desc of skills.descriptions) {
    const tokens = desc
      .split(/[,;|]/)
      .map((s) => s.trim())
      .filter((s) => s && s.length < 40);
    skillList.push(...tokens);
  }

  const seen = new Set<string>();
  return skillList.filter((skill) => {
    const lower = skill.toLowerCase();
    if (seen.has(lower)) return false;
    seen.add(lower);
    return true;
  });
}

function calculateExperienceYears(
  experiences: ExperienceEntry[]
): number | undefined {
  const years: number[] = [];

  for (const exp of experiences) {
    if (exp.startDate) {
      const yearMatch = exp.startDate.match(/\b(19|20)\d{2}\b/);
      if (yearMatch) {
        years.push(parseInt(yearMatch[0], 10));
      }
    }
  }

  if (years.length > 0) {
    const minYear = Math.min(...years);
    const currentYear = new Date().getFullYear();
    return currentYear - minYear;
  }

  return undefined;
}

function extractLinkedInUrl(url: string): string | undefined {
  if (!url) return undefined;

  if (url.toLowerCase().includes("linkedin.com")) {
    let linkedinUrl = url;
    if (!linkedinUrl.startsWith("http")) {
      linkedinUrl = "https://" + linkedinUrl;
    }
    return linkedinUrl;
  }

  return undefined;
}

function extractPortfolioUrl(url: string): string | undefined {
  if (!url) return undefined;

  if (url.toLowerCase().includes("linkedin.com")) {
    return undefined;
  }

  if (url.toLowerCase().includes("github.com")) {
    let githubUrl = url;
    if (!githubUrl.startsWith("http")) {
      githubUrl = "https://" + githubUrl;
    }
    return githubUrl;
  }

  if (url.includes(".")) {
    let portfolioUrl = url;
    if (!portfolioUrl.startsWith("http")) {
      portfolioUrl = "https://" + portfolioUrl;
    }
    return portfolioUrl;
  }

  return undefined;
}

// ============================================================================
// PUBLIC API
// ============================================================================

/**
 * Parse a PDF file using layout-aware coordinate-based extraction.
 *
 * Uses pdfjs-dist to read text items with X/Y coordinates and font info,
 * groups them into lines and sections spatially, then uses a feature scoring
 * system to accurately identify name, email, phone, work experience,
 * education, skills, and certifications.
 *
 * @param pdfBuffer - The PDF file as a Buffer
 * @returns Parsed CV data in our standard format
 */
export async function parseCVFromPDF(pdfBuffer: Buffer): Promise<ParsedCVData> {
  const tempDir = join(tmpdir(), "apex-talent-cv-parser");
  await mkdir(tempDir, { recursive: true });

  const tempFilePath = join(tempDir, `cv-${randomUUID()}.pdf`);
  await writeFile(tempFilePath, pdfBuffer);

  try {
    const fileUrl = `file://${tempFilePath}`;

    const textItems = await readPdf(fileUrl);
    const lines = groupTextItemsIntoLines(textItems);
    const sections = groupLinesIntoSections(lines);

    // Debug: log detected sections and their line counts
    console.log("[CV Parser] Detected sections:", Object.keys(sections).map(
      (k) => `${k} (${sections[k]?.length ?? 0} lines)`
    ));

    const result = extractResumeFromSections(sections);

    // Debug: log extracted profile data
    console.log("[CV Parser] Profile:", {
      name: result.profile.name,
      email: result.profile.email,
      phone: result.profile.phone,
      location: result.profile.location,
      url: result.profile.url,
      urls: result.profile.urls,
    });
    console.log("[CV Parser] Work experiences:", result.workExperiences.length,
      result.workExperiences.map((w) => `${w.jobTitle} @ ${w.company} (${w.date})`));
    console.log("[CV Parser] Education:", result.educations.length,
      result.educations.map((e) => `${e.school} - ${e.degree} (${e.date})`));
    console.log("[CV Parser] Certifications:", result.certifications.length);

    const experience = result.workExperiences.map(convertWorkExperience);
    const education = result.educations.map(convertEducation);
    const certifications = convertCertifications(result.certifications);
    const skills = extractSkillsList(result.skills);

    let currentTitle: string | undefined;
    let currentCompany: string | undefined;

    if (experience.length > 0) {
      const current = experience.find((e) => e.isCurrent) || experience[0]!;
      currentTitle = current.title || undefined;
      currentCompany = current.company || undefined;
    }

    const experienceYears = calculateExperienceYears(experience);

    // Search ALL urls for LinkedIn and portfolio (not just the highest-scored one)
    const urlsToSearch = result.profile.urls.length > 0
      ? result.profile.urls
      : [result.profile.url];
    let linkedinUrl: string | undefined;
    let portfolioUrl: string | undefined;
    for (const u of urlsToSearch) {
      if (!linkedinUrl) linkedinUrl = extractLinkedInUrl(u);
      if (!portfolioUrl) portfolioUrl = extractPortfolioUrl(u);
    }

    return {
      fullName: result.profile.name || "Unknown",
      email: result.profile.email || "",
      phone: result.profile.phone || undefined,
      location: result.profile.location || undefined,
      linkedinUrl,
      portfolioUrl,
      summary: result.profile.summary || undefined,
      currentTitle,
      currentCompany,
      experienceYears,
      skills,
      experience,
      education,
      certifications,
    };
  } finally {
    try {
      await unlink(tempFilePath);
    } catch {
      // Ignore cleanup errors
    }
  }
}
