# Standalone demo

<p align="center">
  <a href="https://codecov.io/gh/bhouston/jest-gpu"><img src="https://codecov.io/gh/bhouston/jest-gpu/branch/main/graph/badge.svg" alt="coverage"></a>
  <a href="https://github.com/bhouston/jest-gpu/actions/workflows/verify.yml"><img src="https://raw.githubusercontent.com/bhouston/jest-gpu/verifyscript-badges/verified.svg" title="Repository verification coverage" alt="VerifyScript verified coverage in the WebGPU environment project"></a>
</p>

This directory is a complete Jest project for real WebGL and WebGPU tests in Node. It includes
TypeScript and CommonJS examples for the two environments, plus examples using three.js,
Babylon.js, Babylon Lite, and vgpu.

In a clone of this repository, build the workspace packages before running the demo:

```sh
pnpm install
pnpm build
cd demo
pnpm test
```

Run the type check or the CommonJS examples separately with:

```sh
pnpm tsc
pnpm test:cjs
```

The TypeScript suites use ESM-only libraries, so the `test` script supplies
`NODE_OPTIONS=--experimental-vm-modules`. The CommonJS script intentionally omits that option.

To use this as a project outside this repository, run these commands from the repository root.
They export only tracked demo files, so local `node_modules` links and build artifacts are not
copied, then replace the two `workspace:*` versions with published versions:

```sh
mkdir ../my-gpu-tests
git archive HEAD:demo | tar -x -C ../my-gpu-tests
cd ../my-gpu-tests
npm pkg set devDependencies.jest-environment-webgl-node=latest
npm pkg set devDependencies.jest-environment-webgpu-node=latest
pnpm install
pnpm approve-builds
pnpm test
```

When `pnpm approve-builds` prompts, approve the native GPU and transform dependencies. pnpm blocks
dependency build scripts by default outside this repository, and those scripts install the native
WebGL, WebGPU, and SWC binaries used by the tests.

The local [`jest.config.mjs`](jest.config.mjs), [`tsconfig.json`](tsconfig.json), package scripts,
and dependencies are self-contained; the copied project does not need any configuration from the
repository root.
