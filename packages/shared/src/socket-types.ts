// Typed Socket.IO event maps, used as generics by both apps:
//   server: new Server<ClientToServerEvents, ServerToClientEvents>()
//   client: io() as Socket<ServerToClientEvents, ClientToServerEvents>
import { PlatformEvents as E } from "./events.ts";
import type {
  AckResponse,
  ChatMessage,
  ChatSendPayload,
  GameOverPayload,
  PlayerLeftPayload,
  PlayerReadyPayload,
  Reaction,
  ReactionSendPayload,
  RoomJoinPayload,
  RoomSettingsPayload,
  RoomState,
} from "./schemas/socket.ts";

/** Every client → server event takes an acknowledgement callback last. */
export type Ack = (response: AckResponse) => void;

export interface ClientToServerEvents {
  [E.RoomJoin]: (payload: RoomJoinPayload, ack: Ack) => void;
  [E.RoomLeave]: (ack: Ack) => void;
  [E.PlayerReady]: (payload: PlayerReadyPayload, ack: Ack) => void;
  [E.RoomSettings]: (payload: RoomSettingsPayload, ack: Ack) => void;
  [E.GameStart]: (ack: Ack) => void;
  [E.GameAgain]: (ack: Ack) => void;
  [E.GameSync]: (ack: Ack) => void;
  [E.ChatMessage]: (payload: ChatSendPayload, ack: Ack) => void;
  [E.Reaction]: (payload: ReactionSendPayload, ack: Ack) => void;
}

export interface ServerToClientEvents {
  [E.RoomState]: (state: RoomState) => void;
  [E.ChatMessage]: (message: ChatMessage) => void;
  [E.Reaction]: (reaction: Reaction) => void;
  [E.PlayerLeft]: (payload: PlayerLeftPayload) => void;
  [E.GameOver]: (payload: GameOverPayload) => void;
}
