// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GroupDetail } from './GroupDetail';
import { useWorkflowStore } from '@/stores/workflow-store';
import type { WorkflowEvent } from '@/types/events';

let host: HTMLDivElement;
let root: Root;

function send(type: WorkflowEvent['type'], data: Record<string, unknown>) {
  useWorkflowStore.getState().processEvent({ type, timestamp: 1, data });
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  useWorkflowStore.setState(useWorkflowStore.getInitialState(), true);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it('dives into the allocated second duplicate slot and falls back for old recordings', () => {
  send('workflow_started', { name: 'root', agents: [], routes: [], for_each_groups: [{ name: 'batch' }], entry_point: 'batch' });
  send('for_each_item_started', { group_name: 'batch', item_key: 'same', index: 0 });
  send('for_each_item_started', { group_name: 'batch', item_key: 'same', index: 1, slot_key: 'batch[same#1]' });
  send('subworkflow_started', { agent_name: 'batch', item_key: 'same', iteration: 1, workflow: 'first.yaml', slot_key: 'batch[same]', parent_path: [] });
  send('subworkflow_started', { agent_name: 'batch', item_key: 'same', iteration: 2, workflow: 'second.yaml', slot_key: 'batch[same#1]', parent_path: [] });
  const state = useWorkflowStore.getState();
  expect(state.nodes.batch!.for_each_items!.map((i) => i.key)).toEqual(['same', 'same']);
  const group = state.nodes.batch!;
  act(() => useWorkflowStore.setState({ nodes: { ...state.nodes, batch: {
    ...group, for_each_items: group.for_each_items!.map((i, index) => index === 0 ? { ...i, slotKey: undefined } : i),
  } } }));
  act(() => root.render(createElement(GroupDetail, { node: useWorkflowStore.getState().nodes.batch! })));
  const buttons = host.querySelectorAll<HTMLButtonElement>('button[title^="Dive into"]');
  expect(buttons).toHaveLength(2);
  act(() => buttons[1]!.click());
  expect(useWorkflowStore.getState().viewContextPath).toEqual([1]);
  act(() => useWorkflowStore.getState().navigateToContext([]));
  act(() => host.querySelectorAll<HTMLButtonElement>('button[title^="Dive into"]')[0]!.click());
  expect(useWorkflowStore.getState().viewContextPath).toEqual([0]);
});
