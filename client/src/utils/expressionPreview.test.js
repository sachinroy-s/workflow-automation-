import { describe, it, expect } from 'vitest';
import { previewExpression, hasExpression } from './expressionPreview';

describe('expressionPreview', () => {
  const ctx = {
    currentJson: { name: 'FlowAI', stats: { runs: 12 } },
    nodeOutputsByName: {
      Trigger: [{ json: { source: 'webhook' } }],
    },
  };

  it('detects expressions', () => {
    expect(hasExpression('Hello {{ $json.name }}')).toBe(true);
    expect(hasExpression('plain text')).toBe(false);
  });

  it('resolves $json and $node expressions', () => {
    expect(previewExpression('{{ $json.stats.runs }}', ctx)).toBe(12);
    expect(
      previewExpression('{{ $json.name }} via {{ $node["Trigger"].json.source }}', ctx)
    ).toBe('FlowAI via webhook');
  });

  it('blocks prototype pollution', () => {
    expect(previewExpression('{{ $json.__proto__ }}', ctx)).toBeUndefined();
  });
});
