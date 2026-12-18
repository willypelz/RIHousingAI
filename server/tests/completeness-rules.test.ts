import { describe, it, expect } from 'vitest';
import { signatureConcern, unitCountConcern, evidenceInText } from '../src/modules/completenessRules.js';

describe('signature check', () => {
  it('accepts a signed line with a name', () => {
    expect(signatureConcern('Owner (sign here): J. Smith')).toBeNull();
    expect(signatureConcern('Signature: Jane Doe\nDate: 2026-05-01')).toBeNull();
    expect(signatureConcern('This form must be signed by the owner.\nSignature: Jane Doe')).toBeNull();
  });
  it('flags a blank signature line', () => {
    expect(signatureConcern('Applicant signature: ____________\nDate:')).not.toBeNull();
    expect(signatureConcern('Signed:\nDate: 2026-05-01')).not.toBeNull();
  });
  it('flags an unsigned document', () => {
    expect(signatureConcern('Unsigned draft for review')).not.toBeNull();
  });
  it('flags text with no signature wording', () => {
    expect(signatureConcern('Master plan application for 10 units')).not.toBeNull();
  });
  it('does not mistake "design" for a signature', () => {
    expect(signatureConcern('Site design narrative')).not.toBeNull();
  });
});

describe('unit count check (registered: 10 units)', () => {
  it('accepts a matching count', () => {
    expect(unitCountConcern('Proposed: 10 dwelling units on 2.1 acres', 10)).toBeNull();
  });
  it('uses a labelled total over other counts', () => {
    expect(unitCountConcern('HVAC: 2 units per floor; total dwelling units: 10', 10)).toBeNull();
    expect(unitCountConcern('Phase 1 includes 6 units; phase 2 adds 4 units (10 total)', 10)).toBeNull();
    expect(unitCountConcern('Total units: 12', 10)).not.toBeNull();
  });
  it('accepts phased counts that add up', () => {
    expect(unitCountConcern('Phase 1: 6 units. Phase 2: 4 units.', 10)).toBeNull();
  });
  it('ignores "units per" rates', () => {
    expect(unitCountConcern('2 units per floor', 10)).toBeNull();
  });
  it('flags a real mismatch', () => {
    expect(unitCountConcern('The building contains 8 dwelling units.', 10)?.detail).toContain('8 units');
  });
});

describe('model evidence must be in the document', () => {
  const doc = 'Applicant: Mendon Road LLC.\nThe stormwater plan is attached as Exhibit C.';
  it('accepts a verbatim quote', () => {
    expect(evidenceInText('"The stormwater plan is attached as Exhibit C."', doc)).toBe(true);
  });
  it('rejects an invented quote', () => {
    expect(evidenceInText('"The traffic study is attached as Exhibit D."', doc)).toBe(false);
  });
  it('rejects very short evidence', () => {
    expect(evidenceInText('"Exhibit C"', doc)).toBe(false);
  });
});
