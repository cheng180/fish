/**
 * 极简 GLB 几何提取：只取 POSITION / indices，合并全部 primitive。
 * 首页 3D 层的 fish-entry.js 里也有一份等价的 JS 解析，这里给 React 侧的分析页复用。
 *
 * 只处理标准 glTF 二进制格式里最常见的 POSITION(float32 x3) 与索引
 * (uint8/uint16/uint32)，对 Quaternius / Meshy 导出的鱼模型足够。
 */

type GlbJson = {
  accessors: Array<{
    bufferView?: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: string;
  }>;
  bufferViews: Array<{ byteOffset?: number; byteStride?: number }>;
  meshes?: Array<{ primitives: Array<{ attributes: Record<string, number>; indices?: number }> }>;
};

export type FishGeometryData = {
  positions: Float32Array;
  indices: Uint32Array;
};

const COMPONENT_BYTES: Record<number, number> = {
  5120: 1, // int8
  5121: 1, // uint8
  5122: 2, // int16
  5123: 2, // uint16
  5125: 4, // uint32
  5126: 4, // float32
};

function parseGlb(buffer: ArrayBuffer): { json: GlbJson; bin: Uint8Array } {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error("not a GLB file");
  let offset = 12;
  let json: GlbJson | undefined;
  let bin: Uint8Array | undefined;
  while (offset + 8 <= buffer.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const data = new Uint8Array(buffer, offset + 8, length);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(data)) as GlbJson;
    else if (type === 0x004e4942) bin = data;
    offset += 8 + length;
  }
  if (!json || !bin) throw new Error("invalid GLB chunks");
  return { json, bin };
}

function accessorLayout(json: GlbJson, bin: Uint8Array, index: number) {
  const accessor = json.accessors[index];
  const componentBytes = COMPONENT_BYTES[accessor.componentType];
  if (!componentBytes) throw new Error(`unsupported component type ${accessor.componentType}`);
  const components = accessor.type === "VEC3" ? 3 : accessor.type === "SCALAR" ? 1 : -1;
  if (components < 0) throw new Error(`unsupported accessor type ${accessor.type}`);
  const bufferView = accessor.bufferView === undefined ? undefined : json.bufferViews[accessor.bufferView];
  const base = (bufferView?.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const packed = components * componentBytes;
  const stride = bufferView?.byteStride ?? packed;
  return { accessor, components, componentBytes, base, stride, view: new DataView(bin.buffer, bin.byteOffset) };
}

function readNumber(view: DataView, componentType: number, offset: number): number {
  switch (componentType) {
    case 5120:
      return view.getInt8(offset);
    case 5121:
      return view.getUint8(offset);
    case 5122:
      return view.getInt16(offset, true);
    case 5123:
      return view.getUint16(offset, true);
    case 5125:
      return view.getUint32(offset, true);
    default:
      return view.getFloat32(offset, true);
  }
}

function readVec3Floats(json: GlbJson, bin: Uint8Array, index: number): Float32Array {
  const { accessor, base, stride, view } = accessorLayout(json, bin, index);
  const out = new Float32Array(accessor.count * 3);
  for (let i = 0; i < accessor.count; i += 1) {
    const row = base + i * stride;
    out[i * 3] = readNumber(view, 5126, row);
    out[i * 3 + 1] = readNumber(view, 5126, row + 4);
    out[i * 3 + 2] = readNumber(view, 5126, row + 8);
  }
  return out;
}

function readIndices(json: GlbJson, bin: Uint8Array, index: number): Uint32Array {
  const layout = accessorLayout(json, bin, index);
  const componentType = layout.accessor.componentType;
  const out = new Uint32Array(layout.accessor.count);
  for (let i = 0; i < layout.accessor.count; i += 1) {
    out[i] = readNumber(layout.view, componentType, layout.base + i * layout.stride) >>> 0;
  }
  return out;
}

/** 从 URL 读一个 GLB，返回合并后的三角形几何（positions + indices）。 */
export async function loadGlbGeometry(url: string): Promise<FishGeometryData> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GLB 加载失败 ${url}: ${response.status}`);
  const buffer = await response.arrayBuffer();
  const { json, bin } = parseGlb(buffer);

  const positionChunks: Float32Array[] = [];
  const indexChunks: Uint32Array[] = [];
  let vertexOffset = 0;

  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives) {
      const positionAccessor = primitive.attributes.POSITION;
      if (positionAccessor === undefined) continue;
      const positions = readVec3Floats(json, bin, positionAccessor);
      positionChunks.push(positions);

      const vertexCount = positions.length / 3;
      if (primitive.indices !== undefined) {
        const raw = readIndices(json, bin, primitive.indices);
        const indices = new Uint32Array(raw.length);
        for (let i = 0; i < raw.length; i += 1) indices[i] = raw[i] + vertexOffset;
        indexChunks.push(indices);
      } else {
        const indices = new Uint32Array(vertexCount);
        for (let i = 0; i < vertexCount; i += 1) indices[i] = i + vertexOffset;
        indexChunks.push(indices);
      }
      vertexOffset += vertexCount;
    }
  }

  if (positionChunks.length === 0) throw new Error(`GLB 中找不到 POSITION: ${url}`);

  const totalPositions = positionChunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const totalIndices = indexChunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const positions = new Float32Array(totalPositions);
  const mergedIndices = new Uint32Array(totalIndices);
  let positionOffset = 0;
  let indexOffset = 0;
  for (let i = 0; i < positionChunks.length; i += 1) {
    positions.set(positionChunks[i], positionOffset);
    mergedIndices.set(indexChunks[i], indexOffset);
    positionOffset += positionChunks[i].length;
    indexOffset += indexChunks[i].length;
  }
  return { positions, indices: mergedIndices };
}
