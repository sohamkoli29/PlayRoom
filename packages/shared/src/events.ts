// Socket.IO event names, shared by the web client and the game server.
// Payload schemas (Zod) are added alongside the milestone that uses each event.

export const PlatformEvents = {
  RoomJoin: "room:join",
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
