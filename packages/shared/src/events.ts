// Socket.IO event names, shared by the web client and the game server.
// Payload schemas live in schemas/socket.ts; typed event maps in socket-types.ts.

export const PlatformEvents = {
  RoomJoin: "room:join",
  // Not in the doc's event table: an explicit "I'm leaving" so the seat is freed
  // at once instead of after the 60-second reconnect window.
  RoomLeave: "room:leave",
  RoomState: "room:state",
  PlayerReady: "player:ready",
  RoomSettings: "room:settings",
  GameStart: "game:start",
  ChatMessage: "chat:message",
  Reaction: "reaction",
  PlayerLeft: "player:left",
  GameOver: "game:over",
} as const;

export const JigsawEvents = {
  Init: "jigsaw:init",
  PieceGrab: "piece:grab",
  PieceMove: "piece:move",
  PieceDrop: "piece:drop",
  PieceMoved: "piece:moved",
  PieceSnapped: "piece:snapped",
  PiecePlaced: "piece:placed",
  ScoreUpdate: "score:update",
} as const;

export type PlatformEventName = (typeof PlatformEvents)[keyof typeof PlatformEvents];
export type JigsawEventName = (typeof JigsawEvents)[keyof typeof JigsawEvents];
export type EventName = PlatformEventName | JigsawEventName;
