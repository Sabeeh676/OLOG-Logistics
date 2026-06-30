/**
 * Socket.io event constants for real-time tracking and messaging.
 * Server bootstrap lives in a dedicated Node process for production Docker deployment.
 */

export const SOCKET_EVENTS = {
  // Connection
  CONNECT: "connect",
  DISCONNECT: "disconnect",

  // Messaging (Item 12)
  MESSAGE_SEND: "message:send",
  MESSAGE_NEW: "message:new",
  MESSAGE_DELIVERED: "message:delivered",
  MESSAGE_READ: "message:read",

  // Announcements (Item 12)
  ANNOUNCEMENT_NEW: "announcement:new",
  ANNOUNCEMENT_READ: "announcement:read",

  // Scheduling (Item 5/6)
  SHIFT_UPDATED: "shift:updated",
  SHIFT_SWAP_UPDATED: "shift_swap:updated",
  OPEN_SHIFT_CLAIMED: "open_shift:claimed",

  // GPS / tracking (future phases)
  LOCATION_UPDATE: "location:update",
  EMPLOYEE_STATUS: "employee:status",
} as const;

export type SocketEvent = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];
