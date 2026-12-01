import { describe, expect, it } from 'vitest';
import {
  matchTargetsFuzzy,
  parseVoiceCommand,
} from '../../extension/src/voice/commandParser.js';

describe('Voice and keyboard command parser', () => {
  it('parses navigation intent and target slot', () => {
    expect(parseVoiceCommand('go to payments')).toEqual({
      type: 'navigate',
      target: 'payments',
    });
  });

  it('parses click intent', () => {
    expect(parseVoiceCommand('Click Proceed to Pay')).toEqual({
      type: 'click',
      target: 'proceed to pay',
    });
  });

  it('parses reading and heading commands', () => {
    expect(parseVoiceCommand('read the table')).toEqual({ type: 'read-table' });
    expect(parseVoiceCommand('list headings')).toEqual({ type: 'list-headings' });
    expect(parseVoiceCommand('next heading')).toEqual({ type: 'next-heading' });
  });

  it('parses profile and typography adjustments', () => {
    expect(parseVoiceCommand('increase text size')).toEqual({
      type: 'adjust-font',
      delta: 15,
    });
    expect(parseVoiceCommand('turn on dyslexia mode')).toEqual({
      type: 'toggle-profile',
      profile: 'dyslexia',
      enabled: true,
    });
    expect(parseVoiceCommand('high contrast off')).toEqual({
      type: 'toggle-high-contrast',
      enabled: false,
    });
  });

  it('fuzzy-matches misspelled targets via fuse.js', () => {
    const targets = [
      { label: 'Overview', role: 'button', selector: '#nav-1' },
      { label: 'Payments', role: 'button', selector: '#nav-payments' },
      { label: 'Download Passbook', role: 'button', selector: '#dl' },
    ];
    const matches = matchTargetsFuzzy('paymnts', targets);
    expect(matches[0]?.label).toBe('Payments');
  });
});
