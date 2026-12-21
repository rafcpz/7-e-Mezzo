import { runChannelContract } from './channel.contract';
import { createLocalChannel, memoryBackend } from './localChannel';

runChannelContract('local channel', () => {
  const backend = memoryBackend();
  return {
    host: createLocalChannel({ backend, deviceId: 'host-device' }),
    other: createLocalChannel({ backend, deviceId: 'other-device' }),
    viewer: createLocalChannel({ backend, deviceId: 'viewer-device' }),
  };
});
