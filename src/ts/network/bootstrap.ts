import { ClientSession } from './ClientSession';
import { HostSession } from './HostSession';
import { NetworkSession } from './NetworkSession';
import { World } from '../world/World';

export interface BootstrapOptions {
	scenePath?: string;
	mode?: 'single' | 'host' | 'client';
	roomId?: string;
	serverUrl?: string;
}

export function bootstrapWorld(options?: BootstrapOptions): World
{
	const scenePath = options?.scenePath || 'build/assets/world.glb';
	const mode = options?.mode || 'single';
	const roomId = options?.roomId || 'lan';
	const serverUrl = options?.serverUrl || ('ws://' + window.location.hostname + ':2567');
	const world = new World(scenePath, {
		autoLaunchScenarios: mode !== 'client'
	});

	let session: NetworkSession;
	if (mode === 'host')
	{
		session = new HostSession(serverUrl, roomId);
		world.setNetworkSession(session);
		world.networkRole = 'host';
	}
	else if (mode === 'client')
	{
		session = new ClientSession(serverUrl, roomId);
		world.setNetworkSession(session);
		world.networkRole = 'client';
	}
	else
	{
		world.networkRole = 'single';
	}

	return world;
}
