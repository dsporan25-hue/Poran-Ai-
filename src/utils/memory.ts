import type { MemoryCategory, MemoryItem } from '../types';

const MAX_MEMORY_CONTENT_LENGTH = 600;
const MAX_TAGS = 8;

function tokenize(text: string): Set<string> {
  const cleaned = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .trim();
  if (!cleaned) return new Set();
  return new Set(cleaned.split(/\s+/).filter((t) => t.length >= 2));
}

export function normalizeMemoryContent(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, MAX_MEMORY_CONTENT_LENGTH);
}

export function normalizeMemoryTags(rawTags: string[] | string): string[] {
  const arr = Array.isArray(rawTags)
    ? rawTags
    : rawTags.split(',').map((t) => t.trim());
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of arr) {
    const clean = tag.trim().toLowerCase().slice(0, 32);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

export function retrieveRelevantMemories(
  memories: MemoryItem[],
  query: string,
  limit = 6
): MemoryItem[] {
  if (memories.length === 0) return [];
  const queryTokens = tokenize(query);

  const scored = memories.map((mem) => {
    let score = 0;
    // Instructions and preferences are always high priority for personal AI behavior.
    if (mem.category === 'instruction') score += 3;
    if (mem.category === 'preference') score += 2.5;
    if (mem.category === 'project') score += 1;

    if (queryTokens.size > 0) {
      const contentTokens = tokenize(mem.content);
      const tagTokens = new Set(mem.tags.map((t) => t.toLowerCase()));
      for (const token of queryTokens) {
        if (tagTokens.has(token)) score += 3;
        if (contentTokens.has(token)) score += 1.5;
      }
    }

    const updatedMs = Date.parse(mem.updatedAt || mem.createdAt || '') || 0;
    return { mem, score, updatedMs };
  });

  return scored
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.updatedMs - a.updatedMs;
    })
    .slice(0, Math.max(1, limit))
    .map((entry) => entry.mem);
}

export function formatMemoriesForPrompt(memories: MemoryItem[]): string {
  if (memories.length === 0) return '';
  const labels: Record<MemoryCategory, string> = {
    preference: 'Preference',
    instruction: 'Instruction',
    fact: 'Key Fact',
    note: 'Personal Note',
    project: 'Project/Task',
  };
  return memories
    .map((m) => `- [${labels[m.category]}] ${m.content.slice(0, 300)}`)
    .join('\n');
}

export function isDuplicateMemory(existing: MemoryItem[], content: string): boolean {
  const norm = normalizeMemoryContent(content).toLowerCase();
  if (!norm) return true;
  return existing.some(
    (item) => normalizeMemoryContent(item.content).toLowerCase() === norm
  );
}
