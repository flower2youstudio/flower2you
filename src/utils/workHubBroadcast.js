const BROADCAST_CHANNEL_NAME = 'flower2u_work_hub_sync';
const UUID_LIKE_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createTabInstanceId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const TAB_INSTANCE_ID = createTabInstanceId();
const listeners = new Set();
let sharedChannel = null;

function handleIncomingMessage(event) {
  const msg = event?.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.senderId === TAB_INSTANCE_ID) return;

  for (const listener of listeners) {
    try {
      listener(msg);
    } catch (err) {
      console.warn('[workHubBroadcast] listener error:', err);
    }
  }
}

function getSharedBroadcastChannel() {
  if (sharedChannel) return sharedChannel;
  if (typeof BroadcastChannel !== 'function') return null;

  try {
    const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.addEventListener('message', handleIncomingMessage);
    sharedChannel = channel;
    return sharedChannel;
  } catch {
    return null;
  }
}

export function isUuidLike(value) {
  return UUID_LIKE_REGEX.test(String(value || '').trim());
}

export function broadcastWorkHubSync(channel, detail = {}) {
  if (!channel) return;
  const bc = getSharedBroadcastChannel();
  if (!bc) return;

  try {
    bc.postMessage({
      channel,
      ...detail,
      senderId: TAB_INSTANCE_ID,
      localOnly: detail.localOnly !== false,
      timestamp: Date.now()
    });
  } catch {
    // Ignore BroadcastChannel post failures in restricted/private contexts
  }
}

export function subscribeWorkHubBroadcast(listener) {
  if (typeof listener !== 'function') {
    return () => {};
  }

  const bc = getSharedBroadcastChannel();
  if (!bc) {
    return () => {};
  }

  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
