import { describe, it, expect, vi } from 'vitest';
import type { ChannelStatus, SyncChannel } from './channel';

const STATUSES: ChannelStatus[] = ['connecting', 'live', 'offline'];

/** Contract tests every SyncChannel must pass. `host` and `other` are two different devices. */
export function runChannelContract(
  name: string,
  make: () => { host: SyncChannel; other: SyncChannel; viewer: SyncChannel },
): void {
  describe(`channel contract: ${name}`, () => {
    const room = () => 'room-' + Math.random().toString(36).slice(2);

    function listen(channel: SyncChannel, roomId: string) {
      const onJson = vi.fn<(json: string | null) => void>();
      const onStatus = vi.fn<(status: ChannelStatus) => void>();
      const stop = channel.watch(roomId, { onJson, onStatus });
      const last = () => onJson.mock.calls[onJson.mock.calls.length - 1]?.[0];
      return { onJson, onStatus, stop, last };
    }

    it('the host is told about the connection at once', () => {
      const { host } = make();
      const onStatus = vi.fn<(status: ChannelStatus) => void>();
      const stop = host.watchConnection(onStatus);
      expect(onStatus).toHaveBeenCalled();
      for (const [status] of onStatus.mock.calls) expect(STATUSES).toContain(status);
      stop();
    });

    it('a viewer sees the latest published json', async () => {
      const { host, viewer } = make();
      const id = room();
      await host.publish(id, '{"v":1}');
      await host.publish(id, '{"v":2}');
      const w = listen(viewer, id);
      expect(w.last()).toBe('{"v":2}');
      w.stop();
    });

    it('watching a room that does not exist gives null', () => {
      const { viewer } = make();
      const w = listen(viewer, room());
      expect(w.onJson).toHaveBeenCalled();
      expect(w.last()).toBeNull();
      w.stop();
    });

    it('the viewer is told about every later publish', async () => {
      const { host, viewer } = make();
      const id = room();
      const w = listen(viewer, id);
      await host.publish(id, '{"v":1}');
      expect(w.last()).toBe('{"v":1}');
      await host.publish(id, '{"v":2}');
      expect(w.last()).toBe('{"v":2}');
      w.stop();
    });

    it('closing the room tells viewers null and the room is gone', async () => {
      const { host, viewer } = make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const w = listen(viewer, id);
      await host.closeRoom(id);
      expect(w.last()).toBeNull();
      w.stop();
      const again = listen(viewer, id);
      expect(again.last()).toBeNull();
      again.stop();
    });

    it('another device cannot publish to a room it does not own', async () => {
      const { host, other, viewer } = make();
      const id = room();
      await host.publish(id, '{"owner":"host"}');
      await expect(other.publish(id, '{"owner":"other"}')).rejects.toBeDefined();
      const w = listen(viewer, id);
      expect(w.last()).toBe('{"owner":"host"}');
      w.stop();
    });

    it('another device cannot close a room it does not own', async () => {
      const { host, other, viewer } = make();
      const id = room();
      await host.publish(id, '{"v":1}');
      await other.closeRoom(id);
      const w = listen(viewer, id);
      expect(w.last()).toBe('{"v":1}');
      w.stop();
    });

    it('unsubscribing stops the updates', async () => {
      const { host, viewer } = make();
      const id = room();
      await host.publish(id, '{"v":1}');
      const w = listen(viewer, id);
      w.stop();
      const calls = w.onJson.mock.calls.length;
      await host.publish(id, '{"v":2}');
      await host.closeRoom(id);
      expect(w.onJson.mock.calls.length).toBe(calls);
    });

    it('a room can be created again after it was closed', async () => {
      const { host, other, viewer } = make();
      const id = room();
      await host.publish(id, '{"v":1}');
      await host.closeRoom(id);
      await other.publish(id, '{"v":2}');
      const w = listen(viewer, id);
      expect(w.last()).toBe('{"v":2}');
      w.stop();
    });

    it('status is reported', () => {
      const { viewer } = make();
      const w = listen(viewer, room());
      expect(w.onStatus).toHaveBeenCalled();
      for (const [status] of w.onStatus.mock.calls) expect(STATUSES).toContain(status);
      w.stop();
    });
  });
}
