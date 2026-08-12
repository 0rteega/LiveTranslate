/*
|--------------------------------------------------------------------------
| Connection State
|--------------------------------------------------------------------------
|
| Represents the lifecycle of the listener connection.
|
| This is independent from the Listener Runtime state.
|
*/

export enum ConnectionState {
  Idle = "idle",

  Connecting = "connecting",

  Connected = "connected",

  Reconnecting = "reconnecting",

  Disconnected = "disconnected",

  Error = "error",

  Closed = "closed",
}