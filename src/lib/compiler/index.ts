// Build-time tools shared by the bundler plugins
export { analyzeComponent, type ComponentMeta } from './analyze.js';
export { generateTypes, type GenerateTypesOptions, type TypesTarget } from './types.js';
export { component_name as componentName } from './naming.js';
export { compileNative, type CompileNativeOptions } from './native.js';
export { createWarningFilter, defaultCustomRenderer, RENDERER, type CustomRendererOption } from './options.js';
