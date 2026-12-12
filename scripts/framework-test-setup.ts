import { initializeFramework } from '../src/game/engine/framework/runtime';

await initializeFramework(false, new URL('../public/framework/', import.meta.url));
