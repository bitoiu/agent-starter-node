import { ParticipantKind } from '@livekit/rtc-node';

type SipParticipant = {
  identity: string;
  kind: ParticipantKind;
};

export type RoomForTransfer = {
  name: string | undefined;
  remoteParticipants: ReadonlyMap<string, SipParticipant>;
};

export type TransferApi = {
  sip: {
    transferSipParticipant: (
      roomName: string,
      participantIdentity: string,
      transferTo: string,
      options: { playDialtone: boolean },
    ) => Promise<unknown>;
  };
};

export type TransferResult =
  | { ok: true }
  | { ok: false; reason: 'no active SIP caller to transfer' | 'room name is unavailable' };

export function findSipCaller(room: RoomForTransfer): SipParticipant | undefined {
  return Array.from(room.remoteParticipants.values()).find(
    (participant) => participant.kind === ParticipantKind.SIP,
  );
}

export async function transferSipCaller(
  room: RoomForTransfer,
  api: TransferApi,
  transferTo: string,
): Promise<TransferResult> {
  const sipParticipant = findSipCaller(room);

  if (!sipParticipant) {
    return { ok: false, reason: 'no active SIP caller to transfer' };
  }

  if (!room.name) {
    return { ok: false, reason: 'room name is unavailable' };
  }

  await api.sip.transferSipParticipant(room.name, sipParticipant.identity, transferTo, {
    playDialtone: true, 
  });

  return { ok: true };
}
