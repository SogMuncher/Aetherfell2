// PeerJS setup for co-op: signalling server choice, host codes, this browser's lasting friend id, plain words for network problems
import type { DataConnection, PeerOptions } from 'peerjs';

export const PREFIX = 'aetherfell2-';

/**
 * Signalling server. Defaults to the free public PeerJS cloud. `?peer=host:port` in the URL points
 * at a self-hosted PeerServer instead (handy for LAN parties or locked-down networks).
 */
export function peerOptions(): PeerOptions {
  const custom = new URLSearchParams(location.search).get('peer');
  if (!custom) return { debug: 0 };
  const [host, port] = custom.split(':');
  return { host: host || 'localhost', port: Number(port) || 9000, path: '/', secure: location.protocol === 'https:', debug: 0 };
}

export function makeCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)] ?? 'A';
  return s;
}

/** This browser's lasting co-op id, so a host keeps our character for us between sessions. */
export function friendId(): string {
  const KEY = 'aetherfell2.friendId';
  try {
    const have = localStorage.getItem(KEY);
    if (have && /^[a-z0-9]{8,32}$/.test(have)) return have;
    let id = '';
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < 16; i++) id += chars[Math.floor(Math.random() * chars.length)] ?? 'a';
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    return '';
  }
}

/** A PeerJS error type in plain words for the player. */
export function netProblem(type: string): string {
  switch (type) {
    case 'peer-unavailable':
      return 'No open game has that code. Check the code, and that your friend is hosting right now.';
    case 'network':
    case 'server-error':
    case 'socket-error':
    case 'socket-closed':
      return 'Could not reach the meeting server. Check your internet, then try again.';
    case 'negotiation-failed':
      return 'Found your friend, but your two networks would not link up. Try again, or another network.';
    case 'browser-incompatible':
    case 'webrtc':
      return 'This browser cannot play co-op (no WebRTC).';
    default:
      return `Network problem (${type}). Try again.`;
  }
}

/** The fast road's channel number. Both ends open it on the sure road's own link, so it needs no handshake of its own. */
const FAST_ID = 512;
/**
 * Nothing new goes on a road while more than this (bytes) still waits to leave: a snapshot is skipped (the next one
 * replaces it) rather than queued, so a slow line never builds up seconds of old news.
 */
export const BACKLOG = 64 * 1024;

/**
 * The fast road: unordered, and a lost message is never sent again (PeerJS's own "unreliable" option still resends
 * forever, which is what let delays grow without end). Both ends call this once the sure road is open.
 */
export function openFast(conn: DataConnection, onData: (data: unknown) => void): RTCDataChannel | null {
  try {
    const ch = conn.peerConnection.createDataChannel('fast', { negotiated: true, id: FAST_ID, ordered: false, maxRetransmits: 0 });
    ch.binaryType = 'arraybuffer';
    ch.onmessage = (ev: MessageEvent<unknown>) => onData(ev.data);
    return ch;
  } catch {
    return null;
  }
}

/** Sends packed bytes on the fast road if it is open and not backed up; false when it was not sent. */
export function sendFast(ch: RTCDataChannel | null, bytes: Uint8Array): boolean {
  if (!ch || ch.readyState !== 'open' || ch.bufferedAmount > BACKLOG) return false;
  ch.send(bytes as Uint8Array<ArrayBuffer>);
  return true;
}

/** The sure road has room: nothing waits in PeerJS's own queue and little in the channel's. */
export function sureHasRoom(conn: DataConnection): boolean {
  return conn.open && ((conn as { bufferSize?: number }).bufferSize ?? 0) === 0 && (conn.dataChannel?.bufferedAmount ?? 0) <= BACKLOG;
}
