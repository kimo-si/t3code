import { CUSTOM_EDITOR_ID, EDITORS, EditorId } from "@t3tools/contracts";
import { parseFileUrlHref, splitFilePathPosition } from "@t3tools/shared/fileLinks";
import { safeDecodeURIComponent } from "@t3tools/shared/markdownLinks";
import * as Schema from "effect/Schema";
import { msg } from "gt-react";

import { getLocalStorageItem, useLocalStorage } from "./hooks/useLocalStorage";
import { m, type MessageResolver } from "./i18n/messages";

export const FILE_FORMAT_EDITOR_RULES_KEY = "t3code:editor-format-rules";

export const FileFormatCategory = Schema.Literals(["code", "document"]);
export type FileFormatCategory = typeof FileFormatCategory.Type;

export const FileFormatEditorRule = Schema.Struct({
  id: Schema.String,
  category: FileFormatCategory,
  presetId: Schema.optional(Schema.String),
  label: Schema.optional(Schema.String),
  extensions: Schema.Array(Schema.String),
  editor: EditorId,
  customAppPath: Schema.optional(Schema.String),
});
export type FileFormatEditorRule = typeof FileFormatEditorRule.Type;

export const FileFormatEditorRulesSchema = Schema.Array(FileFormatEditorRule);

export interface FileFormatPreset {
  readonly id: string;
  readonly category: FileFormatCategory;
  readonly label: string;
  readonly extensions: readonly string[];
  readonly preferSystemDefault?: boolean;
}

export const FILE_FORMAT_PRESETS: ReadonlyArray<FileFormatPreset> = [
  {
    id: "python",
    category: "code",
    label: "Python",
    extensions: ["py", "pyi", "pyw", "ipynb"],
  },
  {
    id: "java",
    category: "code",
    label: "Java",
    extensions: ["java"],
  },
  {
    id: "javascript-typescript",
    category: "code",
    label: "JavaScript / TypeScript",
    extensions: ["js", "jsx", "mjs", "cjs", "ts", "tsx", "mts", "cts"],
  },
  {
    id: "go",
    category: "code",
    label: "Go",
    extensions: ["go"],
  },
  {
    id: "rust",
    category: "code",
    label: "Rust",
    extensions: ["rs"],
  },
  {
    id: "c-cpp",
    category: "code",
    label: "C / C++",
    extensions: ["c", "h", "cpp", "cc", "cxx", "hpp", "hh", "hxx"],
  },
  {
    id: "csharp",
    category: "code",
    label: "C#",
    extensions: ["cs", "csx"],
  },
  {
    id: "kotlin",
    category: "code",
    label: "Kotlin",
    extensions: ["kt", "kts"],
  },
  {
    id: "swift",
    category: "code",
    label: "Swift",
    extensions: ["swift"],
  },
  {
    id: "php",
    category: "code",
    label: "PHP",
    extensions: ["php"],
  },
  {
    id: "ruby",
    category: "code",
    label: "Ruby",
    extensions: ["rb", "rake"],
  },
  {
    id: "shell",
    category: "code",
    // oxlint-disable-next-line t3code/no-untranslated-copy -- language/format preset name
    label: "Shell",
    extensions: ["sh", "bash", "zsh", "fish", "ps1"],
  },
  {
    id: "sql",
    category: "code",
    label: "SQL",
    extensions: ["sql"],
  },
  {
    id: "web-styles",
    category: "code",
    label: msg("CSS / Styles"),
    extensions: ["css", "scss", "sass", "less"],
  },
  {
    id: "data-config",
    category: "code",
    // oxlint-disable-next-line t3code/no-untranslated-copy -- format acronyms stay technical literals
    label: "JSON / YAML / TOML / XML",
    extensions: ["json", "jsonc", "yaml", "yml", "toml", "xml"],
  },
  {
    id: "markdown",
    category: "document",
    label: "Markdown",
    extensions: ["md", "mdx", "markdown"],
  },
  {
    id: "pdf",
    category: "document",
    label: "PDF",
    extensions: ["pdf"],
    preferSystemDefault: true,
  },
  {
    id: "word",
    category: "document",
    label: msg("Word / Rich Text"),
    extensions: ["doc", "docx", "odt", "rtf"],
    preferSystemDefault: true,
  },
  {
    id: "spreadsheet",
    category: "document",
    label: msg("Spreadsheets"),
    extensions: ["xls", "xlsx", "ods", "csv", "tsv"],
    preferSystemDefault: true,
  },
  {
    id: "presentation",
    category: "document",
    label: msg("Presentations"),
    extensions: ["ppt", "pptx", "odp", "key"],
    preferSystemDefault: true,
  },
  {
    id: "html",
    category: "document",
    label: "HTML",
    extensions: ["html", "htm"],
  },
  {
    id: "plaintext",
    category: "document",
    label: msg("Plain Text / Logs"),
    extensions: ["txt", "log"],
  },
  {
    id: "epub",
    category: "document",
    label: "ePub",
    extensions: ["epub"],
    preferSystemDefault: true,
  },
];

const EMPTY_RULES: ReadonlyArray<FileFormatEditorRule> = [];
const FILE_EXTENSION_PATTERN = /^[a-z0-9][a-z0-9._+-]*$/;
const VALID_EDITOR_IDS = new Set<string>([CUSTOM_EDITOR_ID, ...EDITORS.map((editor) => editor.id)]);
const PRESET_BY_ID = new Map(FILE_FORMAT_PRESETS.map((preset) => [preset.id, preset]));

export function normalizeCustomEditorPath(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

export function normalizeFileExtension(token: string): string | null {
  const normalized = token
    .trim()
    .replace(/^[*.\s]+/, "")
    .replace(/\.+$/, "")
    .toLowerCase();
  if (!normalized || normalized.includes("..") || !FILE_EXTENSION_PATTERN.test(normalized)) {
    return null;
  }
  return normalized;
}

export function parseFormatExtensions(raw: string): readonly string[] {
  return deduplicateExtensions(raw.split(/[\s,;；，、|]+/));
}

function deduplicateExtensions(tokens: readonly unknown[]): readonly string[] {
  const seen = new Set<string>();
  const extensions: string[] = [];
  for (const token of tokens) {
    if (typeof token !== "string") continue;
    const normalized = normalizeFileExtension(token);
    if (normalized === null || seen.has(normalized)) continue;
    seen.add(normalized);
    extensions.push(normalized);
  }
  return extensions;
}

export function formatExtensionsDisplay(extensions: readonly string[]): string {
  return extensions.map((extension) => `.${extension}`).join(", ");
}

export function fileExtensionCandidates(targetPath: string): readonly string[] {
  const trimmed = targetPath.trim();
  if (!trimmed) return [];

  let cleanedPath: string;
  if (/^file:\/\//iu.test(trimmed)) {
    const uri = parseFileUrlHref(trimmed);
    if (uri === null) return [];
    cleanedPath = splitFilePathPosition(safeDecodeURIComponent(uri.path)).path;
  } else {
    cleanedPath = splitFilePathPosition(trimmed.replace(/#L\d.*$/i, "")).path;
  }

  if (!cleanedPath || cleanedPath.endsWith("/") || cleanedPath.endsWith("\\")) {
    return [];
  }

  const slashIndex = Math.max(cleanedPath.lastIndexOf("/"), cleanedPath.lastIndexOf("\\"));
  const basename = slashIndex === -1 ? cleanedPath : cleanedPath.slice(slashIndex + 1);
  if (!basename) return [];

  const candidates: string[] = [];
  const seen = new Set<string>();
  for (let index = 1; index < basename.length; index += 1) {
    if (basename[index] !== ".") continue;
    const candidate = normalizeFileExtension(basename.slice(index + 1));
    if (candidate === null || seen.has(candidate)) continue;
    seen.add(candidate);
    candidates.push(candidate);
  }
  return candidates;
}

function isValidEditorId(value: string): value is EditorId {
  return VALID_EDITOR_IDS.has(value);
}

export function normalizeStoredFormatRules(raw: unknown): readonly FileFormatEditorRule[] {
  if (!Array.isArray(raw)) {
    return EMPTY_RULES;
  }
  const normalized: FileFormatEditorRule[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const record = item as Record<string, unknown>;
    if (
      typeof record.id !== "string" ||
      (record.category !== "code" && record.category !== "document") ||
      !Array.isArray(record.extensions) ||
      typeof record.editor !== "string" ||
      !isValidEditorId(record.editor)
    ) {
      continue;
    }
    const extensions = deduplicateExtensions(record.extensions);
    if (extensions.length === 0) continue;
    const presetId =
      typeof record.presetId === "string" && record.presetId.length > 0
        ? record.presetId
        : undefined;
    const label =
      typeof record.label === "string" && record.label.trim().length > 0
        ? record.label.trim()
        : undefined;
    const customAppPath =
      typeof record.customAppPath === "string"
        ? (normalizeCustomEditorPath(record.customAppPath) ?? undefined)
        : undefined;
    normalized.push({
      id: record.id,
      category: record.category,
      extensions,
      editor: record.editor,
      ...(presetId === undefined ? {} : { presetId }),
      ...(label === undefined ? {} : { label }),
      ...(customAppPath === undefined ? {} : { customAppPath }),
    });
  }
  return normalized;
}

export function matchFormatEditorRule(
  targetPath: string,
  rules: readonly FileFormatEditorRule[],
): FileFormatEditorRule | null {
  if (rules.length === 0) return null;
  const candidates = fileExtensionCandidates(targetPath);
  if (candidates.length === 0) return null;

  for (const candidate of candidates) {
    let bestRule: FileFormatEditorRule | null = null;
    for (const rule of rules) {
      if (!rule.extensions.includes(candidate)) continue;
      if (bestRule === null || rule.extensions.length < bestRule.extensions.length) {
        bestRule = rule;
      }
    }
    if (bestRule !== null) {
      return bestRule;
    }
  }
  return null;
}

export function isFormatEditorRuleAvailable(
  rule: FileFormatEditorRule,
  availableEditors: readonly EditorId[],
  options?: { readonly allowCustom?: boolean },
): boolean {
  if (rule.editor === CUSTOM_EDITOR_ID) {
    return (options?.allowCustom ?? true) && normalizeCustomEditorPath(rule.customAppPath) !== null;
  }
  return availableEditors.includes(rule.editor);
}

export interface ResolvedFormatEditor {
  readonly editor: EditorId;
  readonly customAppPath?: string;
  readonly rule: FileFormatEditorRule;
}

export function resolveFormatEditorForPath(
  targetPath: string,
  availableEditors: readonly EditorId[],
  rules: readonly FileFormatEditorRule[],
  options?: { readonly allowCustom?: boolean },
): ResolvedFormatEditor | null {
  if (rules.length === 0) return null;
  const rule = matchFormatEditorRule(targetPath, rules);
  if (rule === null || !isFormatEditorRuleAvailable(rule, availableEditors, options)) {
    return null;
  }
  if (rule.editor === CUSTOM_EDITOR_ID) {
    const customAppPath = normalizeCustomEditorPath(rule.customAppPath);
    if (customAppPath === null) return null;
    return { editor: CUSTOM_EDITOR_ID, customAppPath, rule };
  }
  return { editor: rule.editor, rule };
}

export function readFileFormatEditorRules(): readonly FileFormatEditorRule[] {
  try {
    return normalizeStoredFormatRules(
      getLocalStorageItem(FILE_FORMAT_EDITOR_RULES_KEY, FileFormatEditorRulesSchema),
    );
  } catch (error) {
    console.warn("Could not read the file format editor rules.", error);
    return EMPTY_RULES;
  }
}

export function useFileFormatEditorRules() {
  const [rawRules, setRawRules] = useLocalStorage(
    FILE_FORMAT_EDITOR_RULES_KEY,
    EMPTY_RULES,
    FileFormatEditorRulesSchema,
  );
  const setRules = (
    next:
      | readonly FileFormatEditorRule[]
      | ((current: readonly FileFormatEditorRule[]) => readonly FileFormatEditorRule[]),
  ) => {
    if (typeof next === "function") {
      setRawRules((current) => next(normalizeStoredFormatRules(current)));
    } else {
      setRawRules(next);
    }
  };
  return [normalizeStoredFormatRules(rawRules), setRules] as const;
}

export function formatRuleDisplayLabel(
  rule: FileFormatEditorRule,
  resolve: MessageResolver = m,
): string {
  const preset = rule.presetId ? PRESET_BY_ID.get(rule.presetId) : undefined;
  if (preset) {
    return resolve(preset.label);
  }
  const trimmedLabel = rule.label?.trim();
  if (trimmedLabel && trimmedLabel.length > 0) {
    return trimmedLabel;
  }
  return formatExtensionsDisplay(rule.extensions);
}

export function hasExactExtensionSet(
  rules: readonly FileFormatEditorRule[],
  extensions: readonly string[],
  excludeRuleId?: string,
): boolean {
  const targetKey = [...extensions].toSorted().join("\u0000");
  return rules.some(
    (rule) =>
      rule.id !== excludeRuleId && [...rule.extensions].toSorted().join("\u0000") === targetKey,
  );
}
