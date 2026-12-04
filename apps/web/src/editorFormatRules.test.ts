import { describe, expect, it } from "vite-plus/test";

import {
  fileExtensionCandidates,
  matchFormatEditorRule,
  normalizeFileExtension,
  normalizeStoredFormatRules,
  parseFormatExtensions,
  resolveFormatEditorForPath,
  type FileFormatEditorRule,
} from "./editorFormatRules";

describe("normalizeFileExtension & parseFormatExtensions", () => {
  it("normalizes wildcards, dots, whitespace, and CJK delimiters", () => {
    expect(normalizeFileExtension(" *.PY ")).toBe("py");
    expect(normalizeFileExtension("..d.ts.")).toBe("d.ts");
    expect(normalizeFileExtension("../etc/passwd")).toBeNull();
    expect(normalizeFileExtension("a..b")).toBeNull();
    expect(parseFormatExtensions(".py, *.pyi；.PYW、md |  ; /bad/path")).toEqual([
      "py",
      "pyi",
      "pyw",
      "md",
    ]);
  });
});

describe("fileExtensionCandidates", () => {
  it("extracts ordered extension candidates from plain paths, diagnostics, Windows paths, and file URLs", () => {
    expect(fileExtensionCandidates("/work/project/app.py:42:5")).toEqual(["py"]);
    expect(fileExtensionCandidates("/work/project/types.d.ts:10")).toEqual(["d.ts", "ts"]);
    expect(fileExtensionCandidates(String.raw`C:\work\docs\Quarterly Report.PDF#L4`)).toEqual([
      "pdf",
    ]);
    expect(fileExtensionCandidates("file:///work/notes/my%20doc.md:12#L5C2")).toEqual(["md"]);
    expect(fileExtensionCandidates("/work/project/.gitignore")).toEqual([]);
    expect(fileExtensionCandidates("/work/project/src/")).toEqual([]);
    expect(fileExtensionCandidates("C:\\work\\project\\src\\")).toEqual([]);
  });
});

describe("matchFormatEditorRule & resolveFormatEditorForPath", () => {
  const rules: readonly FileFormatEditorRule[] = [
    {
      id: "preset:js-ts",
      category: "code",
      presetId: "javascript-typescript",
      extensions: ["js", "jsx", "mjs", "cjs", "ts", "tsx", "mts", "cts"],
      editor: "cursor",
    },
    {
      id: "custom:tsx",
      category: "code",
      label: "React TSX",
      extensions: ["tsx"],
      editor: "vscode",
    },
    {
      id: "custom:dts",
      category: "code",
      label: "Declarations",
      extensions: ["d.ts"],
      editor: "zed",
    },
    {
      id: "preset:pdf",
      category: "document",
      presetId: "pdf",
      extensions: ["pdf"],
      editor: "custom",
      customAppPath: "  /Applications/PDF Expert.app ",
    },
  ];

  it("prefers compound extensions over trailing extensions and narrower rules over broader presets", () => {
    expect(matchFormatEditorRule("/work/types.d.ts", rules)?.id).toBe("custom:dts");
    expect(matchFormatEditorRule("/work/App.tsx:24", rules)?.id).toBe("custom:tsx");
    expect(matchFormatEditorRule("/work/index.ts", rules)?.id).toBe("preset:js-ts");
    expect(matchFormatEditorRule("/work/unknown.xyz", rules)).toBeNull();
    expect(matchFormatEditorRule("/work/report.pdf", [])).toBeNull();
  });

  it("checks editor availability and allowCustom before resolving", () => {
    expect(resolveFormatEditorForPath("/work/App.tsx", ["vscode", "cursor"], rules)).toEqual({
      editor: "vscode",
      rule: rules[1],
    });
    expect(resolveFormatEditorForPath("/work/App.tsx", ["cursor"], rules)).toBeNull();

    expect(
      resolveFormatEditorForPath("/work/report.pdf", ["cursor"], rules, { allowCustom: true }),
    ).toEqual({
      editor: "custom",
      customAppPath: "/Applications/PDF Expert.app",
      rule: rules[3],
    });
    expect(
      resolveFormatEditorForPath("/work/report.pdf", ["cursor"], rules, { allowCustom: false }),
    ).toBeNull();
  });

  it("defensively normalizes non-array and malformed stored values", () => {
    expect(normalizeStoredFormatRules("vscode")).toEqual([]);
    expect(normalizeStoredFormatRules(null)).toEqual([]);
    expect(
      normalizeStoredFormatRules([
        { id: "bad-cat", category: "video", extensions: ["mp4"], editor: "vscode" },
        { id: "bad-editor", category: "code", extensions: ["py"], editor: "not-an-editor" },
        { id: "bad-ext", category: "code", extensions: ["/bad"], editor: "vscode" },
        {
          id: "ok",
          category: "document",
          extensions: [" .PDF "],
          editor: "custom",
          customAppPath: "   /Applications/Preview.app  ",
        },
      ]),
    ).toEqual([
      {
        id: "ok",
        category: "document",
        extensions: ["pdf"],
        editor: "custom",
        customAppPath: "/Applications/Preview.app",
      },
    ]);
  });
});
