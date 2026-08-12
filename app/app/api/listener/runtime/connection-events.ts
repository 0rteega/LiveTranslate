/*
|--------------------------------------------------------------------------
| Connection Events
|--------------------------------------------------------------------------
|
| Generic events emitted by the Connection Manager.
|
| The Connection Manager knows nothing about LiveTranslate
| business logic. It only reports transport events.
|
*/

export enum ConnectionEventType {
  Connected = "connected",

  Disconnected = "disconnected",

  Message = "message",

  Error = "error",
}

/* -------------------------------------------------------------------------- */

export interface ConnectionEvent<T = unknown> {
  type: ConnectionEventType;

  payload?: T;
}