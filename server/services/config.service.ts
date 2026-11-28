import {EProcessArguments, ProcessArgumentsService} from './process-arguments.service';
import config from '../../config.json';
import configDev from '../../config.dev.json';
import { defaultsDeep } from 'lodash';

export class ConfigService {
	private static instance: ConfigService;
	// startServer({wirelessBuzzers: false}): the wireless buzzers' services stay off, whatever the config says
	private static areWirelessBuzzersOff = false;

	private constructor() {
		// hide public constructor
	}

	private static getInstance(): ConfigService {
		if (this.instance == null) {
			this.instance = new ConfigService()
		}
		return this.instance;
	}

	/**
	 * Get the config dependent on the running mode
	 */
	public static getConfig(): typeof config {
		const merged: typeof config = this.getInstance().isDevMode() ? defaultsDeep(configDev, config) : config;
		return this.areWirelessBuzzersOff ? {...merged, udpBuzzer: {...merged.udpBuzzer, enabled: false}} : merged;
	}

	/**
	 * Keeps the wireless buzzers off (udpBuzzer.enabled false): no UDP socket and no looking for buzzers on USB. Called
	 * by startServer() before the services start.
	 */
	public static turnOffWirelessBuzzers(): void {
		this.areWirelessBuzzersOff = true;
	}

	/**
	 * An alias for getConfig()
	 * @see getConfig
	 */
	public static get(): typeof config {
		return this.getConfig();
	}

	public isDevMode(): boolean {
		return ProcessArgumentsService.getArgVal(EProcessArguments.ENABLE_DEV_MODE) === '1';
	}

	public static isDevMode(): boolean {
		return this.getInstance().isDevMode();
	}


}
