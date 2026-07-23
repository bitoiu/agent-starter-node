import { ParticipantKind } from '@livekit/rtc-node';
import { describe, expect, it, vi } from 'vitest';
import { transferSipCaller } from './transfer.ts';

describe('transferSipCaller', () => {
  it('transfers the SIP caller using its room identity', async () => {
    const transferSipParticipant = vi.fn().mockResolvedValue(undefined);
    const room = {
      name: 'inbound-call-room',
      remoteParticipants: new Map([
        ['web-user', { identity: 'web-user', kind: ParticipantKind.STANDARD }],
        ['caller-dispatch-id', { identity: 'caller-dispatch-id', kind: ParticipantKind.SIP }],
      ]),
    };

    const result = await transferSipCaller(
      room,
      { sip: { transferSipParticipant } },
      'tel:+14155550123',
    );

    expect(transferSipParticipant).toHaveBeenCalledWith(
      'inbound-call-room',
      'caller-dispatch-id',
      'tel:+14155550123',
      { playDialtone: false },
    );
    expect(result).toEqual({ ok: true });
  });

  it('does not call the API when no SIP caller is active', async () => {
    const transferSipParticipant = vi.fn().mockResolvedValue(undefined);
    const room = {
      name: 'web-room',
      remoteParticipants: new Map([
        ['web-user', { identity: 'web-user', kind: ParticipantKind.STANDARD }],
      ]),
    };

    const result = await transferSipCaller(
      room,
      { sip: { transferSipParticipant } },
      'tel:+14155550123',
    );

    expect(transferSipParticipant).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: false, reason: 'no active SIP caller to transfer' });
  });
});
