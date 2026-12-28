import { afterAll, beforeAll, expect, it, jest } from '@jest/globals';
import { createCanvas } from './canvas.js';
import WebgpuEnvironment from './index.js';

let env: WebgpuEnvironment;
let device: GPUDevice;
let GPUTextureUsage: typeof globalThis.GPUTextureUsage;

beforeAll(async () => {
  env = new WebgpuEnvironment(
    { projectConfig: { testEnvironmentOptions: {} } as any, globalConfig: {} as any },
    {
      console,
      docblockPragmas: {},
      testPath: import.meta.filename,
    },
  );
  await env.setup();
  const global = env.global as any;
  GPUTextureUsage = global.GPUTextureUsage;
  const navigator = global.navigator as Navigator;
  device = await (await navigator.gpu.requestAdapter())!.requestDevice();
});

afterAll(async () => {
  device.destroy();
  await env.teardown();
});

const clearTo = (canvas: ReturnType<typeof createCanvas>, color: GPUColor) => {
  const encoder = device.createCommandEncoder();
  const view = canvas.getContext('webgpu').getCurrentTexture().createView();
  encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: color }] }).end();
  device.queue.submit([encoder.finish()]);
};

it('behaves like a canvas element', () => {
  const canvas = createCanvas(10, 20);
  expect(canvas.clientWidth).toBe(10);
  expect(canvas.clientHeight).toBe(20);
  expect(canvas.getBoundingClientRect()).toMatchObject({ width: 10, height: 20, top: 0, left: 0 });
  expect(canvas.getContext('2d')).toBeNull();
  expect(canvas.style).toEqual({});
  expect(canvas.getAttribute('id')).toBeNull();
  canvas.setAttribute('id', 'c');
  expect(canvas.getAttribute('id')).toBe('c');
  canvas.addEventListener();
  canvas.removeEventListener();
  expect(canvas.dispatchEvent()).toBe(true);
  expect(canvas.asElement()).toBe(canvas);
  expect(createCanvas(300, 150).width).toBe(300);
});

it('requires configure() before getCurrentTexture()', () => {
  const context = createCanvas(4, 4).getContext('webgpu');
  expect(context.getConfiguration()).toBeNull();
  expect(() => context.getCurrentTexture()).toThrow(/configure/);
});

it('rejects pixel readback formats whose memory layout is not RGBA8', async () => {
  const canvas = createCanvas(4, 4);
  canvas.getContext('webgpu').configure({ device, format: 'rgba16float' });
  await expect(canvas.readPixels()).rejects.toThrow(/supports only 8-bit RGBA\/BGRA.*rgba16float/);
});

it.each(['map', 'unmap'])('destroys the staging buffer when %s fails', async (stage) => {
  const destroy = jest.fn();
  const buffer = {
    async mapAsync() {
      if (stage === 'map') throw new Error('map failed');
    },
    mapState: stage === 'map' ? 'unmapped' : 'mapped',
    getMappedRange: () => new ArrayBuffer(256),
    unmap() {
      throw new Error('unmap failed');
    },
    destroy,
  };
  const fakeDevice = {
    createTexture: () => ({ width: 1, height: 1, createView() {}, destroy() {} }),
    createBuffer: () => buffer,
    createCommandEncoder: () => ({ copyTextureToBuffer() {}, finish: () => ({}) }),
    queue: { submit() {} },
  };
  const canvas = createCanvas(1, 1);
  canvas.getContext('webgpu').configure({ device: fakeDevice as unknown as GPUDevice, format: 'rgba8unorm' });

  await expect(canvas.readPixels()).rejects.toThrow(new Error(stage + ' failed'));
  expect(destroy).toHaveBeenCalledTimes(1);
});

it('renders into the current texture and reads pixels back, swizzling bgra', async () => {
  const canvas = createCanvas(70, 3); // 70 * 4 = 280 bytes per row forces 512-byte padding
  const context = canvas.getContext('webgpu');
  context.configure({ device, format: 'bgra8unorm' });
  expect(context.getConfiguration()?.format).toBe('bgra8unorm');
  clearTo(canvas, [1, 0.5, 0, 1]);
  const image = await canvas.readPixels();
  expect(image).toMatchObject({ width: 70, height: 3 });
  expect(Array.from(image.data.subarray(0, 4))).toEqual([255, 128, 0, 255]);
  expect(Array.from(image.data.subarray(-4))).toEqual([255, 128, 0, 255]);
  expect(image.data.length).toBe(70 * 3 * 4);
});

it('keeps the texture across frames, but recreates it on resize or reconfigure', async () => {
  const canvas = createCanvas(4, 4);
  const context = canvas.getContext('webgpu');
  context.configure({ device, format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING });
  const first = context.getCurrentTexture();
  expect(context.getCurrentTexture()).toBe(first);
  expect(first.usage & GPUTextureUsage.TEXTURE_BINDING).toBeTruthy();
  canvas.width = 8;
  const resized = context.getCurrentTexture();
  expect(resized).not.toBe(first);
  expect(resized.width).toBe(8);
  clearTo(canvas, [0, 0, 1, 1]);
  expect(Array.from((await canvas.readPixels()).data.subarray(0, 4))).toEqual([0, 0, 255, 255]);
  context.configure({ device, format: 'rgba8unorm' });
  expect(context.getCurrentTexture()).not.toBe(resized);
  context.unconfigure();
  expect(context.getConfiguration()).toBeNull();
});

for (const format of ['rgba8unorm-srgb', 'bgra8unorm-srgb'] as const) {
  it(`preserves channel order across padded rows for ${format}`, async () => {
    const canvas = createCanvas(65, 2);
    const context = canvas.getContext('webgpu');
    context.configure({ device, format, usage: GPUTextureUsage.COPY_DST });
    const texture = context.getCurrentTexture();
    expect(texture.usage).toBe(GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT);
    const pixels = new Uint8Array(65 * 2 * 4);
    pixels.set([1, 2, 3, 4], 64 * 4);
    pixels.set([5, 6, 7, 8], 65 * 4);
    device.queue.writeTexture({ texture }, pixels, { bytesPerRow: 65 * 4 }, [65, 2]);
    const { data } = await canvas.readPixels();
    expect(data.length).toBe(pixels.length);
    expect(Array.from(data.subarray(64 * 4, 66 * 4))).toEqual(
      format === 'rgba8unorm-srgb' ? [1, 2, 3, 4, 5, 6, 7, 8] : [3, 2, 1, 4, 7, 6, 5, 8],
    );
    context.unconfigure();
  });
}
