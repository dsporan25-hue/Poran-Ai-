import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatMemoriesForPrompt,
  isDuplicateMemory,
  normalizeMemoryTags,
  retrieveRelevantMemories,
} from './memory';
import type { MemoryItem } from '../types';

const sampleMemories: MemoryItem[] = [
  {
    id: 'm1',
    category: 'instruction',
    content: 'Always reply concisely with bullet points when explaining code.',
    tags: ['coding', 'style'],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'm2',
    category: 'project',
    content: 'Building PORAN AI Android assistant in Kotlin and Gradle.',
    tags: ['android', 'poran'],
    createdAt: '2026-01-02T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
  },
  {
    id: 'm3',
    category: 'note',
    content: 'Favorite tea is ginger lemon tea in the evening.',
    tags: ['food', 'tea'],
    createdAt: '2026-01-03T00:00:00Z',
    updatedAt: '2026-01-03T00:00:00Z',
  },
];

test('prioritizes instruction and topic-matching memories', () => {
  const top = retrieveRelevantMemories(sampleMemories, 'Fix my Android Gradle build error', 2);
  assert.equal(top.length, 2);
  const ids = top.map((m) => m.id);
  assert.ok(ids.includes('m2'));
  assert.ok(ids.includes('m1'));
});

test('normalizes tags deduplicating and lowercasing', () => {
  const tags = normalizeMemoryTags('Android, coding,  ANDROID , Kotlin');
  assert.deepEqual(tags, ['android', 'coding', 'kotlin']);
});

test('detects duplicate memory content case-insensitively', () => {
  assert.equal(
    isDuplicateMemory(sampleMemories, '  favorite tea is ginger lemon tea in the evening. '),
    true
  );
  assert.equal(isDuplicateMemory(sampleMemories, 'Brand new preference'), false);
});

test('formats memories cleanly for system prompt injection', () => {
  const formatted = formatMemoriesForPrompt([sampleMemories[0]]);
  assert.ok(formatted.includes('[Instruction]'));
  assert.ok(formatted.includes('bullet points'));
});
