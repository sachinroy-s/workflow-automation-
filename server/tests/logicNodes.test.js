const { loadNodes } = require('../nodes/registry');
const { executeWorkflow } = require('../engine/executor');

describe('Phase 6: Logic Nodes & Items-Array Handling', () => {
  beforeAll(() => {
    loadNodes({ force: true });
  });

  it('routes items through IF true/false ports and skips inactive branch', async () => {
    const workflow = {
      _id: 'wf_if',
      nodes: [
        {
          id: 't1',
          type: 'manual_trigger',
          name: 'Start',
          params: { payload: { tier: 'pro', amount: 100 } },
        },
        {
          id: 'if1',
          type: 'if_condition',
          name: 'Is Pro?',
          params: { leftValue: '{{ $json.tier }}', operator: 'equals', rightValue: 'pro' },
        },
        {
          id: 's_true',
          type: 'set_fields',
          name: 'Pro Path',
          params: { fields: { discount: 20 } },
        },
        {
          id: 's_false',
          type: 'set_fields',
          name: 'Free Path',
          params: { fields: { discount: 0 } },
        },
        {
          id: 'note1',
          type: 'sticky_note',
          name: 'Note',
          params: { text: 'Explains IF branching' },
        },
      ],
      connections: [
        { from: 't1', fromPort: 'main', to: 'if1', toPort: 'main' },
        { from: 'if1', fromPort: 'true', to: 's_true', toPort: 'main' },
        { from: 'if1', fromPort: 'false', to: 's_false', toPort: 'main' },
      ],
    };

    const res = await executeWorkflow({ workflow });
    expect(res.status).toBe('success');

    const trueRes = res.nodeResults.find((r) => r.nodeId === 's_true');
    const falseRes = res.nodeResults.find((r) => r.nodeId === 's_false');
    expect(trueRes.status).toBe('success');
    expect(trueRes.output[0].json.discount).toBe(20);
    expect(falseRes.status).toBe('skipped');
  });

  it('expands array with Loop Over Items, Filters items, Switches, Waits, and Merges', async () => {
    const workflow = {
      _id: 'wf_logic_pipeline',
      nodes: [
        {
          id: 't1',
          type: 'manual_trigger',
          name: 'Start',
          params: {
            payload: {
              orders: [
                { id: 1, total: 50, region: 'US' },
                { id: 2, total: 200, region: 'EU' },
                { id: 3, total: 300, region: 'US' },
              ],
            },
          },
        },
        {
          id: 'loop1',
          type: 'loop_items',
          name: 'Expand Orders',
          params: { arrayField: 'orders', batchSize: 2 },
        },
        {
          id: 'filter1',
          type: 'filter_items',
          name: 'High Value',
          params: { leftValue: '{{ $json.total }}', operator: 'greaterThan', rightValue: '100' },
        },
        {
          id: 'sw1',
          type: 'switch_node',
          name: 'By Region',
          params: { value: '{{ $json.region }}', case0Value: 'US', case1Value: 'EU' },
        },
        {
          id: 'wait1',
          type: 'wait_delay',
          name: 'Short Wait',
          params: { delayMs: 10 },
        },
        {
          id: 'merge1',
          type: 'merge_items',
          name: 'Merge All',
          params: { mode: 'append' },
        },
      ],
      connections: [
        { from: 't1', fromPort: 'main', to: 'loop1', toPort: 'main' },
        { from: 'loop1', fromPort: 'main', to: 'filter1', toPort: 'main' },
        { from: 'filter1', fromPort: 'main', to: 'sw1', toPort: 'main' },
        { from: 'sw1', fromPort: 'case0', to: 'wait1', toPort: 'main' },
        { from: 'wait1', fromPort: 'main', to: 'merge1', toPort: 'input1' },
        { from: 'sw1', fromPort: 'case1', to: 'merge1', toPort: 'input2' },
      ],
    };

    const res = await executeWorkflow({ workflow });
    expect(res.status).toBe('success');

    const loopRes = res.nodeResults.find((r) => r.nodeId === 'loop1');
    expect(loopRes.output).toHaveLength(3);
    expect(loopRes.output[0].json._loop.total).toBe(3);

    const filterRes = res.nodeResults.find((r) => r.nodeId === 'filter1');
    expect(filterRes.output).toHaveLength(2); // orders 2 and 3

    const mergeRes = res.nodeResults.find((r) => r.nodeId === 'merge1');
    expect(mergeRes.output).toHaveLength(2); // US order 3 + EU order 2
  });
});
