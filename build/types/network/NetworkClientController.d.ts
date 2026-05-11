import { IInputReceiver } from '../interfaces/IInputReceiver';
import { KeyBinding } from '../core/KeyBinding';
import { IUpdatable } from '../interfaces/IUpdatable';
import { World } from '../world/World';
import { NetworkSession } from './NetworkSession';
export declare class NetworkClientController implements IInputReceiver, IUpdatable {
    updateOrder: number;
    actions: {
        [action: string]: KeyBinding;
    };
    private world;
    private session;
    constructor(world: World, session: NetworkSession);
    handleKeyboardEvent(event: KeyboardEvent, code: string, pressed: boolean): void;
    handleMouseButton(event: MouseEvent, code: string, pressed: boolean): void;
    handleMouseMove(event: MouseEvent, deltaX: number, deltaY: number): void;
    handleMouseWheel(event: WheelEvent, value: number): void;
    inputReceiverInit(): void;
    inputReceiverUpdate(timeStep: number): void;
    update(timeStep: number, unscaledTimeStep: number): void;
}
