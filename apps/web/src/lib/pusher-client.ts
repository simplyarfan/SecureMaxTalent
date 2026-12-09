import PusherClient from "pusher-js";

let pusherInstance: PusherClient | null = null;

/** Returns null when Pusher isn't configured, so online presence is simply switched off. */
export function getPusherClient(): PusherClient | null {
  if (pusherInstance) return pusherInstance;

  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  if (!key || !cluster) return null;

  pusherInstance = new PusherClient(key, {
    cluster,
    authEndpoint: "/api/pusher/auth",
  });

  return pusherInstance;
}

export function disconnectPusher() {
  if (pusherInstance) {
    pusherInstance.disconnect();
    pusherInstance = null;
  }
}
