import { EntitySnapshot, PlayerControlState, RemoteInputState } from './NetworkTypes';
export interface JoinRoomMessage {
    type: 'join_room';
    roomId: string;
    role: 'host' | 'client';
}
export interface AssignPlayerMessage {
    type: 'assign_player';
    playerId: string;
    roomId: string;
    role: 'host' | 'client';
}
export interface PeerJoinedMessage {
    type: 'peer_joined';
    playerId: string;
}
export interface PeerLeftMessage {
    type: 'peer_left';
    playerId: string;
}
export interface InputUpdateMessage {
    type: 'input_update';
    playerId?: string;
    state: RemoteInputState;
}
export interface WorldSnapshotMessage {
    type: 'world_snapshot';
    entities: EntitySnapshot[];
    players: PlayerControlState[];
}
export interface LaunchScenarioMessage {
    type: 'launch_scenario';
    scenarioId: string;
}
export interface RestartScenarioMessage {
    type: 'restart_scenario';
    scenarioId: string;
}
export interface HostUnavailableMessage {
    type: 'host_unavailable';
}
export interface HostExistsMessage {
    type: 'host_exists';
}
export declare type ClientToServerMessage = JoinRoomMessage | InputUpdateMessage | LaunchScenarioMessage | RestartScenarioMessage | WorldSnapshotMessage;
export declare type ServerToClientMessage = AssignPlayerMessage | PeerJoinedMessage | PeerLeftMessage | WorldSnapshotMessage | HostUnavailableMessage | HostExistsMessage | InputUpdateMessage | LaunchScenarioMessage | RestartScenarioMessage;
