import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTranscript, toolSummary } from '../server/detail.ts';

test('transcript becomes an activity feed: text, tool calls with their results, errors', () => {
  const lines = [
    JSON.stringify({ type: 'user', timestamp: 't0', message: { content: '/ticket-work RPI-1 --resume' } }),
    JSON.stringify({ type: 'assistant', timestamp: 't1', message: { content: [{ type: 'text', text: 'Building.' },
      { type: 'tool_use', id: 'a', name: 'PowerShell', input: { command: 'dcc32 x', description: 'Build the server' } }] } }),
    JSON.stringify({ type: 'user', timestamp: 't2', message: { content: [{ type: 'tool_result', tool_use_id: 'a', content: 'Compiled.' }] } }),
    JSON.stringify({ type: 'user', timestamp: 't3', isSidechain: true, message: { content: [{ type: 'tool_result', tool_use_id: 'b', is_error: true, content: [{ type: 'text', text: 'boom' }] }] } }),
    'not json',
    JSON.stringify({ type: 'api-request', timestamp: 't4' }),
  ];
  assert.deepEqual(parseTranscript(lines), [
    { at: 't0', kind: 'prompt', text: '/ticket-work RPI-1 --resume' },
    { at: 't1', kind: 'text', text: 'Building.', side: false },
    { at: 't1', kind: 'tool', tool: 'PowerShell', text: 'Build the server', side: false },
    { at: 't2', kind: 'result', tool: 'PowerShell', text: 'Compiled.', side: false },
    { at: 't3', kind: 'error', tool: undefined, text: 'boom', side: true },
  ]);
  assert.equal(parseTranscript(lines, 2).length, 2);
});

test('tool summary prefers the description, then command, path or pattern', () => {
  assert.equal(toolSummary('Read', { file_path: 'C:\\a.pas' }), 'C:\\a.pas');
  assert.equal(toolSummary('Grep', { pattern: 'x+' }), 'x+');
  assert.equal(toolSummary('X', null), '');
});
