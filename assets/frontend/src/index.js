/**
 * Frontend entry for the configurator: the runtime in `app.js`, started as
 * it is. Another build's entry may extend the runtime before starting it.
 */

import './publicPath';
import { start } from './app';

start();

export {
	EventBus,
	Events,
	dispatch,
	on,
	off,
	Form,
	EmbeddedMode,
	ConditionalLogic,
	PricingEngine,
	Multistep,
} from './app';
