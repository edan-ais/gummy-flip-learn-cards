import { describe, expect, it } from 'vitest';
import { newMaterialText, organizeRequests, type BuildInputs } from './study-build';
const inputs: BuildInputs = { materials: [{ id: 'new', name: 'Chapter 2.pdf', mime: 'application/pdf', extracted_text: 'Water evaporates.', storage_path: null }], notes: [], context: [{ name: 'Chapter 1.pdf', mime: 'application/pdf', text: 'Ice is solid water.' }] };
describe('append-only organizing', () => {
  it('asks for new material only and retains old chapters as validation context', () => {
    const requests = organizeRequests(inputs);
    expect(newMaterialText(inputs)).not.toContain('Ice is solid water');
    expect(requests[0]?.content).toContain('EXISTING MATERIAL (validation only)');
    expect(requests[0]?.content).toContain('Ice is solid water.');
    expect(requests[0]?.instructions).toContain('Generate content ONLY for NEW MATERIAL');
  });
  it('includes only the pending personal notes supplied to the build', () => {
    const body = newMaterialText({ ...inputs, notes: [{ id: 'note', body: 'Water changes state.' }] });
    expect(body).toContain('STUDENT NOTES: personal note\nWater changes state.');
  });
});
