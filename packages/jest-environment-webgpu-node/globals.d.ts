// Ambient typing for the `createCanvas` global this environment installs on `globalThis`, for
// CommonJS test files that use the global instead of importing this ESM package.
// oxlint-disable-next-line typescript/consistent-type-imports -- a top-level import would turn this ambient script into a module
declare const createCanvas: typeof import('jest-environment-webgpu-node').createCanvas;
